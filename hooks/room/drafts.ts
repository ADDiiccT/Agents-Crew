// Look changes as drafts (in memory per role until SAVE): editDraft, setLook, roll, undo, reset, saveDrafts, discardDrafts, presets and share codes.

import { atom, read, update } from 'claude-code'
import type { Look, RoleStyle, StyleDraft } from '../../types'
import { decodeLook, lookOf, normalizeLook, presetName, randomLook } from '../looks'
import { DEFAULT_STYLES, roleOf, styleOf } from '../roles'
import { ITEM_BY_ID } from '../wardrobe/index'
import type { Slot, Theme } from '../wardrobe/canvas'
import { BASE_LOOK } from '../wardrobe/legacy'
import { hatFor, saveStyle, sealedGet, storeUpdate } from '../state'
import { SLOT_TABS, THEMES, PRESET_CAP, UNDO_CAP, isRecord } from './state'
import type { $ } from './state'
import { lockRolesOf, openTo, lockText, xpContext, clearPreview } from './progress'

const styles = atom({ plugin: 'agent-crew', key: 'styles' } as const, DEFAULT_STYLES, { shape: 'styles-1' })
const themeFilter = atom({ plugin: 'agent-crew', key: 'themeFilter' } as const, 'all')
const locks = atom({ plugin: 'agent-crew', key: 'locks' } as const, [])
const presets = atom({ plugin: 'agent-crew', key: 'presets' } as const, {}, { shape: 'presets-1' })
const codeNote = atom({ plugin: 'agent-crew', key: 'codeNote' } as const, '')
// 'undo-2': a list of earlier looks per role (it was one look).
const undoLooks = atom({ plugin: 'agent-crew', key: 'undo' } as const, {}, { shape: 'undo-2' })
const mixinMode = atom({ plugin: 'agent-crew', key: 'mixinMode' } as const, false)
const tryOn = atom({ plugin: 'agent-crew', key: 'tryOn' } as const, '')
const selectedItem = atom({ plugin: 'agent-crew', key: 'selectedItem' } as const, '')
// Unsaved look changes, by role: in memory only, written to the store by Save alone.
const drafts = atom({ plugin: 'agent-crew', key: 'drafts' } as const, {}, { shape: 'drafts-1' })
const confirmClose = atom({ plugin: 'agent-crew', key: 'confirmClose' } as const, false)

// ---------------------------------------------------------------- changing a look

/** A role's saved style: its own, else a copy of the one it falls under. */
export async function styleFor($: $, role: string): Promise<RoleStyle> {
  const all = await read($, styles)

  return styleOf(Object.hasOwn(all, role) ? role : roleOf(role, all), all)
}

export const sameLook = (a: Look, b: Look): boolean => SLOT_TABS.every(slot => a[slot] === b[slot])
export const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every(x => b.includes(x))

/** The style the room shows: the saved one with the role's draft (look, mix-ins, a pasted color and label) on top. */
export function shownStyle(saved: RoleStyle, draft: StyleDraft | undefined): RoleStyle {
  if (!draft) return saved

  return { ...saved, look: draft.look, mixins: draft.mixins, ...(draft.color ? { color: draft.color } : {}), ...(draft.label ? { label: draft.label } : {}) }
}

/** Whether a draft changes nothing the saved style has (it is then dropped). */
export function changesNothing(saved: RoleStyle, d: StyleDraft): boolean {
  return (
    sameLook(lookOf(saved), d.look) &&
    sameSet(saved.mixins ?? [], d.mixins) &&
    (d.color === undefined || d.color === saved.color) &&
    (d.label === undefined || d.label === saved.label)
  )
}

export async function shownStyleFor($: $, role: string): Promise<RoleStyle> {
  return shownStyle(await styleFor($, role), (await read($, drafts))[role])
}

/**
 * Changes a role's draft (made from the saved style the first time). A draft
 * that ends up the same as the saved style is dropped, so "unsaved" clears.
 * Never writes the store: Save does (saveDrafts).
 */
export async function editDraft($: $, role: string, change: (d: StyleDraft) => StyleDraft): Promise<void> {
  const saved = await styleFor($, role)
  await update($, drafts, all => {
    const next = change(all[role] ?? { look: lookOf(saved), mixins: [...(saved.mixins ?? [])] })
    const out = { ...all }
    if (changesNothing(saved, next)) {
      if (!Object.hasOwn(all, role)) return all
      delete out[role]
    } else {
      out[role] = next
    }

    return out
  })
  await settleConfirm($)
}

/**
 * The "Save your changes before closing?" strip asks about unsaved changes:
 * once none are left (undone, or the saved item picked again), the question
 * is over, and the next change doesn't bring it back unasked.
 */
