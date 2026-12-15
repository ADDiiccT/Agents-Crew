// The room's progression and crew side: the XP context, the crew digest, tab viewing (what counts as seen), the preview, and unlock loading and toasts.

import { atom, read, update } from 'claude-code'
import type { CrewAgent, CrewDigest, Look, RoleStyle } from '../../types'
import { normalizeLook, presetName } from '../looks'
import { DEFAULT_STYLES, roleOf, styleOf } from '../roles'
import { UNLOCKS, newlyEarned } from '../unlocks'
import { ITEM_BY_ID, itemsFor } from '../wardrobe/index'
import type { Slot, UnlockId } from '../wardrobe/canvas'
import { loadSeen, markSeen, sealedGet, sealedUpdate } from '../state'
import { LEVEL_FOR_TIER, emptyProgress, itemAvailable, milestoneFraction, requirementText, roleXp, tierOf, xpForLevel } from '../xp'
import type { XpContext } from '../xp'
import { SHORT_GOAL, isStringList, isRecord, lowerFirst, isSlot } from './state'
import type { $ } from './state'

const crew = atom({ plugin: 'agent-crew', key: 'crew' } as const, [], { shape: 'crew-1' })
const styles = atom({ plugin: 'agent-crew', key: 'styles' } as const, DEFAULT_STYLES, { shape: 'styles-1' })
const history = atom({ plugin: 'agent-crew', key: 'history' } as const, [], { shape: 'history-2' })
const unlocked = atom({ plugin: 'agent-crew', key: 'unlocked' } as const, [])
const presets = atom({ plugin: 'agent-crew', key: 'presets' } as const, {}, { shape: 'presets-1' })
const progress = atom({ plugin: 'agent-crew', key: 'progress' } as const, emptyProgress(), { shape: 'progress-1' })
const seen = atom({ plugin: 'agent-crew', key: 'seen' } as const, {})
const newHere = atom({ plugin: 'agent-crew', key: 'newHere' } as const, { key: '', ids: [] })
const tryOn = atom({ plugin: 'agent-crew', key: 'tryOn' } as const, '')
const selectedItem = atom({ plugin: 'agent-crew', key: 'selectedItem' } as const, '')
const crewDigest = atom({ plugin: 'agent-crew', key: 'crewDigest' } as const, { types: [], running: 0, maxEffort: false }, { shape: 'digest-1' })

// ---------------------------------------------------------------- progression context

/** The role whose XP and unlocks apply to a style key or agent type. */
export const xpRoleOf = (role: string, all: Record<string, RoleStyle>): string => (Object.hasOwn(all, role) && all[role] ? role : roleOf(role, all))

/**
 * The roles whose unlocks a role's look must meet. A role with a style of its
 * own: itself. A custom agent type not styled yet earns (and shows) the XP of
 * the role it falls under, but Save makes it a role of its own, with its own
 * XP: an item it may wear and keep must be open to both, so a borrowed level
 * never puts a locked item in a saved look.
 */
export const lockRolesOf = (role: string, all: Record<string, RoleStyle>): string[] => {
  const xpRole = xpRoleOf(role, all)

  return xpRole === role ? [role] : [xpRole, role]
}

/** Whether an item is open to every one of `roles` (lockRolesOf). */
export const openTo = (id: string, roles: readonly string[], ctx: XpContext): boolean => roles.every(r => itemAvailable(id, r, ctx))

/** How to unlock an item for `roles`: the first role it is locked for says. */
export const lockText = (id: string, roles: readonly string[], ctx: XpContext): string => roles.map(r => requirementText(id, r, ctx)).find(t => t !== '') ?? ''

/** A role's name in the room's texts: its label, or a custom type's own name while it has no style yet. */
export const roleName = (role: string, all: Record<string, RoleStyle>): string =>
  Object.hasOwn(all, role) || Object.hasOwn(DEFAULT_STYLES, role) ? styleOf(role, all).label : role

export async function xpContext($: $): Promise<XpContext> {
  const all = await read($, styles)

  return {
    progress: await read($, progress),
    unlocked: await read($, unlocked),
    history: await read($, history),
    crew: await read($, crew),
    label: role => roleName(role, all),
  }
}

// ---------------------------------------------------------------- the crew, as the room needs it

/** What the room reads of the crew: its types, how many work now, whether one runs at max effort. */
export function digestOf(list: readonly CrewAgent[]): CrewDigest {
  return {
    types: [...new Set(list.map(a => a.type))],
    running: list.filter(a => a.status === 'running').length,
    maxEffort: list.some(a => typeof a.effort === 'string' && a.effort.trim().toLowerCase() === 'max'),
  }
}

/**
 * Keeps the room's digest of the crew in step. The crew changes with every
 * step and token an agent takes; the room reads this instead, so it is not
 * drawn again (and the desktop's scroll not disturbed) every two seconds.
 */
export async function noteCrew($: $): Promise<void> {
  const next = digestOf(await read($, crew))
  const have = await read($, crewDigest)
  if (have.running === next.running && have.maxEffort === next.maxEffort && have.types.join('\n') === next.types.join('\n')) return
  await update($, crewDigest, () => next)
}

/** Stand-ins for the crew in the room's milestones ('4 at once', 'Max effort'): only status and effort count there. */
export function crewFromDigest(d: CrewDigest): CrewAgent[] {
  const agent = (i: number, status: CrewAgent['status'], effort: string): CrewAgent => ({
    id: `digest-${i}`,
    type: '',
    role: '',
    name: '',
    description: '',
    status,
    steps: 0,
    current: '',
    recent: [],
    summary: '',
    startedAt: 0,
    endedAt: null,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    model: '',
    effort,
  })
  const out = Array.from({ length: d.running }, (_, i) => agent(i, 'running', ''))
  if (d.maxEffort) out.push(agent(d.running, 'idle', 'max'))

  return out
}