export async function settleConfirm($: $): Promise<void> {
  if (!(await read($, confirmClose))) return
  if (Object.keys(await read($, drafts)).length === 0) await update($, confirmClose, () => false)
}

/** Drops fields from a role's draft (a Role-tab color or label just saved wins over a pasted one). */
export async function dropFromDraft($: $, role: string, fields: readonly (keyof StyleDraft)[]): Promise<void> {
  const d = (await read($, drafts))[role]
  if (!d || !fields.some(f => d[f] !== undefined)) return
  await editDraft($, role, cur => {
    const out = { ...cur }
    for (const f of fields) if (f === 'color' || f === 'label') delete out[f]

    return out
  })
}

/**
 * A Role-tab setting (label, names, color, cost alert, variety): saved at
 * once, as before drafts existed. A pasted code's color or label still in the
 * draft gives way to the one saved here.
 */
export async function saveSetting($: $, role: string, patch: Partial<RoleStyle>): Promise<void> {
  await saveStyle($, role, patch)
  await dropFromDraft($, role, (['color', 'label'] as const).filter(f => f in patch))
}

/** Changes a role's look in its draft, remembering the look shown before for Undo. */
export async function setLook($: $, role: string, look: Look, opts: { undo?: boolean; patch?: Partial<StyleDraft> } = {}): Promise<void> {
  const old = lookOf(await shownStyleFor($, role))
  if (opts.undo !== false && !sameLook(old, look)) {
    await update($, undoLooks, u => ({ ...u, [role]: [...(u[role] ?? []), old].slice(-UNDO_CAP) }))
  }
  await editDraft($, role, d => ({ ...d, ...opts.patch, look }))
}

/** Items the role hasn't unlocked (milestone or level), put back to the slot's default; how many were. */
export async function withoutLocked($: $, role: string, look: Look): Promise<{ look: Look; removed: number }> {
  const ctx = await xpContext($)
  const roles = lockRolesOf(role, await read($, styles))
  const out = { ...look }
  let removed = 0
  for (const slot of SLOT_TABS) {
    if (!openTo(out[slot], roles, ctx)) {
      out[slot] = BASE_LOOK[slot]
      removed += 1
    }
  }

  return { look: out, removed }
}

/**
 * A tile pressed: an available item goes into the draft (the preview shows
 * it; Save keeps it); a locked one is tried on in the preview only (the
 * detail strip says how to unlock it), and never reaches the draft.
 */
export async function pressTile($: $, role: string, slot: Slot, id: string): Promise<void> {
  if (await read($, mixinMode)) return toggleMixin($, role, slot, id)
  const look = lookOf(await shownStyleFor($, role))
  const available = openTo(id, lockRolesOf(role, await read($, styles)), await xpContext($))
  if ((await read($, selectedItem)) !== id) await update($, selectedItem, () => id)
  if (look[slot] === id || available) {
    if ((await read($, tryOn)) !== '') await update($, tryOn, () => '')
    if (look[slot] !== id) await setLook($, role, { ...look, [slot]: id })
  } else {
    await update($, tryOn, () => id)
  }
}

export async function toggleMixin($: $, role: string, slot: Slot, id: string): Promise<void> {
  const style = await shownStyleFor($, role)
  const item = ITEM_BY_ID.get(id)
  if (!item) return
  const ctx = await xpContext($)
  const roles = lockRolesOf(role, await read($, styles))
  if (!openTo(id, roles, ctx)) {
    $.ui.toast(`🔒 ${item.label} isn't unlocked yet: ${lockText(id, roles, ctx)}`)
    return
  }
  if (lookOf(style)[slot] === id) {
    $.ui.toast(`${item.label} is the item this role wears; pick another to mix in.`)
    return
  }
  await editDraft($, role, d => ({ ...d, mixins: d.mixins.includes(id) ? d.mixins.filter(m => m !== id) : [...d.mixins, id] }))
}

export async function roll($: $, role: string): Promise<void> {
  const look = lookOf(await shownStyleFor($, role))
  const theme = await read($, themeFilter)
  const ctx = await xpContext($)
  const roles = lockRolesOf(role, await read($, styles))
  const next = randomLook({
    current: look,
    locks: await read($, locks),
    unlocked: ctx.unlocked,
    theme: theme === 'all' || !THEMES.includes(theme as Theme) ? 'all' : (theme as Theme),
    available: id => openTo(id, roles, ctx),
  })
  await clearPreview($)
  await setLook($, role, next)
}

/** Steps back to the look shown before the last change, as a draft (after a Save too: the saved look then is one Save away). */
export async function undo($: $, role: string): Promise<void> {
  const list = (await read($, undoLooks))[role] ?? []
  const prev = list[list.length - 1]
  if (!prev) {
    $.ui.toast('Nothing to undo yet')
    return
  }
  await update($, undoLooks, u => {
    const out = { ...u }
    const rest = (u[role] ?? []).slice(0, -1)
    if (rest.length > 0) out[role] = rest
    else delete out[role]

    return out
  })
  await clearPreview($)
  await setLook($, role, normalizeLook(prev), { undo: false })
}

/** The look a role starts with: a built-in's default, else the one of the role it falls under. */
export function defaultStyleFor(role: string, all: Record<string, RoleStyle>): RoleStyle {
  return DEFAULT_STYLES[role] ?? all[roleOf(role, DEFAULT_STYLES)] ?? DEFAULT_STYLES[roleOf(role, DEFAULT_STYLES)] ?? DEFAULT_STYLES.other!
}

export async function resetLook($: $, role: string): Promise<void> {
  const base = defaultStyleFor(role, await read($, styles))
  await clearPreview($)
  await setLook($, role, lookOf(base), { patch: { mixins: [...(base.mixins ?? [])] } })
}

/** Reset whole role: the built-in's default saved at once (as before drafts), and its unsaved changes dropped. */
export async function resetRole($: $, role: string): Promise<void> {
  const base = DEFAULT_STYLES[role]
  if (!base) return
  await saveStyle($, role, { ...base }, true)
  await update($, drafts, all => {
    if (!Object.hasOwn(all, role)) return all
    const out = { ...all }
    delete out[role]

    return out
  })
  await settleConfirm($)
  await clearPreview($)
}

// ---------------------------------------------------------------- saving drafts

/** Roles with unsaved changes, by label: 'Explorer, Planner'. */
export function draftLabels(pending: Record<string, StyleDraft>, all: Record<string, RoleStyle>): string {
  return Object.keys(pending)
    .map(role => draftLabel(role, pending[role], all))
    .join(', ')
}

/**
 * The name a role's draft goes by: its label (a pasted one first). A custom
 * type with no style of its own yet goes by its own name, not the label of the
 * role it falls under: that role is not what Save writes.
 */
export function draftLabel(role: string, d: StyleDraft | undefined, all: Record<string, RoleStyle>): string {
  if (d?.label) return d.label

  return Object.hasOwn(all, role) ? styleOf(role, all).label : role
}

/**
 * Save: every role with a draft is saved, one saveStyle each (signed, merged
 * with what other sessions saved), and its draft cleared. A locked item can
 * never be saved: a slot the draft changed to an item the role hasn't
 * unlocked keeps its saved item, and such a mix-in is left out. The toast
 * names only what the store now holds; a role that could not be written
 * keeps its draft.
 */
export async function saveDrafts($: $): Promise<void> {
  const pending = await read($, drafts)
  const roles = Object.keys(pending)
  if (roles.length === 0) return
  const done: string[] = []
  const failed: string[] = []
  let kept = 0
  for (const role of roles) {
    const d = pending[role]!
    const all = await read($, styles)
    // saveStyle changes the session's styles before the store: put the role's
    // entry back as it was should the store not take it, so a failed Save
    // leaves the crew pane (and a later Role-tab setting) on the saved look.
    const hadOwn = Object.hasOwn(all, role)
    const before0 = hadOwn ? all[role] : undefined
    const label = draftLabel(role, d, all)
    let isSaved = false
    try {
      const style = await styleFor($, role)
      const before = lookOf(style)
      const ctx = await xpContext($)
      const lockRoles = lockRolesOf(role, all)
      const look = { ...d.look }
      for (const slot of SLOT_TABS) {
        // A role saved for the first time takes no item its own XP hasn't
        // opened, even one the role it fell under wears.
        if ((!hadOwn || look[slot] !== before[slot]) && !openTo(look[slot], lockRoles, ctx)) {
          look[slot] = hadOwn ? before[slot] : BASE_LOOK[slot]
          kept += 1
        }
      }
      const had = style.mixins ?? []
      const mixins = d.mixins.filter(id => ITEM_BY_ID.has(id) && ((hadOwn && had.includes(id)) || openTo(id, lockRoles, ctx)))
      const patch: Partial<RoleStyle> = { look, hat: hatFor(look, style.hat) }
      if (!sameSet(had, mixins) || !hadOwn) patch.mixins = mixins
      if (d.color && d.color !== style.color) patch.color = d.color
      if (d.label && d.label !== style.label) patch.label = d.label
      await saveStyle($, role, patch)
      // saveStyle gives up quietly when other sessions keep writing: check what the store holds.
      const held = await sealedGet($, 'styles')
      const mine = isRecord(held) && isRecord(held[role]) ? (held[role] as Partial<RoleStyle>) : undefined
      isSaved = !!mine && !!mine.look && sameLook(normalizeLook(mine.look), look)
    } catch {
      isSaved = false
    }
    if (isSaved) {
      done.push(label)
      await update($, drafts, all => {
        // Changed while saving: that newer change stays unsaved.
        if (JSON.stringify(all[role]) !== JSON.stringify(d)) return all
        const out = { ...all }
        delete out[role]

        return out
      })
    } else {
      failed.push(label)
      await update($, styles, s => {
        const out = { ...s }
        if (before0) out[role] = before0
        else delete out[role]

        return out
      })
    }
  }
  await update($, confirmClose, () => false)
  const parts: string[] = []
  if (done.length > 0) parts.push(`💾 Saved: ${done.join(', ')}`)
  if (kept > 0) parts.push(`${kept} locked item${kept === 1 ? ' was' : 's were'} left off`)
  if (failed.length > 0) parts.push(`couldn't save ${failed.join(', ')}; press Save to try again`)
  $.ui.toast(parts.join(' · '))
}