/** 0-1: how close a locked item is to unlocking for a role (1 when available). */
export function unlockProgress(itemId: string, role: string, ctx: XpContext): number {
  if (itemAvailable(itemId, role, ctx)) return 1
  const item = ITEM_BY_ID.get(itemId)
  if (item?.unlock) return milestoneFraction(item.unlock, ctx)
  const tier = tierOf(itemId)
  if (tier !== 'rare' && tier !== 'epic') return 0

  return Math.min(1, roleXp(ctx.progress, role) / xpForLevel(LEVEL_FOR_TIER[tier]))
}

/** A locked item's requirement in a few characters: '🔒 Lv 5', '🏆 25 runs'. */
export function shortRequirement(itemId: string): string {
  const item = ITEM_BY_ID.get(itemId)
  if (item?.unlock) return SHORT_GOAL[item.unlock]
  const tier = tierOf(itemId)

  return tier === 'rare' || tier === 'epic' ? `🔒 Lv ${LEVEL_FOR_TIER[tier]}` : ''
}

/** `text` padded to `width` columns, for the terminal's aligned rows (never cut). */
export const col = (text: string, width: number): string => text.padEnd(width)

/** The rare-and-up items of a slot a role has now (the ones a NEW badge can mark). */
export function specialAvailable(slot: Slot, role: string, ctx: XpContext): string[] {
  return itemsFor(slot)
    .filter(item => tierOf(item.id) !== 'common' && itemAvailable(item.id, role, ctx))
    .map(item => item.id)
}

export const seenKey = (role: string, slot: Slot): string => `${role}:${slot}`

/**
 * Opens a tab for a role: its new items are kept for this visit (NEW badges)
 * and saved as seen, so they are not new the next time. Writes nothing when
 * nothing changed.
 */
export async function viewTab($: $, role: string, tab: string): Promise<void> {
  if (!isSlot(tab)) return
  const all = await read($, styles)
  const xpRole = xpRoleOf(role, all)
  const key = seenKey(xpRole, tab)
  const ids = specialAvailable(tab, xpRole, await xpContext($))
  const have = (await read($, seen))[key] ?? []
  const fresh = ids.filter(id => !have.includes(id))
  const shown = await read($, newHere)
  if (shown.key !== key || shown.ids.join() !== fresh.join()) await update($, newHere, () => ({ key, ids: fresh }))
  await markSeen($, key, ids)
}

/** Leaves a tab: what it showed counts as seen. */
export async function leaveTab($: $, role: string, tab: string): Promise<void> {
  if (!isSlot(tab)) return
  const all = await read($, styles)
  const xpRole = xpRoleOf(role, all)
  await markSeen($, seenKey(xpRole, tab), specialAvailable(tab, xpRole, await xpContext($)))
}

/** Ends a try-on and forgets the selected tile. */
export async function clearPreview($: $): Promise<void> {
  if ((await read($, tryOn)) !== '') await update($, tryOn, () => '')
  if ((await read($, selectedItem)) !== '') await update($, selectedItem, () => '')
}

// ---------------------------------------------------------------- unlocks

/** Reads saved presets, unlocks and seen items into state; at session start and when the room opens. */
export async function loadWardrobe($: $): Promise<void> {
  const savedPresets = await $.store.get('presets')
  if (isRecord(savedPresets)) {
    const clean: Record<string, Look> = {}
    for (const [name, look] of Object.entries(savedPresets)) if (presetName(name) === name) clean[name] = normalizeLook(look)
    await update($, presets, () => clean)
  }
  const savedUnlocks = await sealedGet($, 'unlocks')
  if (isStringList(savedUnlocks) && savedUnlocks.length > 0) {
    await update($, unlocked, list => {
      const fresh = savedUnlocks.filter(id => !list.includes(id))

      return fresh.length === 0 ? list : [...list, ...fresh]
    })
  }
  await loadSeen($)
}

export const unlockToast = (id: UnlockId): string => {
  const items = [...ITEM_BY_ID.values()].filter(item => item.unlock === id).map(item => item.label)
  const what = items.length > 0 ? items.join(', ') : UNLOCKS[id].label

  return `✨ Unlocked: ${what} (${UNLOCKS[id].label}: ${lowerFirst(UNLOCKS[id].hint)})`
}

/**
 * Earns the milestones the crew and history now meet: each is saved to the
 * store (merged with what other sessions earned) and toasted once, ever.
 * Writes nothing when nothing is new.
 */
export async function checkUnlocks($: $): Promise<void> {
  const ctx = { history: await read($, history), crew: await read($, crew) }
  const have = await read($, unlocked)
  if (newlyEarned(ctx, have).length === 0) return

  let fresh: UnlockId[] = []
  const saved = await sealedUpdate($, 'unlocks', held => {
    const stored = isStringList(held) ? held : []
    fresh = newlyEarned(ctx, [...have, ...stored])

    return [...new Set([...stored, ...have, ...fresh])]
  })
  await update($, unlocked, list => {
    const more = saved.filter(id => !list.includes(id))

    return more.length === 0 ? list : [...list, ...more]
  })
  for (const id of fresh) $.ui.toast(unlockToast(id))
}