/** Cancel: every unsaved change goes; the saved looks stay as they were. */
export async function discardDrafts($: $): Promise<void> {
  const roles = Object.keys(await read($, drafts))
  const had = roles.length > 0
  if (had) await update($, drafts, () => ({}))
  // Undo steps through looks shown; a discarded one must not come back as a
  // new draft: the discarded roles' Undo starts over from the saved look.
  if (had) {
    await update($, undoLooks, u => {
      if (!roles.some(r => Object.hasOwn(u, r))) return u
      const out = { ...u }
      for (const r of roles) delete out[r]

      return out
    })
  }
  await update($, confirmClose, () => false)
  await clearPreview($)
  if (had) $.ui.toast('Unsaved changes discarded')
}
// ---------------------------------------------------------------- presets and codes

export async function savePreset($: $, role: string, raw: string): Promise<void> {
  const name = presetName(raw)
  if (!name) {
    $.ui.toast('Give the preset a name of 1 to 24 characters')
    return
  }
  // The look shown, unsaved changes included.
  const look = lookOf(await shownStyleFor($, role))
  const had = name in (await read($, presets))
  const saved = await storeUpdate($, 'presets', held => {
    const out: Record<string, Look> = isRecord(held) ? { ...(held as Record<string, Look>) } : {}
    out[name] = look
    const names = Object.keys(out)
    if (names.length > PRESET_CAP) for (const extra of names.slice(0, names.length - PRESET_CAP)) if (extra !== name) delete out[extra]

    return out
  })
  await update($, presets, () => normalizePresets(saved))
  $.ui.toast(had ? `Preset "${name}" updated` : `Preset "${name}" saved`)
}

export function normalizePresets(raw: Record<string, unknown>): Record<string, Look> {
  const out: Record<string, Look> = {}
  for (const [name, look] of Object.entries(raw)) if (presetName(name) === name) out[name] = normalizeLook(look)

  return out
}

export async function deletePreset($: $, name: string): Promise<void> {
  const saved = await storeUpdate($, 'presets', held => {
    const out: Record<string, unknown> = isRecord(held) ? { ...held } : {}
    delete out[name]

    return out
  })
  await update($, presets, () => normalizePresets(saved))
}

/** A preset or a pasted code, into the role's draft without the items it hasn't unlocked; how many were left off. */
export async function applyLook($: $, role: string, look: Look, patch?: Partial<StyleDraft>): Promise<number> {
  const { look: clean, removed } = await withoutLocked($, role, normalizeLook(look))
  await clearPreview($)
  await setLook($, role, clean, { patch })

  return removed
}

export const leftOff = (n: number): string =>
  `${n} item${n === 1 ? '' : 's'} you haven't unlocked yet ${n === 1 ? 'was' : 'were'} left off`

export async function pasteCode($: $, role: string, text: string): Promise<void> {
  const decoded = decodeLook(text)
  if (!decoded.ok) {
    await update($, codeNote, () => `${decoded.error}. Codes start with CREW1-.`)
    $.ui.toast(decoded.error)
    return
  }
  const patch: Partial<StyleDraft> = {}
  if (decoded.color) patch.color = decoded.color
  if (decoded.label) patch.label = decoded.label
  const locked = await applyLook($, role, decoded.look, patch)
  const notes: string[] = []
  if (decoded.dropped > 0) notes.push(`${decoded.dropped} unknown item${decoded.dropped === 1 ? ' was' : 's were'} skipped`)
  if (locked > 0) notes.push(leftOff(locked))
  const note = notes.length > 0 ? `Code applied; ${notes.join(', and ')}. Press Save to keep it.` : 'Code applied! Press Save to keep it.'
  await update($, codeNote, () => note)
  if (notes.length > 0) $.ui.toast(note)
}
