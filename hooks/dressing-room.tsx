// The dressing room: the /crew-style pane, a dark game "locker", side by
// side. Left: the character being dressed, its pose, Dice / Undo / Reset and
// the save box. Right: the slot tabs, the next unlock, a page of framed item
// tiles (Common → Rare → Epic → Legendary, locked ones mixed in: tried on in
// the preview, never saved), the clicked item's line, the theme and the
// pager. The header picks the role and opens the Goals, Presets and Role
// screens, each with ← Back.
//
// Look changes are drafts (in memory, per role) until SAVE; the crew pane
// keeps the saved style. The room never scrolls: every screen is drawn to fit
// the pane (see "fitting the pane"), and a pane too small shows a hint.

import { atom, read, update } from 'claude-code'
import type { ElementTable, EngineInterface, RenderInput, RenderNode, UiPressArgument } from 'claude-code'

import type { CrewAgent, CrewDigest, Look, RoleStyle, StyleDraft } from '../types'
import { itemSvg, lookEmoji, lookSvg } from './art'
import type { Mood } from './art'
import { SLOT_LABELS, THEME_LABELS, decodeLook, encodeLook, lookOf, normalizeLook, presetName, randomLook } from './looks'
import { BUILTIN_ROLES, COLOR_OPTIONS, DEFAULT_STYLES, formatCost, pickName, roleOf, styleOf } from './roles'
import { UNLOCKS, newlyEarned, progressText } from './unlocks'
import { ALL_ITEMS, ITEM_BY_ID, itemsFor } from './wardrobe/index'
import type { Item, Slot, Theme, Tier, UnlockId } from './wardrobe/canvas'
import { BASE_LOOK } from './wardrobe/legacy'
import { hatFor, loadProgress, loadSeen, markSeen, saveStyle, sealedGet, sealedUpdate, storeUpdate } from './state'
import { THEME, TIER_COLORS, TIER_LABELS, levelBadgeSvg, railIconSvg, swatchSvg, tabIconSvg, tileSvg, xpBarHeight, xpBarSvg } from './ui-art'
import type { TabId, TileState } from './ui-art'
import {
  LEVEL_FOR_TIER,
  crewLevelInfo,
  emptyProgress,
  itemAvailable,
  levelInfo,
  milestoneFraction,
  nextUnlocks,
  dayKey,
  rankFor,
  requirementText,
  roleXp,
  streakInfo,
  tierOf,
  totalXp,
  xpByRole,
  xpForLevel,
} from './xp'
import type { XpContext } from './xp'
import {
  CREW_HERO_WIDE,
  GOLD,
  PAGE_DOTS_HEIGHT,
  ROLE_CHIP_HEIGHT,
  TROPHY,
  UNLOCK_CARD_HEIGHT,
  crewEmblemSvg,
  crewHeroHeight,
  crewHeroSvg,
  groupDigits,
  pageDotsSvg,
  roleLevelSvg,
  trophiesPerRow,
  trophyHeight,
  trophySvg,
  unlockCardSvg,
} from './goals-art'
import { moddedWhat } from './seal'

const crew = atom({ plugin: 'agent-crew', key: 'crew' } as const, [], { shape: 'crew-1' })
const styles = atom({ plugin: 'agent-crew', key: 'styles' } as const, DEFAULT_STYLES, { shape: 'styles-1' })
const history = atom({ plugin: 'agent-crew', key: 'history' } as const, [], { shape: 'history-1' })
const editRole = atom({ plugin: 'agent-crew', key: 'editRole' } as const, 'Explore')
const editTab = atom({ plugin: 'agent-crew', key: 'editTab' } as const, 'hat')
const themeFilter = atom({ plugin: 'agent-crew', key: 'themeFilter' } as const, 'all')
const previewMood = atom({ plugin: 'agent-crew', key: 'previewMood' } as const, 'working')
const locks = atom({ plugin: 'agent-crew', key: 'locks' } as const, [])
const unlocked = atom({ plugin: 'agent-crew', key: 'unlocked' } as const, [])
const presets = atom({ plugin: 'agent-crew', key: 'presets' } as const, {}, { shape: 'presets-1' })
const codeNote = atom({ plugin: 'agent-crew', key: 'codeNote' } as const, '')
// 'undo-2': a list of earlier looks per role (it was one look).
const undoLooks = atom({ plugin: 'agent-crew', key: 'undo' } as const, {}, { shape: 'undo-2' })
const mixinMode = atom({ plugin: 'agent-crew', key: 'mixinMode' } as const, false)
const progress = atom({ plugin: 'agent-crew', key: 'progress' } as const, emptyProgress(), { shape: 'progress-1' })
const seen = atom({ plugin: 'agent-crew', key: 'seen' } as const, {})
const newHere = atom({ plugin: 'agent-crew', key: 'newHere' } as const, { key: '', ids: [] })
const tryOn = atom({ plugin: 'agent-crew', key: 'tryOn' } as const, '')
const selectedItem = atom({ plugin: 'agent-crew', key: 'selectedItem' } as const, '')
const modded = atom({ plugin: 'agent-crew', key: 'modded' } as const, null)
// Unsaved look changes, by role: in memory only, written to the store by Save alone.
const drafts = atom({ plugin: 'agent-crew', key: 'drafts' } as const, {}, { shape: 'drafts-1' })
const confirmClose = atom({ plugin: 'agent-crew', key: 'confirmClose' } as const, false)
// Which screen the room shows: 'room' (the locker), 'goals', 'presets' or 'role'.
const roomScreen = atom({ plugin: 'agent-crew', key: 'roomScreen' } as const, 'room')
// By slot (or a screen's list: 'presets', 'mixins'), the page shown; a slot with none shows the page with its item.
const pages = atom({ plugin: 'agent-crew', key: 'pages' } as const, {}, { shape: 'pages-1' })
const crewDigest = atom({ plugin: 'agent-crew', key: 'crewDigest' } as const, { types: [], running: 0, maxEffort: false }, { shape: 'digest-1' })

type $ = EngineInterface

export const EDITOR = 'agent-crew-style'
export const EDITOR_TITLE = 'Agent Crew · Dressing room'

/** The slot tabs, in the order drawn. */
export const SLOT_TABS: Slot[] = ['hat', 'outfit', 'back', 'prop', 'face', 'mouth', 'eyes', 'body', 'pet', 'background', 'effect']
/** Each tab's short name (and the header's screens'). */
export const TAB_LABELS: Record<TabId, string> = {
  hat: 'Hat',
  outfit: 'Outfit',
  back: 'Back',
  prop: 'Prop',
  face: 'Face',
  mouth: 'Mouth',
  eyes: 'Eyes',
  body: 'Color',
  pet: 'Pet',
  background: 'Scene',
  effect: 'Effect',
  role: 'Role',
  goals: 'Goals',
  presets: 'Presets',
}
const THEMES: Theme[] = ['adventure', 'fantasy', 'scifi', 'cozy', 'corporate', 'cyberpunk', 'medieval', 'military', 'japanese', 'space', 'basic']
const NO_NONE: Slot[] = ['body', 'eyes']
const MOODS: { value: Mood; label: string }[] = [
  { value: 'working', label: 'Working' },
  { value: 'waiting', label: 'Waiting' },
  // 'Finished', not 'Done': the pane's own Done button closes the room.
  { value: 'done', label: 'Finished' },
  { value: 'failed', label: 'Failed' },
]
const PRESET_CAP = 60
/** How many earlier looks Undo keeps per role. */
const UNDO_CAP = 30
const HEX = /^#[0-9a-fA-F]{6}$/

/** A milestone's few words under a locked tile. */
const SHORT_GOAL: Record<UnlockId, string> = {
  'explorer-10': '🏆 10 Explorers',
  'runs-25': '🏆 25 runs',
  'first-opus': '🏆 Opus run',
  'runs-100': '🏆 100 runs',
  'tokens-1m': '🏆 1M tokens',
  'crew-4': '🏆 4 at once',
  'night-owl': '🏆 Night owl',
  'all-roles': '🏆 All roles',
  'streak-7': '🏆 7-day streak',
  'squad-6': '🏆 6 at once',
  'flawless-20': '🏆 20 flawless',
  'max-effort': '🏆 Max effort',
  speedrun: '🏆 Under 30 s',
  'all-models': '🏆 3 models',
  'heavy-lifter': '🏆 1M in one',
  marathon: '🏆 30+ min run',
  'early-bird': '🏆 Early bird',
}

const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string')
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)
const isSlot = (tab: string): tab is Slot => (SLOT_TABS as string[]).includes(tab)

/** A text progress bar, '████░░', `cells` wide. */
export function textBar(fraction: number, cells: number): string {
  const p = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0
  const full = Math.round(p * cells)

  return '█'.repeat(full) + '░'.repeat(cells - full)
}

// ---------------------------------------------------------------- progression context

/** The role whose XP and unlocks apply to a style key or agent type. */
const xpRoleOf = (role: string, all: Record<string, RoleStyle>): string => (Object.hasOwn(all, role) && all[role] ? role : roleOf(role, all))

/**
 * The roles whose unlocks a role's look must meet. A role with a style of its
 * own: itself. A custom agent type not styled yet earns (and shows) the XP of
 * the role it falls under, but Save makes it a role of its own, with its own
 * XP: an item it may wear and keep must be open to both, so a borrowed level
 * never puts a locked item in a saved look.
 */
const lockRolesOf = (role: string, all: Record<string, RoleStyle>): string[] => {
  const xpRole = xpRoleOf(role, all)

  return xpRole === role ? [role] : [xpRole, role]
}

/** Whether an item is open to every one of `roles` (lockRolesOf). */
const openTo = (id: string, roles: readonly string[], ctx: XpContext): boolean => roles.every(r => itemAvailable(id, r, ctx))

/** How to unlock an item for `roles`: the first role it is locked for says. */
const lockText = (id: string, roles: readonly string[], ctx: XpContext): string => roles.map(r => requirementText(id, r, ctx)).find(t => t !== '') ?? ''

/** A role's name in the room's texts: its label, or a custom type's own name while it has no style yet. */
const roleName = (role: string, all: Record<string, RoleStyle>): string =>
  Object.hasOwn(all, role) || Object.hasOwn(DEFAULT_STYLES, role) ? styleOf(role, all).label : role

async function xpContext($: $): Promise<XpContext> {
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
function crewFromDigest(d: CrewDigest): CrewAgent[] {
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
function unlockProgress(itemId: string, role: string, ctx: XpContext): number {
  if (itemAvailable(itemId, role, ctx)) return 1
  const item = ITEM_BY_ID.get(itemId)
  if (item?.unlock) return milestoneFraction(item.unlock, ctx)
  const tier = tierOf(itemId)
  if (tier !== 'rare' && tier !== 'epic') return 0

  return Math.min(1, roleXp(ctx.progress, role) / xpForLevel(LEVEL_FOR_TIER[tier]))
}

/** A locked item's requirement in a few characters: '🔒 Lv 5', '🏆 25 runs'. */
function shortRequirement(itemId: string): string {
  const item = ITEM_BY_ID.get(itemId)
  if (item?.unlock) return SHORT_GOAL[item.unlock]
  const tier = tierOf(itemId)

  return tier === 'rare' || tier === 'epic' ? `🔒 Lv ${LEVEL_FOR_TIER[tier]}` : ''
}

/** `text` padded to `width` columns, for the terminal's aligned rows (never cut). */
const col = (text: string, width: number): string => text.padEnd(width)

/** The rare-and-up items of a slot a role has now (the ones a NEW badge can mark). */
function specialAvailable(slot: Slot, role: string, ctx: XpContext): string[] {
  return itemsFor(slot)
    .filter(item => tierOf(item.id) !== 'common' && itemAvailable(item.id, role, ctx))
    .map(item => item.id)
}

const seenKey = (role: string, slot: Slot): string => `${role}:${slot}`

/**
 * Opens a tab for a role: its new items are kept for this visit (NEW badges)
 * and saved as seen, so they are not new the next time. Writes nothing when
 * nothing changed.
 */
async function viewTab($: $, role: string, tab: string): Promise<void> {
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
async function leaveTab($: $, role: string, tab: string): Promise<void> {
  if (!isSlot(tab)) return
  const all = await read($, styles)
  const xpRole = xpRoleOf(role, all)
  await markSeen($, seenKey(xpRole, tab), specialAvailable(tab, xpRole, await xpContext($)))
}

/** Ends a try-on and forgets the selected tile. */
async function clearPreview($: $): Promise<void> {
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

/** Opens the dressing room with what other sessions saved (presets, unlocks, XP) read in. */
export async function openDressingRoom($: $): Promise<void> {
  await loadWardrobe($)
  await loadProgress($, await read($, history)).catch(() => undefined)
  await clearPreview($)
  // A new pane opens on the locker, each grid on the page with its item (one already open stays as it is).
  if (!(await isRoomUp($))) {
    if ((await read($, roomScreen)) !== 'room') await update($, roomScreen, () => 'room')
    await resetPages($)
  }
  const tab = await read($, editTab)
  if (!isSlot(tab)) await update($, editTab, () => 'hat')
  await viewTab($, await read($, editRole), await read($, editTab))
  await $.ui.open({ id: EDITOR, title: EDITOR_TITLE })
}

/** Whether the room's pane is open, by the engine's record. */
async function isRoomUp($: $): Promise<boolean> {
  return (await $.ui.panes().catch(() => [])).some(pane => pane.id === EDITOR)
}

const unlockToast = (id: UnlockId): string => {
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

// ---------------------------------------------------------------- changing a look

/** A role's saved style: its own, else a copy of the one it falls under. */
async function styleFor($: $, role: string): Promise<RoleStyle> {
  const all = await read($, styles)

  return styleOf(Object.hasOwn(all, role) ? role : roleOf(role, all), all)
}

const sameLook = (a: Look, b: Look): boolean => SLOT_TABS.every(slot => a[slot] === b[slot])
const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every(x => b.includes(x))

/** The style the room shows: the saved one with the role's draft (look, mix-ins, a pasted color and label) on top. */
export function shownStyle(saved: RoleStyle, draft: StyleDraft | undefined): RoleStyle {
  if (!draft) return saved

  return { ...saved, look: draft.look, mixins: draft.mixins, ...(draft.color ? { color: draft.color } : {}), ...(draft.label ? { label: draft.label } : {}) }
}

/** Whether a draft changes nothing the saved style has (it is then dropped). */
function changesNothing(saved: RoleStyle, d: StyleDraft): boolean {
  return (
    sameLook(lookOf(saved), d.look) &&
    sameSet(saved.mixins ?? [], d.mixins) &&
    (d.color === undefined || d.color === saved.color) &&
    (d.label === undefined || d.label === saved.label)
  )
}

async function shownStyleFor($: $, role: string): Promise<RoleStyle> {
  return shownStyle(await styleFor($, role), (await read($, drafts))[role])
}

/**
 * Changes a role's draft (made from the saved style the first time). A draft
 * that ends up the same as the saved style is dropped, so "unsaved" clears.
 * Never writes the store: Save does (saveDrafts).
 */
async function editDraft($: $, role: string, change: (d: StyleDraft) => StyleDraft): Promise<void> {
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
async function settleConfirm($: $): Promise<void> {
  if (!(await read($, confirmClose))) return
  if (Object.keys(await read($, drafts)).length === 0) await update($, confirmClose, () => false)
}

/** Drops fields from a role's draft (a Role-tab color or label just saved wins over a pasted one). */
async function dropFromDraft($: $, role: string, fields: readonly (keyof StyleDraft)[]): Promise<void> {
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
async function saveSetting($: $, role: string, patch: Partial<RoleStyle>): Promise<void> {
  await saveStyle($, role, patch)
  await dropFromDraft($, role, (['color', 'label'] as const).filter(f => f in patch))
}

/** Changes a role's look in its draft, remembering the look shown before for Undo. */
async function setLook($: $, role: string, look: Look, opts: { undo?: boolean; patch?: Partial<StyleDraft> } = {}): Promise<void> {
  const old = lookOf(await shownStyleFor($, role))
  if (opts.undo !== false && !sameLook(old, look)) {
    await update($, undoLooks, u => ({ ...u, [role]: [...(u[role] ?? []), old].slice(-UNDO_CAP) }))
  }
  await editDraft($, role, d => ({ ...d, ...opts.patch, look }))
}

/** Items the role hasn't unlocked (milestone or level), put back to the slot's default; how many were. */
async function withoutLocked($: $, role: string, look: Look): Promise<{ look: Look; removed: number }> {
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
async function pressTile($: $, role: string, slot: Slot, id: string): Promise<void> {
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

async function toggleMixin($: $, role: string, slot: Slot, id: string): Promise<void> {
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

async function roll($: $, role: string): Promise<void> {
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
async function undo($: $, role: string): Promise<void> {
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
function defaultStyleFor(role: string, all: Record<string, RoleStyle>): RoleStyle {
  return DEFAULT_STYLES[role] ?? all[roleOf(role, DEFAULT_STYLES)] ?? DEFAULT_STYLES[roleOf(role, DEFAULT_STYLES)] ?? DEFAULT_STYLES.other!
}

async function resetLook($: $, role: string): Promise<void> {
  const base = defaultStyleFor(role, await read($, styles))
  await clearPreview($)
  await setLook($, role, lookOf(base), { patch: { mixins: [...(base.mixins ?? [])] } })
}

/** Reset whole role: the built-in's default saved at once (as before drafts), and its unsaved changes dropped. */
async function resetRole($: $, role: string): Promise<void> {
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
function draftLabels(pending: Record<string, StyleDraft>, all: Record<string, RoleStyle>): string {
  return Object.keys(pending)
    .map(role => draftLabel(role, pending[role], all))
    .join(', ')
}

/**
 * The name a role's draft goes by: its label (a pasted one first). A custom
 * type with no style of its own yet goes by its own name, not the label of the
 * role it falls under: that role is not what Save writes.
 */
function draftLabel(role: string, d: StyleDraft | undefined, all: Record<string, RoleStyle>): string {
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

// ---------------------------------------------------------------- screens and pages

/** The room's screens: the locker itself, and the three its header opens (each with ← Back). */
export const SCREENS = ['room', 'goals', 'presets', 'role'] as const
export type Screen = (typeof SCREENS)[number]
const isScreen = (v: string): v is Screen => (SCREENS as readonly string[]).includes(v)

/**
 * Shows one of the room's screens. Leaving the locker counts its tab as seen
 * and ends a try-on; coming back opens the tab again (its NEW badges).
 */
async function showScreen($: $, to: Screen): Promise<void> {
  const from = await read($, roomScreen)
  if (from === to) return
  const role = await read($, editRole)
  const tab = await read($, editTab)
  if (from === 'room') await leaveTab($, role, tab)
  await update($, roomScreen, () => to)
  if ((await read($, codeNote)) !== '') await update($, codeNote, () => '')
  await clearPreview($)
  if (to === 'room') await viewTab($, role, tab)
}

/** Mix-in picking on (the locker's tiles add or remove mix-ins) or off (back to the Role screen, where they are listed). */
async function setPicking($: $, on: boolean): Promise<void> {
  if ((await read($, mixinMode)) !== on) await update($, mixinMode, () => on)
  await showScreen($, on ? 'room' : 'role')
}

/** Turns a list to a page: a slot's grid (by slot), or a screen's list ('presets', 'mixins'). */
async function setPage($: $, key: string, page: number): Promise<void> {
  const n = Number.isFinite(page) ? Math.max(0, Math.floor(page)) : 0
  if ((await read($, pages))[key] === n) return
  await update($, pages, p => ({ ...p, [key]: n }))
}

/** A slot opened: its grid shows the page with the item the look shows (no page stored). */
async function autoPage($: $, key: string): Promise<void> {
  if (!Object.hasOwn(await read($, pages), key)) return
  await update($, pages, p => {
    const out = { ...p }
    delete out[key]

    return out
  })
}

/** Every list back to its first page, every grid to the page with its item. */
async function resetPages($: $): Promise<void> {
  if (Object.keys(await read($, pages)).length > 0) await update($, pages, () => ({}))
}

/** Opens a slot's tab (pressed again, it goes back to the page with the item worn). */
async function switchTab($: $, to: Slot): Promise<void> {
  const role = await read($, editRole)
  const from = await read($, editTab)
  if (from !== to) {
    await leaveTab($, role, from)
    await update($, editTab, () => to)
  }
  await clearPreview($)
  await viewTab($, role, to)
  await autoPage($, to)
}

async function switchRole($: $, to: string): Promise<void> {
  const tab = await read($, editTab)
  await leaveTab($, await read($, editRole), tab)
  await update($, editRole, () => to)
  await update($, codeNote, () => '')
  await clearPreview($)
  await resetPages($)
  await viewTab($, to, tab)
}

/** A slot's items as the grid shows them: Common → Rare → Epic → Legendary, the wardrobe's own order within a tier, locked ones mixed in. */
export function sortedItems(slot: Slot): Item[] {
  return itemsFor(slot)
    .map((item, order) => ({ item, order, rank: TIER_RANK[tierOf(item.id)] }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(x => x.item)
}
const TIER_RANK: Record<Tier, number> = { common: 0, rare: 1, epic: 2, legendary: 3 }

// ---------------------------------------------------------------- presets and codes

async function savePreset($: $, role: string, raw: string): Promise<void> {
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

function normalizePresets(raw: Record<string, unknown>): Record<string, Look> {
  const out: Record<string, Look> = {}
  for (const [name, look] of Object.entries(raw)) if (presetName(name) === name) out[name] = normalizeLook(look)

  return out
}

async function deletePreset($: $, name: string): Promise<void> {
  const saved = await storeUpdate($, 'presets', held => {
    const out: Record<string, unknown> = isRecord(held) ? { ...held } : {}
    delete out[name]

    return out
  })
  await update($, presets, () => normalizePresets(saved))
}

/** A preset or a pasted code, into the role's draft without the items it hasn't unlocked; how many were left off. */
async function applyLook($: $, role: string, look: Look, patch?: Partial<StyleDraft>): Promise<number> {
  const { look: clean, removed } = await withoutLocked($, role, normalizeLook(look))
  await clearPreview($)
  await setLook($, role, clean, { patch })

  return removed
}

const leftOff = (n: number): string =>
  `${n} item${n === 1 ? '' : 's'} you haven't unlocked yet ${n === 1 ? 'was' : 'were'} left off`

async function pasteCode($: $, role: string, text: string): Promise<void> {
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

// ---------------------------------------------------------------- the Goals screen's data

/** One of the closest unlocks across roles. */
export type GoalUnlock = {
  itemId: string
  label: string
  emoji: string
  tier: Tier
  /** The role whose level opens it; '' for a milestone's item (open to every role once earned). */
  role: string
  /** What to do: 'Reach Explorer level 5 (now 3)', a milestone's hint. */
  how: string
  /** The few words above its bar: '7 / 10 runs', '320 / 560 XP'. */
  barLabel: string
  progress: number
}

/** A role's level and XP. */
export type GoalRole = {
  role: string
  label: string
  color: string
  emoji: string
  level: number
  rank: string
  into: number
  needed: number
  progress: number
  /** The role being dressed. */
  isHere: boolean
}

/** A legendary milestone and the items it opens. */
export type GoalMilestone = {
  id: UnlockId
  label: string
  hint: string
  isDone: boolean
  progress: number
  /** Its count so far ('7 / 10'), '' when earned or when it has none. */
  count: string
  items: { id: string; label: string; emoji: string }[]
}

/** Everything the Goals screen shows, worked out from the crew's progress (goalsData). */
export type GoalsData = {
  crew: {
    level: number
    into: number
    needed: number
    progress: number
    totalXp: number
    /** Items open to at least one role, of all items. */
    collected: number
    totalItems: number
    /** Days in a row, when 2 or more and still alive; else 0. */
    streak: number
  }
  /** Saved progress changed outside the mod ('Modded'), or null. */
  modded: { since: string; what: string } | null
  /** The closest unlocks, closest first (8 at most). */
  closest: GoalUnlock[]
  /** No unlock has any progress yet. */
  isNothingClose: boolean
  /** Every item is unlocked. */
  isAllUnlocked: boolean
  /** Every role with XP (and the one being dressed), the most played first. */
  roles: GoalRole[]
  /** Every milestone: the nearest first, earned ones last. */
  milestones: GoalMilestone[]
  earned: number
  /** One line on how XP is earned (shown under the next unlocks where it fits). */
  howToEarn: string
}

/**
 * The Goals screen's data: the crew's level, the closest unlocks across
 * roles, each role's XP, the legendary milestones. Pure: from the XP context
 * (progress, unlocks, history, the crew), the saved styles and the role being
 * dressed.
 */
export function goalsData(o: {
  ctx: XpContext
  styles: Record<string, RoleStyle>
  xpRole: string
  now: number
  modded?: { since: number; keys: string[] } | null
}): GoalsData {
  const { ctx, styles: allStyles, xpRole } = o
  const crewInfo = crewLevelInfo(totalXp(ctx.progress))
  const roles = [...new Set([...Object.keys(allStyles), ...Object.keys(xpByRole(ctx.progress))])]
  const collected = ALL_ITEMS.filter(item => roles.some(r => itemAvailable(item.id, r, ctx))).length
  const streak = streakInfo(ctx.progress, o.now)
  const milestoneCtx = { history: ctx.history ?? [], crew: ctx.crew ?? [] }
  const barLabel = (item: Item, role: string): string => {
    if (item.unlock) return progressText(item.unlock, milestoneCtx) || 'Not yet'
    const tier = tierOf(item.id)
    if (tier !== 'rare' && tier !== 'epic') return ''

    return `${roleXp(ctx.progress, role)} / ${xpForLevel(LEVEL_FOR_TIER[tier])} XP`
  }

  // The closest unlocks across roles: each role's two nearest, then every milestone's item, nearest first;
  // an item two roles are near shows once (the nearer).
  const candidates: { itemId: string; role: string; text: string; progress: number }[] = []
  for (const r of roles) {
    for (const u of nextUnlocks(r, ctx, 40).filter(u => !ITEM_BY_ID.get(u.itemId)?.unlock).slice(0, 2)) candidates.push({ ...u, role: r })
  }
  for (const u of nextUnlocks(xpRole, ctx, 200).filter(u => ITEM_BY_ID.get(u.itemId)?.unlock)) candidates.push({ ...u, role: '' })
  const closest = candidates
    .sort((a, b) => b.progress - a.progress)
    .filter((u, i, all) => all.findIndex(o => o.itemId === u.itemId) === i)
    .slice(0, 8)
    .flatMap((u): GoalUnlock[] => {
      const item = ITEM_BY_ID.get(u.itemId)
      if (!item) return []

      return [
        {
          itemId: item.id,
          label: item.label,
          emoji: item.emoji,
          tier: tierOf(item.id),
          role: u.role,
          how: item.unlock ? UNLOCKS[item.unlock].hint : u.text,
          barLabel: barLabel(item, u.role),
          progress: u.progress,
        },
      ]
    })

  // Roles never played stay out of 'XP by role' (the one being dressed stays in).
  const byXp = roles.filter(r => r === xpRole || roleXp(ctx.progress, r) > 0).sort((a, b) => roleXp(ctx.progress, b) - roleXp(ctx.progress, a))
  const milestones = (Object.keys(UNLOCKS) as UnlockId[])
    .map((id, order) => ({ id, order, isDone: ctx.unlocked.includes(id), frac: ctx.unlocked.includes(id) ? 1 : milestoneFraction(id, ctx) }))
    .sort((a, b) => Number(a.isDone) - Number(b.isDone) || b.frac - a.frac || a.order - b.order)
    .map(
      (m): GoalMilestone => ({
        id: m.id,
        label: UNLOCKS[m.id].label,
        hint: UNLOCKS[m.id].hint,
        isDone: m.isDone,
        progress: m.frac,
        count: m.isDone ? '' : progressText(m.id, milestoneCtx),
        items: ALL_ITEMS.filter(item => item.unlock === m.id).map(item => ({ id: item.id, label: item.label, emoji: item.emoji })),
      }),
    )

  return {
    crew: {
      level: crewInfo.level,
      into: crewInfo.into,
      needed: crewInfo.needed,
      progress: crewInfo.progress,
      totalXp: totalXp(ctx.progress),
      collected,
      totalItems: ALL_ITEMS.length,
      streak: streak.alive && streak.count >= 2 ? streak.count : 0,
    },
    modded: o.modded ? { since: dayKey(o.modded.since), what: moddedWhat(o.modded) } : null,
    closest,
    isNothingClose: closest.length > 0 && closest.every(u => u.progress === 0),
    isAllUnlocked: candidates.length === 0,
    roles: byXp.map(r => {
      const s = styleOf(r, allStyles)
      const info = levelInfo(roleXp(ctx.progress, r))

      return {
        role: r,
        label: s.label,
        color: s.color,
        emoji: lookEmoji(lookOf(s)),
        level: info.level,
        rank: rankFor(info.level),
        into: info.into,
        needed: info.needed,
        progress: info.progress,
        isHere: r === xpRole,
      }
    }),
    milestones,
    earned: milestones.filter(m => m.isDone).length,
    howToEarn: 'How to earn XP: +40 per finished agent, plus bonuses for tokens, first runs and streaks.',
  }
}

// ---------------------------------------------------------------- fitting the pane

/*
 * THE ROOM NEVER SCROLLS. Every screen is drawn to fit the pane's rows
 * (e.props.scroll.bodyRows) and columns (e.props.bodyColumns); what doesn't
 * fit goes on pages (the item grid, the presets, the mix-ins) and on screens
 * of its own (Goals, Presets, Role). A pane too small for it shows a hint,
 * which keeps a way on: ← Back on a screen, Save / Discard / Keep editing
 * while Done asks, else Goals (it fits narrower panes) and Done.
 *
 * Heights are counted over, never under, from estimates:
 *
 * - The terminal counts exactly: a line of text, a Select or a Button is one
 *   row; an Input its label's line and its label and text wrapped at the
 *   column's width (InputProps: it wraps), at least two; rows of chips wrap
 *   at the column's width, each chip its label's cells (an emoji two) and 4
 *   more. A row whose second part is a Box that wraps (the header's nav or
 *   confirm strip, the theme and lock under the grid) counts that Box on a
 *   line of its own once it no longer fits beside (besideLines).
 * - Svg surfaces lay out in CSS px, and the typings give no px for a row
 *   (RenderViewport: "the pane's height over the line height of its code
 *   font"). Code fonts draw lines of about 16-20 px: a column's px are
 *   divided by PX_PER_ROW, 16, and rounded up, so the room comes out a
 *   little short of the pane, never past it. Spacing (gap, padding) is in
 *   cells (the typings: "a number of character cells"): a cell is a row.
 * - Desktop (cards): a line of caption text 18 px, a chip 28, a Select 34, an
 *   Input 52 (label and field), a tile 56 and its name 18.
 * - VS Code and the phones (list: they draw a card Button's label alone, so
 *   the items are a list of buttons): native controls run taller, a button
 *   40 px, a Select 44, an Input 64.
 * - Columns: a Box's width counts in cells; a chip's width is its label's
 *   cells and its padding (an icon 3 more), a Select's its value's and 6.
 * - A row (Svg surfaces) or none (terminal) is kept spare.
 */

/** CSS px counted for each of a pane's rows on Svg surfaces: the least a code font's line takes (see above). */
export const PX_PER_ROW = 16
/** How a surface draws the room: desktop cards, VS Code and the phones' lists, the terminal's text. */
export type Mode = 'cards' | 'list' | 'text'
/** Each mode's sizes: padding, the left column and the gap after it in cells; heights in px (rows in the terminal). */
export const SIZES: Record<
  Mode,
  { padX: number; padY: number; left: number; leftMin: number; gap: number; spare: number; text: number; chip: number; select: number; input: number; tile: number; tileName: number; chipPad: number }
> = {
  cards: { padX: 2, padY: 1, left: 30, leftMin: 26, gap: 2, spare: 1, text: 18, chip: 28, select: 34, input: 52, tile: 56, tileName: 18, chipPad: 2 },
  list: { padX: 1, padY: 1, left: 24, leftMin: 24, gap: 2, spare: 1, text: 18, chip: 40, select: 44, input: 64, tile: 0, tileName: 0, chipPad: 4 },
  text: { padX: 0, padY: 0, left: 20, leftMin: 20, gap: 2, spare: 0, text: 1, chip: 1, select: 1, input: 2, tile: 0, tileName: 0, chipPad: 4 },
}
/** The left column's width at `inner` cells across the body: narrower (leftMin) in a narrow desktop pane. */
export const leftColumns = (mode: Mode, inner: number): number => (inner < 76 ? SIZES[mode].leftMin : SIZES[mode].left)
/** A tile's box, in cells across (desktop). */
export const TILE_COLS = 10
/** The fewest tiles a desktop grid row takes, the fewest items a list page shows: less is a cramped room, and the hint shows. */
export const MIN_PER_ROW = 2
export const MIN_LIST = 3
/** The right column's least width, in cells, by mode. */
const MIN_RIGHT: Record<Mode, number> = { cards: MIN_PER_ROW * (TILE_COLS + 1) - 1, list: 24, text: 26 }
/** The fewest cells across the Goals screen's body takes (one column, the switcher's tabs), by mode. */
const GOALS_MIN_INNER: Record<Mode, number> = { cards: 30, list: 34, text: 30 }
/** Rows assumed when a pane gives none. */
const DEFAULT_ROWS = 30

/** The fewest columns the room takes side by side, by mode. */
export function minColumns(mode: Mode): number {
  const k = SIZES[mode]

  return 2 * k.padX + k.leftMin + k.gap + MIN_RIGHT[mode]
}

/** A height: px (Svg surfaces) and cells of spacing, or rows (the terminal: px 0). */
export type Size = { px: number; cells: number }
/** The rows a height takes, counted over. */
export const rowsOf = (s: Size): number => Math.ceil(s.px / PX_PER_ROW) + s.cells
const addSizes = (...list: Size[]): Size => ({ px: list.reduce((n, s) => n + s.px, 0), cells: list.reduce((n, s) => n + s.cells, 0) })

/** Cells a text takes on a monospace grid: an emoji or a wide character two. */
export function cellsOf(text: string): number {
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0
    if (c === 0xfe0f || c === 0x200d) continue
    const wide =
      c >= 0x1f000 ||
      (c >= 0x2600 && c <= 0x27bf) ||
      (c >= 0x1100 && c <= 0x115f) ||
      (c >= 0x2e80 && c <= 0xa4cf) ||
      (c >= 0xac00 && c <= 0xd7a3) ||
      (c >= 0xf900 && c <= 0xfaff) ||
      (c >= 0xff00 && c <= 0xff60)
    n += wide ? 2 : 1
  }

  return n
}

/** `text` cut to `max` cells, with '…'. */
export function clip(text: string, max: number): string {
  if (cellsOf(text) <= max) return text
  let out = ''
  for (const ch of text) {
    if (cellsOf(out + ch) + 1 > max) break
    out += ch
  }

  return out.trimEnd() + '…'
}

/** Lines a wrapping row of items of these widths (cells) takes at `width`, a cell between items. */
export function wrapLines(widths: readonly number[], width: number): number {
  let lines = 1
  let used = 0
  for (const w of widths) {
    if (used > 0 && used + 1 + w > width) {
      lines += 1
      used = 0
    }
    used += (used > 0 ? 1 : 0) + w
  }

  return lines
}

/**
 * Lines a wrapping row takes whose first item is `first` cells and whose
 * second is a Box of `group` items that wraps itself: the Box stays beside
 * the first item when it fits whole, else it moves to a line of its own and
 * wraps there (flexbox moves an item whole before it wraps inside it).
 */
export function besideLines(first: number, group: readonly number[], width: number): number {
  const groupW = group.reduce((n, w, i) => n + (i > 0 ? 1 : 0) + w, 0)

  return first + 1 + groupW <= width ? 1 : 1 + wrapLines(group, width)
}

/** Lines a text of `len` cells wraps to at `width`. */
const linesOf = (len: number, width: number): number => Math.max(1, Math.ceil(len / Math.max(8, width)))

/** The Svg element of a surface's table, where it has one (never in the terminal). */
function svgOf(table: ElementTable, surface: string) {
  return surface !== 'terminal' && 'Svg' in table ? table.Svg : undefined
}
type SvgElement = NonNullable<ReturnType<typeof svgOf>>

/** What a screen's body draws with (goalsScreen): the surface's elements, its size, the room's pages (no `$`: turn() reaches it). */
export type ScreenKit = {
  e: RenderInput<'Pane'>
  /** The surface's elements: Box, Text, Button… */
  el: ElementTable
  /** The Svg element on Svg surfaces; undefined in the terminal, which draws text. */
  Svg: SvgElement | undefined
  mode: Mode
  /** Cells across the body. */
  columns: number
  /** Rows the body may take, as rowsOf counts them (px over PX_PER_ROW, spacing cells): never more. */
  rows: number
  /** A list's page as stored (0 when none: clamp it to the pages there are). */
  page: (key: string) => number
  /** Turns a list to a page (redraws). */
  turn: (key: string, page: number) => Promise<void>
}

// ---------------------------------------------------------------- the Goals screen

/*
 * The Goals screen is a game's progress page: a hero with the crew's level
 * emblem and XP ring, showcase cards for the next unlocks, a trophy shelf of
 * the legendary milestones (paged) and the XP by role. It is planned to fit
 * like the rest of the room (planGoals): every piece's height is known (the
 * art's own heights in hooks/goals-art.ts; text and buttons from SIZES), and
 * the richest layout that fits the rows wins:
 *
 * 1. Two columns (the crew left, the goals right), everything showing.
 * 2. Two columns, the right one switching between Unlocks and Trophies.
 * 3. One column, everything showing.
 * 4. One column switching between Crew, Unlocks and Trophies.
 *
 * Within a layout the hero drops its stats before the room gives up, the
 * role chips go from 4 to 2 to none, and the shelf takes as many rows of
 * trophies as fit (pages hold the rest). None fitting: the "taller" hint.
 *
 * Widths: the art is sized in CSS px from the columns at PX_PER_COL px a
 * cell, the least a code font's advance takes, so it comes out a little
 * narrower than its column, never wider. The terminal draws the same screen
 * in lines of text.
 */

/** CSS px counted for each cell across on Svg surfaces (code fonts advance 7.2-8.4 px a cell): the Goals art's widths. */
export const PX_PER_COL = 7
/** The Goals screen's views, when a switcher picks between them: the crew (level, roles), the next unlocks, the milestones. */
export const GOALS_VIEWS = ['crew', 'unlocks', 'trophies'] as const
export type GoalsView = (typeof GOALS_VIEWS)[number]
const GOALS_VIEW_LABELS: Record<GoalsView, string> = { crew: 'Crew', unlocks: 'Unlocks', trophies: 'Trophies' }
/** The hero's width in the left column, px; the column is this many px in cells. */
const HERO_LEFT = 260
/** A trophy's width on the shelf, px (trophyHeight gives its height). */
const TROPHY_W = TROPHY.width
/** A next-unlock card's narrowest and widest, px. */
const CARD_MIN = 136
const CARD_MAX = 220
/** A role chip's width, px, in one column. */
const ROLE_W = 124
/** The emblem of the compact hero, px. */
const EMBLEM = 88
/** Most role chips shown: the most played. */
const ROLES_SHOWN = 4

/** The crew hero: stacked with stats, stacked bare, wide (side by side), or a small emblem and lines of text. */
type HeroKind = 'tall' | 'bare' | 'wide' | 'compact'

/** How the Goals screen is laid out to fit (planGoals). */
export type GoalsPlan = {
  /** Two columns: the crew left (leftCols cells), the goals right. */
  isTwo: boolean
  leftCols: number
  /** The views a switcher picks between; [] when everything shows at once. */
  tabs: GoalsView[]
  hero: HeroKind
  /** The hero's width, px. */
  heroW: number
  /** Role chips shown, how many a row, each this wide (px). */
  roles: number
  rolePerRow: number
  roleW: number
  /** Next-unlock cards shown and their width (px). */
  cards: number
  cardW: number
  /** Trophies a shelf row holds, and the rows a shelf page shows. */
  perRow: number
  shelfRows: number
  /** A narrow switcher: the Trophies tab without its count; the shelf's pager on a line of its own. */
  isShortTabs: boolean
  isPagerBelow: boolean
  /** The how-to-earn line under the next unlocks (goalsTip). */
  isTip: boolean
}

/** The terminal's Goals plan, in lines. */
export type GoalsTextPlan = {
  /** A blank line between sections (1) or none (0). */
  gap: number
  /** The hero's lines: 3 (level, XP bar, stats) or 2. */
  heroLines: number
  /** Next-unlock lines under their title. */
  unlockLines: number
  /** The 'XP by role' line. */
  isRoles: boolean
  /** The trophy lines a page shows, and every line of trophies (each a list of milestone indexes). */
  shelfLines: number
  lines: number[][]
  /** The how-to-earn line under the next unlocks (goalsTip). */
  isTip: boolean
}

/** The width an Svg document draws at, from its own width attribute. */
const svgWidth = (source: string): number => Number(/ width="(\d+(?:\.\d+)?)"/.exec(source)?.[1] ?? 0)
const goalsRank = (data: GoalsData): string => rankFor(data.crew.level)
const earnedFirst = (data: GoalsData): GoalMilestone[] => [...data.milestones.filter(m => m.isDone), ...data.milestones.filter(m => !m.isDone)]
const milestoneDetail = (m: GoalMilestone): string => (m.isDone ? 'Earned' : m.count || (m.progress > 0 ? `${Math.round(m.progress * 100)}%` : 'One-time'))
/** A next unlock's requirement: what to do, and for a milestone's item its count so far. */
const unlockRequirement = (u: GoalUnlock): string => (u.role || !u.barLabel ? u.how : `${u.how} (${u.barLabel})`)
const crewStats = (data: GoalsData): { label: string; value: string }[] => [
  { label: 'Milestones', value: `${data.earned} / ${data.milestones.length}` },
  data.crew.streak > 0 ? { label: 'Streak', value: `${data.crew.streak} days` } : { label: 'Total XP', value: groupDigits(data.crew.totalXp) },
  { label: 'Collected', value: `${data.crew.collected} / ${data.crew.totalItems}` },
]
const heroAlt = (data: GoalsData): string => {
  const c = data.crew
  const left = c.needed > c.into ? `, ${groupDigits(c.needed - c.into)} to level ${c.level + 1}` : ''

  return `Crew level ${c.level}, ${goalsRank(data)}: ${groupDigits(c.into)} / ${groupDigits(c.needed)} XP${left}. Milestones ${data.earned} / ${data.milestones.length}. Collected ${c.collected} / ${c.totalItems}.`
}

/**
 * The Goals screen's layout on Svg surfaces: the richest that fits `rows`
 * (as rowsOf counts them) at `columns` cells across; undefined when none does.
 * Heights mirror goalsScreen's tree exactly: a column's children and the
 * cells of gap between them, a row's tallest child.
 */
export function planGoals(mode: Mode, columns: number, rows: number, data: GoalsData): GoalsPlan | undefined {
  if (mode === 'text') return undefined
  const plain = planGoalsWith(mode, columns, rows, data, false)
  if (!plain || !goalsTip(data)) return plain
  // The how-to-earn line, where it fits without giving up anything else.
  const tipped = planGoalsWith(mode, columns, rows, data, true)
  const shape = (p: GoalsPlan): string => JSON.stringify({ ...p, isTip: false })

  return tipped && shape(tipped) === shape(plain) ? tipped : plain
}

/** The line under the next unlocks: how XP is earned, or that nothing is close yet; '' when everything is unlocked. */
const goalsTip = (data: GoalsData): string =>
  data.closest.length === 0 ? '' : data.isNothingClose ? 'Nothing is close yet. Finish a few agents to start earning XP.' : data.howToEarn

/** Lines the tip wraps to under the crew, in the left column of two. */
const GOALS_TIP_LINES = 3

/** A switcher tab's label: the Trophies tab with its count unless the column is narrow. */
const goalsTabLabel = (v: GoalsView, data: GoalsData, isShort: boolean): string =>
  v === 'trophies' && !isShort ? `${GOALS_VIEW_LABELS[v]} ${data.earned}/${data.milestones.length}` : GOALS_VIEW_LABELS[v]

/** The width pageDotsSvg draws `pages` dots at, px. */
const pageDotsWidth = (pages: number): number => (pages <= 1 ? 0 : 18 + 12 * (Math.min(24, pages) - 1))

function planGoalsWith(mode: Exclude<Mode, 'text'>, columns: number, rows: number, data: GoalsData, isTip: boolean): GoalsPlan | undefined {
  const K = SIZES[mode]
  const px = (n: number): Size => ({ px: n, cells: 0 })
  /** A column of parts with a cell of gap between them. */
  const stack = (...parts: (Size | undefined)[]): Size => {
    const list = parts.filter((s): s is Size => !!s)

    return addSizes(...list, { px: 0, cells: Math.max(0, list.length - 1) })
  }
  const tallest = (...list: Size[]): Size => list.reduce((a, b) => (rowsOf(b) > rowsOf(a) ? b : a))
  const fits = (s: Size): boolean => rowsOf(data.modded ? stack(s, px(K.text)) : s) <= rows
  const W = columns * PX_PER_COL
  const hasCards = data.closest.length > 0
  const heroH = (kind: HeroKind, w: number): number => (kind === 'compact' ? EMBLEM : crewHeroHeight({ width: w, stats: kind === 'bare' ? [] : crewStats(data) }))
  const rolesSize = (n: number, perRow: number): Size | undefined => {
    if (n <= 0) return undefined
    const lines = Math.ceil(n / perRow)

    return { px: K.text + lines * ROLE_CHIP_HEIGHT, cells: lines - 1 }
  }
  /** The next unlocks; in one column the tip line under them (two columns put it under the crew). */
  const unlocksSize = (isTitled: boolean, isOneColumn = true): Size =>
    px((isTitled ? K.text : 0) + (hasCards ? UNLOCK_CARD_HEIGHT : K.text) + (isTip && isOneColumn ? K.text : 0))
  const shelfSize = (r: number, isHeaded: boolean): Size => px((isHeaded ? K.chip : 0) + r * trophyHeight(TROPHY_W))
  const switcher = px(K.chip)
  const roleCounts = [...new Set([Math.min(ROLES_SHOWN, data.roles.length), Math.min(2, data.roles.length), 0])]
  const geometry = (w: number) => {
    const across = Math.max(1, Math.floor((w + PX_PER_COL) / (CARD_MIN + PX_PER_COL)))
    const cards = Math.max(1, Math.min(w >= 4 * 168 + 3 * PX_PER_COL ? 4 : 3, data.closest.length || 1, across))
    const cardW = Math.max(CARD_MIN, Math.min(CARD_MAX, Math.floor((w - (cards - 1) * PX_PER_COL) / cards)))
    const perRow = trophiesPerRow(w - 2 * PX_PER_COL, TROPHY_W, PX_PER_COL)

    return { cards, cardW, perRow, maxShelf: Math.max(1, Math.ceil(data.milestones.length / perRow)) }
  }
  /** The most shelf rows (up to `max`) for which `size(r)` fits; 0 when not even one does. */
  const most = (max: number, size: (r: number) => Size): number => {
    let best = 0
    for (let r = 1; r <= max && fits(size(r)); r += 1) best = r

    return best
  }
  /**
   * The switcher in `cells` across (its row does not wrap): the tabs, and on
   * Trophies the shelf's pager. Too wide, the Trophies tab drops its count
   * and then the pager takes a line of its own; undefined when even the bare
   * tabs are too wide.
   */
  const switchFit = (tabs: GoalsView[], cells: number, perRow: number): { isShortTabs: boolean; isPagerBelow: boolean } | undefined => {
    const chipW = (text: string): number => cellsOf(text) + K.chipPad
    const tabsW = (isShort: boolean): number => tabs.reduce((n, v, i) => n + (i > 0 ? 1 : 0) + chipW(goalsTabLabel(v, data, isShort)), 0)
    const pages = Math.ceil(data.milestones.length / Math.max(1, perRow))
    const pagerW = pages > 1 ? 2 * chipW('◀') + Math.ceil(pageDotsWidth(pages) / PX_PER_COL) + 2 : 0
    if (tabsW(true) > cells || pagerW > cells) return undefined
    const beside = (isShort: boolean): boolean => tabsW(isShort) + (pagerW > 0 ? 1 + pagerW : 0) <= cells
    if (beside(false)) return { isShortTabs: false, isPagerBelow: false }
    if (beside(true)) return { isShortTabs: true, isPagerBelow: false }

    return { isShortTabs: tabsW(false) > cells, isPagerBelow: true }
  }
  /** The Trophies view under a switcher: the pager's own line when it has one. */
  const trophiesView = (r: number, isPagerBelow: boolean): Size => stack(switcher, isPagerBelow ? px(K.chip) : undefined, shelfSize(r, false))
  const flat = { isShortTabs: false, isPagerBelow: false, isTip }

  // Two columns: the crew left, the goals right. Everything showing, then switching, then the small emblem.
  const LW = Math.ceil(HERO_LEFT / PX_PER_COL)
  const RC = columns - LW - SIZES[mode].gap
  const RW = RC * PX_PER_COL
  if (RW >= 2 * CARD_MIN + PX_PER_COL) {
    const g = geometry(RW)
    const roleW = Math.floor((HERO_LEFT - PX_PER_COL) / 2)
    const sw = switchFit(['unlocks', 'trophies'], RC, g.perRow)
    const tries: [boolean, HeroKind][] = [
      [false, 'tall'],
      [false, 'bare'],
      [true, 'tall'],
      [true, 'bare'],
      [false, 'compact'],
      [true, 'compact'],
    ]
    for (const [isTabbed, hero] of tries) {
      if (isTabbed && !sw) continue
      for (const roles of roleCounts) {
        const left = stack(px(heroH(hero, HERO_LEFT)), rolesSize(roles, 2), isTip ? px(GOALS_TIP_LINES * K.text) : undefined)
        const right = (r: number): Size =>
          // Everything showing: the shelf's header line sits right under the cards (no gap: it spaces them itself).
          isTabbed && sw ? tallest(stack(switcher, unlocksSize(false, false)), trophiesView(r, sw.isPagerBelow)) : addSizes(unlocksSize(true, false), shelfSize(r, true))
        const shelfRows = most(g.maxShelf, r => tallest(left, right(r)))
        if (shelfRows > 0) {
          const tabs: GoalsView[] = isTabbed ? ['unlocks', 'trophies'] : []

          return { ...flat, ...(isTabbed ? sw : {}), isTwo: true, leftCols: LW, tabs, hero, heroW: HERO_LEFT, roles, rolePerRow: 2, roleW, cards: g.cards, cardW: g.cardW, perRow: g.perRow, shelfRows }
        }
      }
    }
  }

  // One column.
  const g = geometry(W)
  const isWide = W >= CREW_HERO_WIDE
  const heroW = isWide ? Math.min(W, 560) : Math.max(200, Math.min(W, 300))
  const rolePerRow = Math.max(1, Math.min(ROLES_SHOWN, Math.floor((W + PX_PER_COL) / (ROLE_W + PX_PER_COL))))
  const roleW = Math.max(ROLE_W, Math.min(180, Math.floor((W - (rolePerRow - 1) * PX_PER_COL) / rolePerRow)))
  const base = { ...flat, isTwo: false, leftCols: 0, heroW, rolePerRow, roleW, cards: g.cards, cardW: g.cardW, perRow: g.perRow }
  const kinds: HeroKind[] = isWide ? ['wide'] : ['tall', 'bare']
  for (const hero of kinds) {
    for (const roles of roleCounts) {
      const shelfRows = most(g.maxShelf, r => stack(px(heroH(hero, heroW)), rolesSize(roles, rolePerRow), unlocksSize(true), shelfSize(r, true)))
      if (shelfRows > 0) return { ...base, tabs: [], hero, roles, shelfRows }
    }
  }
  const sw = switchFit([...GOALS_VIEWS], columns, g.perRow)
  if (!sw || !fits(stack(switcher, unlocksSize(false)))) return undefined
  const shelfRows = most(g.maxShelf, r => trophiesView(r, sw.isPagerBelow))
  if (shelfRows === 0) return undefined
  for (const hero of [...kinds, 'compact'] as HeroKind[]) {
    for (const roles of roleCounts) {
      if (fits(stack(switcher, px(heroH(hero, heroW)), rolesSize(roles, rolePerRow)))) return { ...base, ...sw, tabs: [...GOALS_VIEWS], hero, roles, shelfRows }
    }
  }

  return undefined
}

/** The terminal's Goals layout: the most that fits `rows` lines at `columns` cells; undefined when not even the least does. */
export function planGoalsText(columns: number, rows: number, data: GoalsData): GoalsTextPlan | undefined {
  const plain = planGoalsTextWith(columns, rows, data, false)
  if (!plain || !goalsTip(data)) return plain
  // The how-to-earn line, where it fits without giving up anything else.
  const tipped = planGoalsTextWith(columns, rows, data, true)
  const shape = (p: GoalsTextPlan): string => JSON.stringify({ ...p, isTip: false })

  return tipped && shape(tipped) === shape(plain) ? tipped : plain
}

function planGoalsTextWith(columns: number, rows: number, data: GoalsData, isTip: boolean): GoalsTextPlan | undefined {
  // The trophies, earned first, in lines of `columns` cells.
  const order = earnedFirst(data)
  const lines: number[][] = []
  let used = 0
  order.forEach((m, i) => {
    const w = cellsOf(trophyText(m))
    const line = lines[lines.length - 1]
    if (line && used + 3 + w <= columns) {
      line.push(i)
      used += 3 + w
    } else {
      lines.push([i])
      used = w
    }
  })
  const most = Math.max(1, Math.min(3, data.closest.length))
  for (const gap of [1, 0]) {
    for (const heroLines of [3, 2]) {
      for (let unlockLines = most; unlockLines >= 1; unlockLines -= 1) {
        for (const isRoles of data.roles.length > 0 ? [true, false] : [false]) {
          const sections = 3 + (isRoles ? 1 : 0) + (data.modded ? 1 : 0)
          const fixed = heroLines + 1 + unlockLines + (isTip ? 1 : 0) + 1 + (isRoles ? 1 : 0) + (data.modded ? 1 : 0) + gap * (sections - 1)
          const shelfLines = Math.min(lines.length, rows - fixed)
          if (shelfLines >= 1) return { gap, heroLines, unlockLines, isRoles, shelfLines, lines, isTip }
        }
      }
    }
  }

  return undefined
}

/** A milestone on the terminal's shelf: '🏆 Centurion' when earned, '🔒 Night owl · 3 / 10' when not. */
const trophyText = (m: GoalMilestone): string => (m.isDone ? `🏆 ${m.label}` : `🔒 ${m.label} · ${milestoneDetail(m)}`)

/**
 * The Goals screen's body (under the room's header, title and ← Back): the
 * crew hero, the next unlocks, the trophy shelf and the XP by role, laid out
 * by planGoals (planGoalsText in the terminal) to fit kit.rows. Undefined
 * when the pane is too short for even the smallest layout (the room then
 * shows its "taller" hint). The shelf's page and the switcher's view are kept
 * with kit.page / kit.turn ('goals-trophies', 'goals-view').
 */
export function goalsScreen(kit: ScreenKit, data: GoalsData): RenderNode | undefined {
  const { Box, Text, Button } = kit.el
  const { Svg, mode } = kit
  const crew = data.crew
  const rank = goalsRank(data)
  const order = earnedFirst(data)
  const total = data.milestones.length
  const modded = data.modded ? `🛠 Modded since ${data.modded.since}: ${data.modded.what} changed outside Agent Crew. Everything still works.` : ''
  const moddedLine = modded ? (
    <Text key="goals-modded" size="caption" weight="semibold" color="#f5a524" maxLines={1} wrap="truncate-end">
      {modded}
    </Text>
  ) : null

  /** A flat button: the room's ghost chip on the desktop, a labelled button elsewhere. */
  const chip = (key: string, label: string, onPress: () => unknown, o: { active?: boolean; dim?: boolean } = {}) => {
    if (mode !== 'cards') {
      return <Button key={key} label={label} variant={o.active ? 'primary' : undefined} plain={o.active ? undefined : true} dimColor={o.dim} onPress={onPress} />
    }

    return (
      <Button key={key} label={label} plain onPress={onPress}>
        <Box flexDirection="row" alignItems="center" paddingX={1} {...(o.active ? { backgroundColor: THEME.panelHi } : {})}>
          <Text size="caption" weight={o.active ? 'bold' : 'semibold'} color={o.active ? THEME.glow : o.dim ? THEME.line : THEME.textDim}>
            {label}
          </Text>
        </Box>
      </Button>
    )
  }

  // ---- the terminal: the same screen in lines ----
  if (!Svg) {
    const plan = planGoalsText(kit.columns, kit.rows, data)
    if (!plan) return undefined
    const pages = Math.max(1, Math.ceil(plan.lines.length / plan.shelfLines))
    const page = Math.min(pages - 1, Math.max(0, kit.page('goals-trophies')))
    const left = crew.needed > crew.into ? ` · ${groupDigits(crew.needed - crew.into)} to level ${crew.level + 1}` : ''
    const collected = `Collected ${crew.collected} / ${crew.totalItems}`
    const stats = `🏆 Milestones ${data.earned} / ${total} · 🎒 ${collected}${crew.streak > 0 ? ` · 🔥 ${crew.streak}-day streak` : ''}`
    const roleLine = data.roles
      .slice(0, 6)
      .map(r => `${r.label} Lv ${r.level}`)
      .join(' · ')

    return (
      <Box key="goals" flexDirection="column" gap={plan.gap}>
        <Box key="goals-hero" flexDirection="column">
          <Text weight="bold" maxLines={1} wrap="truncate-end">
            ⭐ Crew level {crew.level} · {rank}
          </Text>
          <Text maxLines={1} wrap="truncate-end">
            {`${textBar(crew.progress, 12)} ${groupDigits(crew.into)} / ${groupDigits(crew.needed)} XP${plan.heroLines === 3 ? left : ` · ${collected}`}`}
          </Text>
          {plan.heroLines === 3 ? (
            <Text dimColor maxLines={1} wrap="truncate-end">
              {stats}
            </Text>
          ) : null}
        </Box>
        <Box key="goals-unlocks" flexDirection="column">
          <Text weight="bold" dimColor maxLines={1}>
            NEXT UNLOCKS
          </Text>
          {data.closest.length === 0 ? (
            <Text dimColor maxLines={1} wrap="truncate-end">
              Every item is unlocked. Legend!
            </Text>
          ) : (
            data.closest.slice(0, plan.unlockLines).map((u, i) => (
              <Text key={`goals-unlock-${u.role}-${u.itemId}`} maxLines={1} wrap="truncate-end">
                {`${i === 0 ? '▸' : ' '} ${u.emoji} `}
                <Text weight="bold">{u.label}</Text>
                <Text color={TIER_COLORS[u.tier].main}>{` · ${TIER_LABELS[u.tier]} `}</Text>
                {`${textBar(u.progress, 6)} ${Math.round(u.progress * 100)}% · ${unlockRequirement(u)}`}
              </Text>
            ))
          )}
          {plan.isTip ? (
            <Text key="goals-tip" dimColor maxLines={1} wrap="truncate-end">
              {goalsTip(data)}
            </Text>
          ) : null}
        </Box>
        <Box key="goals-trophies" flexDirection="column">
          <Box key="goals-shelf-header" flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="bold" dimColor maxLines={1}>
              MILESTONES {data.earned} / {total}
            </Text>
            {pages > 1 ? (
              <Box key="goals-pager" flexDirection="row" columnGap={1}>
                {chip('trophies-prev', '◀', () => (page > 0 ? kit.turn('goals-trophies', page - 1) : undefined), { dim: page <= 0 })}
                <Text tabular dimColor>
                  {page + 1} / {pages}
                </Text>
                {chip('trophies-next', '▶', () => (page < pages - 1 ? kit.turn('goals-trophies', page + 1) : undefined), { dim: page >= pages - 1 })}
              </Box>
            ) : null}
          </Box>
          {plan.lines.slice(page * plan.shelfLines, page * plan.shelfLines + plan.shelfLines).map((line, n) => (
            <Text key={`goals-shelf-${n}`} maxLines={1} wrap="truncate-end">
              {line.map((i, k) => {
                const m = order[i]!

                return (
                  <Text key={m.id} color={m.isDone ? GOLD.main : undefined} weight={m.isDone ? 'bold' : undefined} dimColor={!m.isDone}>
                    {`${k > 0 ? '   ' : ''}${trophyText(m)}`}
                  </Text>
                )
              })}
            </Text>
          ))}
        </Box>
        {plan.isRoles ? (
          <Text key="goals-roles" dimColor maxLines={1} wrap="truncate-end">
            XP BY ROLE · {roleLine}
          </Text>
        ) : null}
        {moddedLine}
      </Box>
    )
  }

  // ---- Svg surfaces: the art ----
  const plan = planGoals(mode, kit.columns, kit.rows, data)
  if (!plan) return undefined
  const dim = THEME.textDim
  const perPage = Math.max(1, plan.perRow * plan.shelfRows)
  const pages = Math.max(1, Math.ceil(order.length / perPage))
  const page = Math.min(pages - 1, Math.max(0, kit.page('goals-trophies')))
  // The switcher's view: stored as its index in GOALS_VIEWS + 1 (0: none yet, the next unlocks: what the screen is for).
  const stored = GOALS_VIEWS[kit.page('goals-view') - 1]
  const view: GoalsView | undefined =
    plan.tabs.length === 0 ? undefined : stored && plan.tabs.includes(stored) ? stored : plan.tabs.includes('unlocks') ? 'unlocks' : plan.tabs[0]
  const shows = (v: GoalsView): boolean => !view || view === v || (v === 'crew' && plan.isTwo)

  const title = (key: string, text: string, right?: string) => (
    <Text key={key} size="caption" weight="bold" color={dim} maxLines={1} wrap="truncate-end">
      {text}
      {right ? <Text color={GOLD.glow}>{`  ${right}`}</Text> : null}
    </Text>
  )
  const dots = pageDotsSvg({ pages, page })
  const pager =
    pages > 1 ? (
      <Box key="goals-pager" flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
        {chip('trophies-prev', '◀', () => (page > 0 ? kit.turn('goals-trophies', page - 1) : undefined), { dim: page <= 0 })}
        <Svg source={dots} width={svgWidth(dots)} height={PAGE_DOTS_HEIGHT} alt={`Page ${page + 1} of ${pages}`} />
        {chip('trophies-next', '▶', () => (page < pages - 1 ? kit.turn('goals-trophies', page + 1) : undefined), { dim: page >= pages - 1 })}
      </Box>
    ) : null

  // The hero.
  const hero =
    plan.hero === 'compact' ? (
      <Box key="goals-hero" flexDirection="row" alignItems="center" columnGap={2}>
        <Svg source={crewEmblemSvg({ level: crew.level, progress: crew.progress, size: EMBLEM })} width={EMBLEM} height={EMBLEM} alt={heroAlt(data)} />
        <Box flexDirection="column" flexShrink={1}>
          <Text weight="bold" color={THEME.text} maxLines={1} wrap="truncate-end">
            Crew level {crew.level} · {rank}
          </Text>
          <Text size="caption" weight="semibold" color={GOLD.glow} maxLines={1} wrap="truncate-end">
            {`${groupDigits(crew.into)} / ${groupDigits(crew.needed)} XP`}
          </Text>
          <Text size="caption" color={dim} maxLines={1} wrap="truncate-end">
            {`Milestones ${data.earned} / ${total} · Collected ${crew.collected} / ${crew.totalItems}`}
          </Text>
        </Box>
      </Box>
    ) : (
      (() => {
        const o = { level: crew.level, progress: crew.progress, into: crew.into, needed: crew.needed, rank, width: plan.heroW, stats: plan.hero === 'bare' ? [] : crewStats(data) }

        return <Svg key="goals-hero" source={crewHeroSvg(o)} width={plan.heroW} height={crewHeroHeight(o)} alt={heroAlt(data)} />
      })()
    )

  // XP by role: the most played, as level chips, the rows balanced (2 + 2, not 3 + 1).
  const shownRoles = data.roles.slice(0, plan.roles)
  const roleRows: GoalRole[][] = []
  const perRoleRow = Math.max(1, Math.ceil(shownRoles.length / Math.max(1, Math.ceil(shownRoles.length / plan.rolePerRow))))
  for (let i = 0; i < shownRoles.length; i += perRoleRow) roleRows.push(shownRoles.slice(i, i + perRoleRow))
  const roles =
    shownRoles.length > 0 ? (
      <Box key="goals-roles" flexDirection="column">
        {title('goals-roles-title', 'XP BY ROLE')}
        <Box flexDirection="column" gap={1}>
          {roleRows.map((row, n) => (
            <Box key={`goals-roles-${n}`} flexDirection="row" columnGap={1}>
              {row.map(r => (
                <Svg
                  key={`goals-role-${r.role}`}
                  source={roleLevelSvg({ level: r.level, label: r.label, progress: r.progress, color: r.color, width: plan.roleW })}
                  width={plan.roleW}
                  height={ROLE_CHIP_HEIGHT}
                  alt={`${r.label}: level ${r.level}, ${r.rank}${r.isHere ? ' (the role being dressed)' : ''}`}
                />
              ))}
            </Box>
          ))}
        </Box>
      </Box>
    ) : null

  // The next unlocks: showcase cards, the closest first.
  const cardRow =
    data.closest.length === 0 ? (
      <Text key="goals-cards" size="caption" color={dim} maxLines={1} wrap="truncate-end">
        {data.isAllUnlocked ? 'Every item is unlocked. Legend!' : 'Nothing to unlock right now.'}
      </Text>
    ) : (
      <Box key="goals-cards" flexDirection="row" columnGap={1}>
        {data.closest.slice(0, plan.cards).map((u, i) => {
          const requirement = unlockRequirement(u)

          return (
            <Svg
              key={`goals-card-${u.role}-${u.itemId}`}
              source={unlockCardSvg({ itemThumb: itemSvg(u.itemId, 2), tier: u.tier, name: u.label, requirement, progress: u.progress, width: plan.cardW, highlight: i === 0 })}
              width={plan.cardW}
              height={UNLOCK_CARD_HEIGHT}
              alt={`${i === 0 ? 'Next up' : 'Next unlock'}: ${u.label}, ${TIER_LABELS[u.tier]}, ${Math.round(u.progress * 100)}%: ${requirement}`}
            />
          )
        })}
      </Box>
    )
  // How XP is earned: under the crew in two columns (a few lines), under the cards in one (a line).
  const tip = plan.isTip ? (
    <Text key="goals-tip" size="caption" color={dim} maxLines={plan.isTwo ? GOALS_TIP_LINES : 1} wrap="truncate-end">
      {goalsTip(data)}
    </Text>
  ) : null
  const unlocksTip = plan.isTwo ? null : tip
  const unlocks =
    view && !unlocksTip ? (
      cardRow
    ) : (
      <Box key="goals-unlocks" flexDirection="column">
        {view ? null : title('goals-unlocks-title', 'NEXT UNLOCKS')}
        {cardRow}
        {unlocksTip}
      </Box>
    )

  // The trophy shelf: earned medals first, a page at a time.
  const onPage = order.slice(page * perPage, page * perPage + perPage)
  const shelfRows: GoalMilestone[][] = []
  for (let i = 0; i < onPage.length; i += plan.perRow) shelfRows.push(onPage.slice(i, i + plan.perRow))
  const shelf = (
    <Box key="goals-shelf" flexDirection="column" backgroundColor={THEME.panel} paddingX={1}>
      {shelfRows.map((row, n) => (
        <Box key={`goals-shelf-${n}`} flexDirection="row" justifyContent="center" columnGap={1}>
          {row.map(m => {
            const detail = milestoneDetail(m)

            return (
              <Svg
                key={`goals-trophy-${m.id}`}
                source={trophySvg({ earned: m.isDone, progress: m.progress, itemThumb: m.items[0] ? itemSvg(m.items[0].id, 2) : undefined, label: m.label, detail: m.isDone ? undefined : detail, width: TROPHY_W })}
                width={TROPHY_W}
                height={trophyHeight(TROPHY_W)}
                alt={`${m.label}: ${m.isDone ? 'earned' : detail}. ${m.hint}`}
              />
            )
          })}
        </Box>
      ))}
    </Box>
  )
  const trophies = view ? shelf : (
    <Box key="goals-trophies" flexDirection="column">
      <Box key="goals-shelf-header" flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
        {title('goals-shelf-title', 'MILESTONES', `${data.earned} / ${total}`)}
        {pager}
      </Box>
      {shelf}
    </Box>
  )

  const switcher = view ? (
    <Box key="goals-switch" flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
      <Box flexDirection="row" alignItems="center" columnGap={1}>
        {plan.tabs.map(v => chip(`goals-view-${v}`, goalsTabLabel(v, data, plan.isShortTabs), () => kit.turn('goals-view', GOALS_VIEWS.indexOf(v) + 1), { active: v === view }))}
      </Box>
      {view === 'trophies' && !plan.isPagerBelow ? pager : null}
    </Box>
  ) : null
  // A narrow column: the shelf's pager on a line of its own, under the switcher.
  const pagerLine = view === 'trophies' && plan.isPagerBelow ? pager : null

  const crewPart = [shows('crew') ? hero : null, shows('crew') ? roles : null, plan.isTwo ? tip : null]
  const goalsPart = [switcher, shows('unlocks') ? unlocks : null, shows('trophies') ? trophies : null, pagerLine]
  const main = plan.isTwo ? (
    <Box key="goals-columns" flexDirection="row" gap={SIZES[mode].gap} alignItems="flex-start">
      <Box key="goals-left" flexDirection="column" gap={1} width={plan.leftCols} flexShrink={0}>
        {crewPart}
      </Box>
      <Box key="goals-right" flexDirection="column" gap={view ? 1 : 0} flexGrow={1} flexShrink={1}>
        {[goalsPart[0], goalsPart[3], goalsPart[1], goalsPart[2]]}
      </Box>
    </Box>
  ) : (
    <Box key="goals-column" flexDirection="column" gap={1}>
      {view ? [switcher, pagerLine, ...crewPart, goalsPart[1], goalsPart[2]] : [...crewPart, goalsPart[1], goalsPart[2]]}
    </Box>
  )

  return (
    <Box key="goals" flexDirection="column" gap={1}>
      {main}
      {moddedLine}
    </Box>
  )
}

// ---------------------------------------------------------------- drawing

const WARN = '#F4B23E'

/** The dressing room pane: the locker, or the screen its header opened, drawn to fit the pane (it never scrolls). */
export async function drawDressingRoom($: $, e: RenderInput<'Pane'>) {
  const table = $.ui.resolve(e)
  const { Box, Text, Button, Select, Input } = table
  // The terminal draws no Svg: it gets emoji and text instead.
  const Svg = svgOf(table, e.surface)
  // Card Buttons (a Box or an Svg inside) draw as cards on the desktop alone:
  // VS Code and the mobile apps draw their label alone (ButtonProps), so there
  // the items are a list of labelled buttons.
  const mode: Mode = !Svg ? 'text' : e.surface === 'desktop' ? 'cards' : 'list'
  const K = SIZES[mode]
  const isText = mode === 'text'
  const cards = mode === 'cards'

  const allStyles = await read($, styles)
  // Not the crew itself: it changes with every step an agent takes (see noteCrew).
  const digest = await read($, crewDigest)
  const pending = await read($, drafts)
  const role = await read($, editRole)
  const rawTab = await read($, editTab)
  const tab: Slot = isSlot(rawTab) ? rawTab : 'hat'
  const rawScreen = await read($, roomScreen)
  const screen: Screen = isScreen(rawScreen) ? rawScreen : 'room'
  const rawMood = await read($, previewMood)
  const mood: Mood = MOODS.some(m => m.value === rawMood) ? (rawMood as Mood) : 'working'
  const locked = await read($, locks)
  const filter = await read($, themeFilter)
  const savedPresets = await read($, presets)
  const note = await read($, codeNote)
  const picking = await read($, mixinMode)
  const trying = await read($, tryOn)
  const picked = await read($, selectedItem)
  const seenMap = await read($, seen)
  const shownNew = await read($, newHere)
  const mark = await read($, modded)
  const asking = await read($, confirmClose)
  const pageMap = await read($, pages)
  const now = await $.clock.now()
  const ctx: XpContext = {
    progress: await read($, progress),
    unlocked: await read($, unlocked),
    history: await read($, history),
    crew: crewFromDigest(digest),
    label: r => roleName(r, allStyles),
  }

  // The room shows the draft (unsaved changes) over the saved style; the crew pane keeps the saved one.
  const savedStyle = styleOf(Object.hasOwn(allStyles, role) ? role : roleOf(role, allStyles), allStyles)
  const style = shownStyle(savedStyle, pending[role])
  const isDirty = Object.keys(pending).length > 0
  const xpRole = xpRoleOf(role, allStyles)
  const look = lookOf(style)
  const accent = style.color
  const mixins = style.mixins ?? []
  const roleLabel = style.label
  const lvl = levelInfo(roleXp(ctx.progress, xpRole))
  const rank = rankFor(lvl.level)
  const lockRoles = lockRolesOf(role, allStyles)
  const isAvailable = (id: string): boolean => openTo(id, lockRoles, ctx)

  // A locked item being tried on shows on the critter only, never saved.
  const tryItem = trying ? ITEM_BY_ID.get(trying) : undefined
  const shownLook: Look = tryItem ? { ...look, [tryItem.slot]: tryItem.id } : look
  const name = pickName(style, 0)
  const wearing = SLOT_TABS.map(slot => ITEM_BY_ID.get(shownLook[slot]))
    .filter((item): item is Item => !!item)
    .map(item => item.label)
    .join(', ')

  // Minimized to a desktop widget: clicks may not reach it, so a glance only.
  if (e.props.placement === 'widget') {
    return (
      <Box flexDirection="row" gap={1} alignItems="center">
        {Svg ? <Svg source={lookSvg(shownLook, mood, 2, { accent, bare: true })} width={52} height={40} alt={`${roleLabel} critter`} /> : <Text>{lookEmoji(shownLook)}</Text>}
        <Box flexDirection="column">
          <Text weight="semibold">
            {roleLabel} · Lv {lvl.level}
          </Text>
          <Text size="caption" dimColor>
            Dressing room · expand to edit
          </Text>
        </Box>
      </Box>
    )
  }

  // ---- the pane's size ----
  const bodyCols = Number.isFinite(e.props.bodyColumns) && e.props.bodyColumns > 0 ? Math.floor(e.props.bodyColumns) : 80
  const rawRows = e.props.scroll?.bodyRows
  const bodyRows = typeof rawRows === 'number' && Number.isFinite(rawRows) && rawRows > 0 ? Math.floor(rawRows) : DEFAULT_ROWS
  const inner = bodyCols - 2 * K.padX
  /** A height in this mode's units (px, or the terminal's rows) and cells of spacing. */
  const u = (units: number, cells = 0): Size => (isText ? { px: 0, cells: units + cells } : { px: units, cells })
  const dim = Svg ? THEME.textDim : undefined
  const textColor = Svg ? THEME.text : undefined

  // ---- small pieces ----

  /** A chip's width in cells. */
  const chipW = (text: string, icon = false): number => cellsOf(text) + K.chipPad + (cards && icon ? 3 : 0)
  type ChipOpts = { active?: boolean; primary?: boolean; dim?: boolean; ghost?: boolean; text?: string; icon?: string }
  /**
   * A button. Desktop: a flat chip (no border; the one accent on the primary
   * one). VS Code and the phones: a button with its text. The terminal: a
   * plain button, the primary one marked.
   */
  const chip = (key: string, label: string, onPress: (press: UiPressArgument) => unknown, o: ChipOpts = {}) => {
    const shown = o.text ?? label
    if (!cards) {
      return (
        <Button
          key={key}
          label={shown}
          variant={o.primary || (isText && o.active) ? 'primary' : undefined}
          plain={o.primary || (isText && o.active) ? undefined : true}
          dimColor={o.dim}
          onPress={onPress}
        />
      )
    }
    const bg = o.primary ? THEME.accent : o.active ? THEME.panelHi : o.ghost ? undefined : THEME.panel
    const fg = o.primary ? THEME.bg : o.active ? THEME.glow : o.dim ? THEME.line : o.ghost ? THEME.textDim : THEME.text

    return (
      <Button key={key} label={label} plain onPress={onPress}>
        <Box flexDirection="row" alignItems="center" paddingX={1} {...(bg ? { backgroundColor: bg } : {})}>
          {o.icon && Svg ? <Svg source={o.icon} width={14} height={14} alt={`${shown} icon`} /> : null}
          <Text size="caption" weight={o.primary || o.active ? 'bold' : 'semibold'} color={fg}>
            {o.icon ? ` ${shown}` : shown}
          </Text>
        </Box>
      </Button>
    )
  }

  /** A small capitals title. */
  const title = (key: string, text: string, right?: string) => (
    <Text key={key} size="caption" weight="bold" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
      {text.toUpperCase()}
      {right ? <Text weight="semibold">{`  ${right}`}</Text> : null}
    </Text>
  )

  /** ◀ 1 / 3 ▶, keyed `<id>-prev` and `<id>-next`; its width in cells. */
  const pagerW = (count: number): number => 2 * chipW('◀') + cellsOf(`${count} / ${count}`) + 2
  const pager = (id: string, page: number, count: number, turn: (to: number) => unknown) => (
    <Box key={`${id}-pager`} flexDirection="row" alignItems="center" columnGap={1}>
      {chip(`${id}-prev`, '◀', () => (page > 0 ? turn(page - 1) : undefined), { dim: page <= 0, ghost: true })}
      <Text size="caption" tabular color={dim} dimColor={!Svg}>
        {page + 1} / {count}
      </Text>
      {chip(`${id}-next`, '▶', () => (page < count - 1 ? turn(page + 1) : undefined), { dim: page >= count - 1, ghost: true })}
    </Box>
  )

  // ---- the header: the role picker and the way to each screen, or a screen's title and Back ----
  const seenTypes = digest.types.filter(t => !Object.hasOwn(allStyles, t))
  // A role with unsaved changes is marked '●'.
  const unsavedMark = (key: string): string => (Object.hasOwn(pending, key) ? '● ' : '')
  const roleOptions = [
    ...Object.keys(allStyles).map(key => ({
      value: key,
      label: `${unsavedMark(key)}${shownStyle(allStyles[key]!, pending[key]).label} · Lv ${levelInfo(roleXp(ctx.progress, key)).level}`,
    })),
    ...seenTypes.map(type => ({
      value: type,
      label: `${unsavedMark(type)}${type} · Lv ${levelInfo(roleXp(ctx.progress, xpRoleOf(type, allStyles))).level} (now uses ${styleOf(roleOf(type, allStyles), allStyles).label})`,
    })),
  ]
  if (!roleOptions.some(o => o.value === role)) roleOptions.push({ value: role, label: `${unsavedMark(role)}${role}` })
  const roleText = roleOptions.find(o => o.value === role)?.label ?? role

  const NAV: { screen: Exclude<Screen, 'room'>; text: string }[] = [
    { screen: 'goals', text: 'Goals' },
    { screen: 'presets', text: 'Presets' },
    { screen: 'role', text: 'Role' },
  ]
  const navChips = [
    ...NAV.map(n => chip(`screen-${n.screen}`, n.text, () => showScreen($, n.screen), { ghost: true, icon: tabIconSvg(n.screen, false, 14) })),
    chip('done', 'Done', () => closeRoom($), { ghost: true, text: '✓ Done' }),
  ]
  const navWidths = [...NAV.map(n => chipW(n.text, true)), chipW('✓ Done')]
  const confirmText = 'Save changes before closing?'
  const confirmChips = [
    chip('confirm-save', 'Save and close', () => saveAndClose($), { primary: true }),
    chip('confirm-discard', 'Discard and close', () => discardAndClose($)),
    chip('confirm-keep', 'Keep editing', () => update($, confirmClose, () => false), { active: true }),
  ]
  const isAsking = asking && isDirty && screen === 'room'
  const confirmWidths = [cellsOf(confirmText), chipW('Save and close'), chipW('Discard and close'), chipW('Keep editing')]

  // The Select, then the nav (or the confirm strip) in a Box of its own that wraps.
  const roomHeaderLines = besideLines(cellsOf(roleText) + 6, isAsking ? confirmWidths : navWidths, inner)
  const roomHeader = (
    <Box key="header" flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" columnGap={1}>
      <Select key="role" options={roleOptions} value={role} onSelect={value => switchRole($, value)} />
      {isAsking ? (
        <Box key="confirm-close" flexDirection="row" alignItems="center" flexWrap="wrap" columnGap={1}>
          <Text size="caption" weight="bold" color={Svg ? WARN : undefined}>
            {confirmText}
          </Text>
          {confirmChips}
        </Box>
      ) : (
        <Box key="nav" flexDirection="row" alignItems="center" flexWrap="wrap" columnGap={1}>
          {navChips}
        </Box>
      )}
    </Box>
  )
  const headerSize = (lines: number): Size => u(K.select + (lines - 1) * K.chip)

  const SCREEN_TITLES: Record<Exclude<Screen, 'room'>, string> = { goals: 'Goals', presets: 'Presets & share codes', role: `Role · ${roleLabel}` }
  const screenHeader = (s: Exclude<Screen, 'room'>) => (
    <Box key="header" flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
      <Box flexDirection="row" alignItems="center" columnGap={1} flexShrink={1}>
        {Svg ? <Svg source={tabIconSvg(s, true, 16)} width={16} height={16} alt={`${SCREEN_TITLES[s]} icon`} /> : null}
        <Text weight="bold" color={textColor} maxLines={1} wrap="truncate-end">
          {SCREEN_TITLES[s]}
        </Text>
      </Box>
      <Box flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
        {isDirty ? (
          <Text key="screen-unsaved" size="caption" weight="bold" color={Svg ? WARN : undefined} dimColor={!Svg}>
            ● Unsaved
          </Text>
        ) : null}
        {chip('back', 'Back', () => showScreen($, 'room'), { text: '← Back' })}
      </Box>
    </Box>
  )

  /**
   * An Input's height. The terminal wraps one at its column's width (InputProps),
   * so there it is counted as a line for the label and the label and text
   * again, wrapped, with a few cells for the field's marks: over, never under.
   */
  const inputSize = (label: string, text: string, width: number): Size =>
    isText ? u(1 + Math.ceil((cellsOf(label) + cellsOf(text) + 4) / Math.max(8, width))) : u(K.input)
  /** The rows the body may take under a header of `header`. */
  const bodyBudget = (header: Size): number => bodyRows - (2 * K.padY + rowsOf(header) + 1 + K.spare)
  const frame = (header: RenderNode, body: RenderNode | (RenderNode | null)[]) => (
    <Box flexDirection="column" gap={1} {...(Svg ? { backgroundColor: THEME.bg, paddingX: K.padX, paddingY: K.padY } : {})}>
      {header}
      {body}
    </Box>
  )

  // ---- too small: a hint instead of a cramped room ----
  // The hint always keeps a way on: ← Back from a screen, the confirm strip's
  // three actions while it asks, else Goals (where it fits) and Done.
  const goalsMin = GOALS_MIN_INNER[mode]
  const hint = (why: 'wider' | 'taller', need = minColumns(mode)) => {
    const escapes: { node: RenderNode; w: number }[] = []
    const escape = (key: string, label: string, run: () => unknown, o: ChipOpts = {}) => escapes.push({ node: chip(key, label, run, o), w: chipW(o.text ?? label) })
    if (isAsking) {
      escape('confirm-save', 'Save and close', () => saveAndClose($), { primary: true })
      escape('confirm-discard', 'Discard and close', () => discardAndClose($))
      escape('confirm-keep', 'Keep editing', () => update($, confirmClose, () => false), { active: true })
    } else if (screen !== 'room') {
      escape('back', 'Back', () => showScreen($, 'room'), { text: '← Back' })
    } else {
      if (inner >= goalsMin) escape('screen-goals', 'Goals', () => showScreen($, 'goals'), { ghost: true })
      escape('done', 'Done', () => closeRoom($), { ghost: true, text: '✓ Done' })
    }
    const head = why === 'wider' ? 'Make the pane a bit wider' : 'Make the pane a bit taller'
    const more =
      why === 'taller'
        ? 'The dressing room needs a few more rows to fit without scrolling.'
        : e.surface === 'mobile'
          ? `On a phone, turn it sideways: this needs about ${need} columns to fit without scrolling.`
          : `This needs about ${need} columns to fit without scrolling.`
    // The critter (78 px) and the 2 cells of gap beside the words.
    const critterCols = Svg ? Math.ceil(78 / PX_PER_COL) + 2 : 0
    const gapCells = Svg ? 1 : 0
    const wordsSize = (width: number, isMore: boolean): Size => {
      const parts = [u(K.text), ...(isMore ? [u(linesOf(cellsOf(more), width) * K.text)] : []), ...(escapes.length > 0 ? [u(wrapLines(escapes.map(x => x.w), width) * K.chip)] : [])]

      return addSizes(...parts, { px: 0, cells: gapCells * (parts.length - 1) })
    }
    const isFull = Svg
      ? 2 * K.padY + Math.max(rowsOf({ px: 60, cells: 0 }), rowsOf(wordsSize(Math.max(8, inner - critterCols), true))) <= bodyRows
      : rowsOf(wordsSize(inner, true)) <= bodyRows
    const words = (
      <Box key="hint-words" flexDirection="column" gap={gapCells} flexShrink={1}>
        <Text weight="bold" color={textColor} maxLines={1} wrap="truncate-end">
          {isText ? `${lookEmoji(shownLook)} ${head}` : head}
        </Text>
        {isFull ? (
          <Text size="caption" color={dim} dimColor={!Svg}>
            {more}
          </Text>
        ) : null}
        {escapes.length > 0 ? (
          <Box key="hint-actions" flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">
            {escapes.map(x => x.node)}
          </Box>
        ) : null}
      </Box>
    )
    if (!isFull || !Svg) return words

    return (
      <Box key="hint" flexDirection="row" alignItems="center" gap={2} backgroundColor={THEME.bg} paddingX={K.padX} paddingY={K.padY}>
        <Svg source={lookSvg(shownLook, 'waiting', 3, { accent })} width={78} height={60} alt={`${roleLabel} critter`} />
        {words}
      </Box>
    )
  }
  // Goals lays out in one column at narrow widths; the locker and the other screens need two.
  if (screen === 'goals' ? inner < goalsMin : inner < minColumns(mode) - 2 * K.padX) return hint('wider', screen === 'goals' ? goalsMin + 2 * K.padX : minColumns(mode))

  const L = leftColumns(mode, inner)
  const R = inner - L - K.gap
  /** Two columns side by side: the left one `width` cells. */
  const columns = (key: string, width: number, left: (RenderNode | null)[], right: (RenderNode | null)[]) => (
    <Box key={key} flexDirection="row" gap={K.gap} alignItems="stretch">
      <Box key={`${key}-left`} flexDirection="column" gap={1} width={width} flexShrink={0}>
        {left}
      </Box>
      <Box key={`${key}-right`} flexDirection="column" gap={1} flexGrow={1} flexShrink={1} {...(isText ? { width: inner - width - K.gap } : {})}>
        {right}
      </Box>
    </Box>
  )

  // ================================================================ the Goals screen
  if (screen === 'goals') {
    const rows = bodyBudget(headerSize(1))
    const data = goalsData({ ctx, styles: allStyles, xpRole, now, modded: mark })
    const kit: ScreenKit = {
      e,
      el: table,
      Svg,
      mode,
      columns: inner,
      rows,
      page: key => (typeof pageMap[key] === 'number' ? pageMap[key] : 0),
      turn: (key, n) => setPage($, key, n),
    }

    const body = goalsScreen(kit, data)
    if (!body) return hint('taller')

    return frame(screenHeader('goals'), body)
  }

  // ================================================================ the Presets screen
  if (screen === 'presets') {
    const rows = bodyBudget(headerSize(1))
    const PL = Math.max(26, Math.floor(inner * 0.42))
    const PR = inner - PL - K.gap
    const code = encodeLook(look, { color: style.color, label: style.label })
    const names = Object.keys(savedPresets).sort((x, y) => x.localeCompare(y))
    const noteLines = note === '' ? 0 : Math.min(2, linesOf(cellsOf(note), PL))

    // The paste field is counted as holding a code as long as this one.
    const leftSize = addSizes(
      inputSize('Preset name', 'My explorer', PL),
      u(K.text),
      u(K.text),
      u(K.chip),
      inputSize('Paste a code', code, PL),
      noteLines > 0 ? u(noteLines * K.text) : u(0),
      { px: 0, cells: noteLines > 0 ? 5 : 4 },
    )
    const left = [
      <Input key="preset-name" label="Preset name" placeholder="My explorer" submitLabel="Save current look" onSubmit={value => savePreset($, role, value)} />,
      title('share-title', 'Share code'),
      <Text key="share-code" mono color={textColor} maxLines={1} wrap="truncate-end">
        {code}
      </Text>,
      <Box key="share-actions" flexDirection="row" columnGap={1}>
        {chip(
          'copy-code',
          'Copy share code',
          async press => {
            const result = await $.ui.copy({ text: code, surface: press.surface })
            const why = result.isCopied ? '' : ((result as { reason?: string }).reason ?? 'unknown')
            await update($, codeNote, () => (result.isCopied ? 'Copied!' : `Couldn't copy (${why}). Select the code instead.`))
          },
          { text: 'Copy' },
        )}
      </Box>,
      <Input key="paste-code" label="Paste a code" placeholder="CREW1-…" submitLabel="Apply to draft" onSubmit={value => pasteCode($, role, value)} />,
      note !== '' ? (
        <Text key="code-note" size="caption" color={textColor} maxLines={2} wrap="truncate-end">
          {note}
        </Text>
      ) : null,
    ]

    // The presets, a page of rows: a mini critter (40 px), its name, Apply and ✕.
    const rowSize = u(Math.max(isText ? 1 : 40, K.chip))
    const emptyNote = 'No presets yet. Name this look on the left and save it.'
    const fixedRight = addSizes(u(K.text), u(K.chip), { px: 0, cells: 2 })
    let perPage = 0
    while (perPage < Math.max(1, names.length) && rowsOf(addSizes(fixedRight, ...Array.from({ length: perPage + 1 }, () => rowSize))) <= rows) perPage += 1
    if (rowsOf(leftSize) > rows || perPage < 1) return hint('taller')
    const count = Math.max(1, Math.ceil(names.length / perPage))
    const page = Math.min(count - 1, Math.max(0, pageMap.presets ?? 0))
    const nameW = Math.max(6, PR - (isText ? 2 + chipW('Apply') + chipW('✕') + 2 : 0))
    const right = [
      title('presets-title', 'Your presets', names.length > 0 ? String(names.length) : undefined),
      names.length === 0 ? (
        <Text key="preset-none" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
          {emptyNote}
        </Text>
      ) : (
        <Box key="preset-list" flexDirection="column">
          {names.slice(page * perPage, page * perPage + perPage).map(presetKey => {
            const saved = savedPresets[presetKey]!

            return (
              <Box key={`preset-item-${presetKey}`} flexDirection="row" columnGap={1} alignItems="center">
                {Svg ? <Svg source={lookSvg(saved, 'working', 2, { accent, still: true })} width={52} height={40} alt={`Preset ${presetKey}`} /> : <Text>{lookEmoji(saved)}</Text>}
                <Box flexGrow={1} flexShrink={1}>
                  <Text weight="semibold" color={textColor} maxLines={1} wrap="truncate-end">
                    {isText ? clip(presetKey, nameW) : presetKey}
                  </Text>
                </Box>
                {chip(`preset-apply-${presetKey}`, 'Apply', async () => {
                  const removed = await applyLook($, role, saved)
                  if (removed > 0) $.ui.toast(leftOff(removed))
                })}
                {chip(`preset-del-${presetKey}`, `Delete ${presetKey}`, () => deletePreset($, presetKey), { text: '✕', ghost: true })}
              </Box>
            )
          })}
        </Box>
      ),
      pager('presets', page, count, to => setPage($, 'presets', to)),
    ]

    return frame(screenHeader('presets'), columns('presets', PL, left, right))
  }

  // ================================================================ the Role screen
  if (screen === 'role') {
    const rows = bodyBudget(headerSize(1))
    const RL = Math.max(26, Math.floor(inner * 0.42))
    const RR = inner - RL - K.gap
    const isBuiltin = BUILTIN_ROLES.includes(role)
    const colors = [...COLOR_OPTIONS, ...(COLOR_OPTIONS.some(c => c.value === style.color) ? [] : [{ value: style.color, label: `Custom ${style.color}` }])]

    // Left: the label, the names, the color (swatches; a Select where a button shows its label alone), a hex.
    // A swatch: 22 px on the desktop (4 cells with its padding); '██' in the terminal, in a plain button's marks.
    const swatchLines = mode === 'list' ? 0 : wrapLines(colors.map(() => (isText ? cellsOf('██') + K.chipPad : 4)), RL)
    const namesText = style.names.join(', ')
    const leftSize = addSizes(
      inputSize('Label', style.label, RL),
      inputSize('Names (comma-separated)', namesText, RL),
      u(K.text),
      mode === 'list' ? u(K.select) : u(swatchLines * K.chip),
      inputSize('Custom color (hex)', '#4A86E8', RL),
      { px: 0, cells: 4 },
    )
    const swatches =
      mode === 'list' ? (
        <Select key={`color-${role}`} label="Color" options={colors} value={style.color} onSelect={value => saveSetting($, role, { color: value })} />
      ) : (
        <Box key="swatches" flexDirection="row" flexWrap="wrap" columnGap={1}>
          {colors.map(c => {
            const isOn = c.value.toLowerCase() === style.color.toLowerCase()
            const press = () => saveSetting($, role, { color: c.value })

            return Svg ? (
              <Button key={`color-${c.value}`} label={`${isOn ? '✓ ' : ''}${c.label}`} plain onPress={press}>
                <Svg source={swatchSvg(c.value, isOn, 22)} width={22} height={22} alt={c.label} />
              </Button>
            ) : (
              <Button key={`color-${c.value}`} label={`${isOn ? '✓ ' : ''}${c.label}`} plain onPress={press}>
                <Text color={c.value}>{isOn ? '▣▣' : '██'}</Text>
              </Button>
            )
          })}
        </Box>
      )
    const left = [
      <Input
        key={`label-${role}`}
        label="Label"
        value={style.label}
        submitLabel="Save label"
        onSubmit={value => (value.trim() ? saveSetting($, role, { label: value.trim() }) : undefined)}
      />,
      <Input
        key={`names-${role}`}
        label="Names (comma-separated)"
        value={namesText}
        submitLabel="Save names"
        onSubmit={value =>
          saveSetting($, role, {
            names: value
              .split(',')
              .map(n => n.trim())
              .filter(Boolean),
          })
        }
      />,
      title('color-title', 'Color'),
      swatches,
      <Input
        key={`hex-${role}`}
        label="Custom color (hex)"
        placeholder="#4A86E8"
        submitLabel="Use color"
        onSubmit={value => {
          const hex = value.trim()
          if (HEX.test(hex)) return saveSetting($, role, { color: hex })
          $.ui.toast('Use a hex color like #4A86E8')
        }}
      />,
    ]

    // Right: the cost alert, variety, the mix-ins (a page of chip lines), reset.
    const chips = mixins.map(id => ITEM_BY_ID.get(id)).filter((item): item is Item => !!item)
    const chipText = (item: Item): string => `${item.emoji} ${item.label} ✕`
    const pickText = picking ? '✓ Finish picking' : '＋ Pick mix-ins'
    const varietyText = style.variety === false ? 'Variety: off' : 'Variety: on'
    const varietyNote = style.variety === false ? 'Every agent of this role looks the same.' : 'Each agent gets a slightly different shade, sometimes a mix-in.'
    const costNote =
      style.costLimitUsd === undefined ? 'No cost alert for this role.' : `A toast shows once when one ${style.label} agent passes ${formatCost(style.costLimitUsd)}.`
    const costText = style.costLimitUsd === undefined ? '0.50' : String(style.costLimitUsd)
    const fixedRight = addSizes(
      inputSize('Cost alert in USD (blank for none)', costText, RR),
      u(K.text),
      u(K.chip),
      u(K.text),
      isBuiltin ? u(K.chip) : u(0),
      { px: 0, cells: isBuiltin ? 5 : 4 },
    )
    // The mix-in chips, cut into pages of the lines that fit (the Pick chip on each, a pager when more than one).
    const pagesOfChips: Item[][] = []
    const chipLinesFit = (lines: number): boolean => rowsOf(addSizes(fixedRight, u(lines * K.chip), u(K.chip), { px: 0, cells: 1 })) <= rows
    let maxLines = 0
    while (maxLines < 12 && chipLinesFit(maxLines + 1)) maxLines += 1
    if (rowsOf(leftSize) > rows || maxLines < 1) return hint('taller')
    {
      let cur: Item[] = []
      for (const item of chips) {
        const next = [...cur, item]
        if (cur.length > 0 && wrapLines([...next.map(i => chipW(chipText(i))), chipW(pickText)], RR) > maxLines) {
          pagesOfChips.push(cur)
          cur = [item]
        } else {
          cur = next
        }
      }
      pagesOfChips.push(cur)
    }
    const mixCount = pagesOfChips.length
    const mixPage = Math.min(mixCount - 1, Math.max(0, pageMap.mixins ?? 0))
    const right = [
      <Input
        key={`cost-${role}`}
        label="Cost alert in USD (blank for none)"
        placeholder="0.50"
        value={style.costLimitUsd === undefined ? '' : String(style.costLimitUsd)}
        submitLabel="Save alert"
        onSubmit={value => {
          const text = value.trim().replace(/^\$/, '')
          if (text === '') return saveSetting($, role, { costLimitUsd: undefined })
          const usd = Number(text)
          if (Number.isFinite(usd) && usd > 0) return saveSetting($, role, { costLimitUsd: usd })
          $.ui.toast('Use a dollar amount like 0.50, or leave it blank for no alert')
        }}
      />,
      <Text key="cost-note" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
        {costNote}
      </Text>,
      <Box key="role-variety" flexDirection="row" columnGap={1} alignItems="center">
        {chip('variety', varietyText, () => saveSetting($, role, { variety: style.variety === false ? undefined : false }), { active: style.variety !== false })}
        <Box flexShrink={1}>
          <Text size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
            {varietyNote}
          </Text>
        </Box>
      </Box>,
      title('mixins-title', 'Mix-ins', chips.length === 0 ? 'none yet: agents may wear one in place of the look’s item' : `${chips.length}`),
      <Box key="mixin-chips" flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">
        {(pagesOfChips[mixPage] ?? []).map(item =>
          chip(`mixin-del-${item.id}`, chipText(item), () => editDraft($, role, d => ({ ...d, mixins: d.mixins.filter(id => id !== item.id) }))),
        )}
        {chip('mixin-mode', pickText, () => setPicking($, !picking), { active: picking })}
      </Box>,
      mixCount > 1 ? pager('mixins', mixPage, mixCount, to => setPage($, 'mixins', to)) : null,
      isBuiltin ? chip('reset', 'Reset whole role to default', () => resetRole($, role)) : null,
    ]

    return frame(screenHeader('role'), columns('role', RL, left, right))
  }

  // ================================================================ the locker
  const header = headerSize(roomHeaderLines)
  const avail = bodyBudget(header)

  // ---- left: the character, its pose, the look's actions, the save box ----
  const poseWidths = MOODS.map(m => chipW(m.label))
  const poseLines = wrapLines(poseWidths, L)
  const ACTIONS = [
    { key: 'dice', label: 'Dice', text: '🎲 Dice', run: () => roll($, role) },
    { key: 'undo', label: 'Undo', text: '↶ Undo', run: () => undo($, role) },
    { key: 'reset-look', label: 'Reset', text: '↺ Reset', run: () => resetLook($, role) },
  ]
  const actionLines = wrapLines(ACTIONS.map(a => chipW(a.text)), L)
  const saveText = isText ? (isDirty ? '💾 SAVE' : '💾 Save') : 'SAVE'
  const saveLines = wrapLines([chipW(saveText, true) + 2, chipW(isText ? '✕ Discard' : 'Discard')], L)
  const cardSize = (s: number): Size => (isText ? u(2 + (tryItem ? 1 : 0)) : u(20 * s + 20 + (tryItem ? K.text : 0), 2))
  const saveSize = addSizes(u(K.text + saveLines * K.chip), { px: 0, cells: Svg ? 3 : 1 })
  const leftSize = (s: number): Size => addSizes(cardSize(s), u(poseLines * K.chip), u(actionLines * K.chip), saveSize, { px: 0, cells: 4 })
  const scale = isText ? 1 : [5, 4, 3, 2].find(s => rowsOf(leftSize(s)) <= avail)
  if (scale === undefined || rowsOf(leftSize(scale)) > avail) return hint('taller')

  const keepPage = async (): Promise<void> => {
    if (typeof pageMap[tab] !== 'number') await setPage($, tab, page)
  }
  const card = Svg ? (
    <Box key="card" flexDirection="column" alignItems="center" backgroundColor={THEME.panel} paddingX={1} paddingY={1}>
      <Svg
        source={lookSvg(shownLook, mood, scale, { accent })}
        width={26 * scale}
        height={20 * scale}
        alt={`${name}, ${roleLabel} level ${lvl.level} ${rank}${tryItem ? `, previewing ${tryItem.label} (locked)` : ''}; wearing ${wearing}`}
      />
      <Box flexDirection="row" columnGap={1} alignItems="center">
        <Svg source={levelBadgeSvg(lvl.level, 20)} width={20} height={20} alt={`Level ${lvl.level}`} />
        <Text weight="bold" color={THEME.text} maxLines={1} wrap="truncate-end">
          {name}
        </Text>
      </Box>
      {tryItem ? (
        <Text size="caption" weight="bold" color={WARN} maxLines={1}>
          PREVIEW · not saved
        </Text>
      ) : null}
    </Box>
  ) : (
    <Box key="card" flexDirection="column">
      <Text maxLines={1} wrap="truncate-end">
        {lookEmoji(shownLook)}{' '}
        <Text weight="bold" color={accent}>
          {name}
        </Text>
      </Text>
      <Text dimColor maxLines={1} wrap="truncate-end">
        Lv {lvl.level} {rank}
      </Text>
      {tryItem ? (
        <Text color={WARN} maxLines={1} wrap="truncate-end">
          PREVIEW · not saved
        </Text>
      ) : null}
    </Box>
  )
  const poses = (
    <Box key="moods" flexDirection="row" flexWrap="wrap" columnGap={1}>
      {MOODS.map(m => chip(`mood-${m.value}`, m.label, () => update($, previewMood, () => m.value), { active: m.value === mood }))}
    </Box>
  )
  const actions = (
    <Box key="actions" flexDirection="row" flexWrap="wrap" columnGap={1}>
      {ACTIONS.map(a =>
        chip(
          a.key,
          a.text,
          async () => {
            await keepPage()
            await a.run()
          },
          { text: a.text },
        ),
      )}
    </Box>
  )
  const saveButton = cards && Svg ? (
    <Button key="save" label={isDirty ? 'Save' : 'Save (nothing to save)'} plain onPress={() => (isDirty ? saveDrafts($) : undefined)}>
      <Box flexDirection="row" alignItems="center" paddingX={2} backgroundColor={isDirty ? THEME.accent : THEME.panelHi}>
        <Svg source={railIconSvg('save', isDirty ? THEME.bg : THEME.line)} width={14} height={14} alt="Save icon" />
        <Text size="caption" weight="bold" color={isDirty ? THEME.bg : THEME.textDim}>
          {' SAVE'}
        </Text>
      </Box>
    </Button>
  ) : (
    chip('save', saveText, () => (isDirty ? saveDrafts($) : undefined), { primary: isDirty, dim: !isDirty })
  )
  const saveBox = (
    <Box key="save-box" flexDirection="column" gap={Svg ? 1 : 0} {...(Svg ? { backgroundColor: THEME.panel, padding: 1 } : {})}>
      <Text key="unsaved" size="caption" weight="bold" color={isDirty ? WARN : dim} dimColor={!Svg && !isDirty} maxLines={1} wrap="truncate-end">
        {isDirty ? '● Unsaved changes' : '✓ All changes saved'}
        {isDirty ? (
          <Text weight="semibold" color={dim} dimColor={!Svg}>
            {`: ${draftLabels(pending, allStyles)}`}
          </Text>
        ) : null}
      </Text>
      <Box flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">
        {saveButton}
        {chip('cancel', 'Discard changes', () => (isDirty ? discardDrafts($) : undefined), { text: isText ? '✕ Discard' : 'Discard', dim: !isDirty })}
      </Box>
    </Box>
  )

  // ---- right: the slot tabs, the next unlock, a page of items, the item's line, the theme and the pager ----
  const tabHasNew = (slot: Slot): boolean => {
    const key = seenKey(xpRole, slot)

    return itemsFor(slot).some(item => tierOf(item.id) !== 'common' && isAvailable(item.id) && !(seenMap[key] ?? []).includes(item.id))
  }
  const tabText = (t: Slot): string => `${t === tab ? '▸ ' : ''}${TAB_LABELS[t]}${t !== tab && tabHasNew(t) ? ' •' : ''}`
  const tabLines = wrapLines(
    SLOT_TABS.map(t => chipW(tabText(t), true)),
    R,
  )
  const tabs = (
    <Box key="tabs" flexDirection="row" flexWrap="wrap" columnGap={1}>
      {SLOT_TABS.map(t => {
        const isOn = t === tab
        if (!cards || !Svg) return chip(`tab-${t}`, tabText(t), () => switchTab($, t), { active: isOn })

        return (
          <Button key={`tab-${t}`} label={tabText(t)} plain onPress={() => switchTab($, t)}>
            <Box flexDirection="row" alignItems="center" paddingX={1} {...(isOn ? { backgroundColor: THEME.panelHi } : {})}>
              <Svg source={tabIconSvg(t, isOn, 14)} width={14} height={14} alt={`${TAB_LABELS[t]} icon`} />
              <Text size="caption" weight={isOn ? 'bold' : 'semibold'} color={isOn ? THEME.glow : THEME.textDim}>
                {` ${TAB_LABELS[t]}`}
              </Text>
              {t !== tab && tabHasNew(t) ? (
                <Text size="caption" weight="bold" color="#FF4F6E">
                  {' •'}
                </Text>
              ) : null}
            </Box>
          </Button>
        )
      })}
    </Box>
  )

  // The next unlock, or (picking mix-ins) what the tiles do now.
  const next = nextUnlocks(xpRole, ctx, 1)[0]
  const nextLine = (() => {
    if (picking) {
      return (
        <Box key="next" flexDirection="row" columnGap={1} alignItems="center">
          <Box flexShrink={1}>
            <Text size="caption" weight="bold" color={Svg ? THEME.glow : undefined} maxLines={1} wrap="truncate-end">
              Picking mix-ins: press items to add or remove
            </Text>
          </Box>
          {chip('mixin-mode', '✓ Finish picking', () => setPicking($, false), { active: true })}
        </Box>
      )
    }
    if (!next) {
      return (
        <Text key="next" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
          🎉 Everything is unlocked for {roleLabel}. Nice work!
        </Text>
      )
    }
    const item = ITEM_BY_ID.get(next.itemId)
    const tier = tierOf(next.itemId)
    const pct = Math.round(Math.min(1, Math.max(0, next.progress)) * 100)
    const label = item ? item.label : next.itemId
    if (!Svg) {
      return (
        <Text key="next" tabular maxLines={1} wrap="truncate-end">
          <Text weight="bold">Next: </Text>
          {item ? `${item.emoji} ` : ''}
          <Text weight="bold">{label}</Text>
          <Text dimColor> · {TIER_LABELS[tier].toLowerCase()} </Text>
          <Text color={TIER_COLORS[tier].main}>{textBar(next.progress, 8)}</Text> {pct}%
        </Text>
      )
    }

    return (
      <Box key="next" flexDirection="row" columnGap={1} alignItems="center">
        <Box flexShrink={1}>
          <Text size="caption" maxLines={1} wrap="truncate-end">
            <Text weight="bold" color={THEME.textDim}>
              {'NEXT UNLOCK · '}
            </Text>
            <Text weight="bold" color={TIER_COLORS[tier].glow}>
              {label}
            </Text>
            <Text weight="semibold" color={TIER_COLORS[tier].main}>
              {` · ${TIER_LABELS[tier]}`}
            </Text>
          </Text>
        </Box>
        <Svg
          source={xpBarSvg({ progress: next.progress, width: 72, height: 6, color: TIER_COLORS[tier].main })}
          width={72}
          height={xpBarHeight({ height: 6 })}
          alt={`${pct}% of the way to ${label}: ${next.text}`}
        />
        <Text size="caption" weight="bold" color={THEME.text} tabular>
          {pct}%
        </Text>
      </Box>
    )
  })()

  // The items: None first, then by tier, the theme filter applied.
  const items = sortedItems(tab)
  const themes = THEMES.filter(t => items.some(item => item.theme === t))
  const activeTheme = themes.includes(filter as Theme) ? (filter as Theme) : 'all'
  const shownItems = activeTheme === 'all' ? items : items.filter(item => item.theme === activeTheme)
  const cells: { id: string; item?: Item }[] = [...(!NO_NONE.includes(tab) && !picking ? [{ id: 'none' }] : []), ...shownItems.map(item => ({ id: item.id, item }))]

  const isNew = (id: string): boolean => {
    const key = seenKey(xpRole, tab)
    if (shownNew.key === key && shownNew.ids.includes(id)) return true

    return tierOf(id) !== 'common' && isAvailable(id) && !(seenMap[key] ?? []).includes(id)
  }
  const stateOf = (id: string): TileState => (look[tab] === id ? 'worn' : !isAvailable(id) ? 'locked' : isNew(id) ? 'new' : 'available')
  /** A tile's label: what a screen reader says, and all VS Code, the phones and the terminal draw of it. */
  const tileLabel = (id: string, item?: Item): string => {
    if (!item) return `${look[tab] === 'none' ? '✓ ' : ''}None`
    const state = stateOf(id)
    const open = isAvailable(id)
    const marker = state === 'worn' ? '✓ ' : mixins.includes(id) ? '◇ ' : state === 'locked' ? '🔒 ' : ''
    const spark = item.unlock && open ? ' ✨' : ''
    const tier = tierOf(id)
    const hint = open ? '' : lockText(id, lockRoles, ctx)
    if (isText) return `${marker || '  '}${item.emoji} ${item.label}${spark}${tier === 'common' ? '' : ` · ${TIER_LABELS[tier].toLowerCase()}`}${state === 'new' ? ' · NEW' : ''}${hint ? ` · ${hint}` : ''}`

    return `${marker}${state === 'new' ? 'NEW ' : ''}${item.label}${spark}${hint ? ` — ${hint}` : ''}`
  }

  const perRow = cards ? Math.max(1, Math.floor((R + 1) / (TILE_COLS + 1))) : 1
  const fixedRight = addSizes(u(tabLines * K.chip), u(K.chip), u(K.text), { px: 0, cells: 4 })
  const themeOptions = [{ value: 'all', label: 'All themes' }, ...themes.map(t => ({ value: t, label: THEME_LABELS[t] }))]
  const isLocked = locked.includes(tab)
  const lockLabel = isLocked ? '🔒 Kept when rolling' : '🔓 Dice can change'
  const gridSize = (g: number): Size => (cards ? u(g * (K.tile + K.tileName), g - 1) : u(g * K.chip))
  const rightSize = (g: number, count: number): Size => {
    // The theme and the lock in a Box that wraps, the pager after it: beside it when it all fits, else on a line of its own.
    // The Select is as wide as its longest option, not the one chosen.
    const group = [...(themes.length > 1 ? [Math.max(...themeOptions.map(o => cellsOf(o.label))) + 6] : []), chipW(lockLabel)]
    const groupW = group.reduce((n, w, i) => n + (i > 0 ? 1 : 0) + w, 0)
    const bottomLines = groupW + 1 + pagerW(count) <= R ? 1 : wrapLines(group, R) + 1

    return addSizes(fixedRight, gridSize(g), u(K.select + (bottomLines - 1) * K.chip))
  }
  const need = cards ? Math.ceil(cells.length / perRow) : cells.length
  let gridRows = 0
  for (let g = 1; g <= need; g += 1) {
    const count = Math.max(1, Math.ceil(cells.length / (g * perRow)))
    if (rowsOf(rightSize(g, count)) > avail) break
    gridRows = g
  }
  if (gridRows < Math.min(need, cards ? 1 : MIN_LIST) || perRow < (cards ? MIN_PER_ROW : 1)) return hint('taller')
  const perPage = Math.max(1, gridRows * perRow)
  const pageCount = Math.max(1, Math.ceil(cells.length / perPage))
  const stored = pageMap[tab]
  const wornAt = cells.findIndex(c => c.id === look[tab])
  const page = typeof stored === 'number' ? Math.min(pageCount - 1, Math.max(0, stored)) : Math.max(0, Math.floor(Math.max(0, wornAt) / perPage))
  const onPage = cells.slice(page * perPage, page * perPage + perPage)

  const tile = (c: { id: string; item?: Item }) => {
    const press = () => pressTile($, role, tab, c.id)
    const label = tileLabel(c.id, c.item)
    const key = `tile-${c.item ? c.id : `${tab}-none`}`
    const isDim = !isAvailable(c.id) && c.id !== trying
    // VS Code and the phones draw the label alone: cut to the column. The terminal draws the Text, one line.
    if (!Svg) {
      return (
        <Button key={key} label={label} plain dimColor={isDim} onPress={press}>
          <Text maxLines={1} wrap="truncate-end">
            {label}
          </Text>
        </Button>
      )
    }
    if (!cards) return <Button key={key} label={clip(label, R - 2)} plain dimColor={isDim} onPress={press} />
    const tier = c.item ? tierOf(c.id) : 'common'
    const state = c.item ? stateOf(c.id) : look[tab] === 'none' ? 'worn' : 'available'
    const isMixin = mixins.includes(c.id)

    return (
      <Button key={key} label={label} plain onPress={press}>
        <Box flexDirection="column" alignItems="center" width={TILE_COLS}>
          <Svg
            source={tileSvg({ itemThumb: itemSvg(c.id, 3, { accent }), tier, state, selected: c.id === picked || c.id === trying || isMixin, width: K.tile })}
            width={K.tile}
            height={K.tile}
            alt={c.item ? c.item.label : 'No item'}
          />
          <Text size="caption" weight={state === 'worn' ? 'bold' : 'semibold'} color={state === 'worn' ? THEME.text : isMixin ? THEME.glow : THEME.textDim} maxLines={1} wrap="truncate-end">
            {isMixin ? '◇ ' : ''}
            {c.item ? c.item.label : 'None'}
          </Text>
        </Box>
      </Button>
    )
  }
  const grid = cards ? (
    <Box key="grid" flexDirection="column" gap={1}>
      {Array.from({ length: Math.ceil(onPage.length / perRow) }, (_, r) => (
        <Box key={`tiles-${tab}-${r}`} flexDirection="row" columnGap={1}>
          {onPage.slice(r * perRow, r * perRow + perRow).map(tile)}
        </Box>
      ))}
    </Box>
  ) : (
    <Box key="grid" flexDirection="column">
      {onPage.map(tile)}
    </Box>
  )

  // The item clicked (or the one worn): its name, tier and what it takes.
  const detail = (() => {
    const fromPick = picked ? ITEM_BY_ID.get(picked) : undefined
    const item = fromPick && fromPick.slot === tab ? fromPick : ITEM_BY_ID.get(look[tab])
    if (!item) {
      return (
        <Text key="detail" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
          {picked === 'none' || look[tab] === 'none' ? `None · nothing worn in this slot` : `${SLOT_LABELS[tab]}`}
        </Text>
      )
    }
    const tier = tierOf(item.id)
    const worn = look[tab] === item.id
    const open = isAvailable(item.id)
    const status = picking
      ? mixins.includes(item.id)
        ? '◇ a mix-in'
        : open
          ? 'press to add as a mix-in'
          : `🔒 ${lockText(item.id, lockRoles, ctx)}`
      : worn
        ? '✓ worn'
        : open
          ? 'press to wear'
          : `🔒 ${lockText(item.id, lockRoles, ctx)}${item.id === trying ? ' · preview only, not saved' : ''}`

    return (
      <Text key="detail" size="caption" maxLines={1} wrap="truncate-end">
        <Text weight="bold" color={textColor}>
          {isText ? `▸ ${item.emoji} ` : ''}
          {item.label}
        </Text>
        <Text weight="semibold" color={Svg ? TIER_COLORS[tier].main : undefined} dimColor={!Svg}>
          {` · ${TIER_LABELS[tier]}`}
        </Text>
        <Text color={!open && !worn ? (Svg ? WARN : '#F4B23E') : dim} dimColor={!Svg && (open || worn)}>
          {` · ${status}`}
        </Text>
      </Text>
    )
  })()

  const bottom = (
    <Box key="bottom" flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" columnGap={1}>
      <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap={1}>
        {themes.length > 1 ? <Select key="theme" options={themeOptions} value={activeTheme} onSelect={value => update($, themeFilter, () => value)} /> : null}
        {chip(`lock-${tab}`, lockLabel, () => update($, locks, l => (l.includes(tab) ? l.filter(s => s !== tab) : [...l, tab])), { active: isLocked, ghost: !isLocked })}
      </Box>
      {pager('page', page, pageCount, to => setPage($, tab, to))}
    </Box>
  )

  return frame(
    roomHeader,
    columns(
      'room',
      L,
      [card, poses, actions, <Box key="spacer" flexGrow={1} />, saveBox],
      [tabs, nextLine, grid, detail, bottom],
    ),
  )
}

// ---------------------------------------------------------------- opening and closing

/** Closes the pane: what the open tab showed counts as seen, the try-on ends. */
async function finishClose($: $): Promise<void> {
  if (await read($, confirmClose)) await update($, confirmClose, () => false)
  await leaveTab($, await read($, editRole), await read($, editTab))
  await clearPreview($)
  await $.ui.close({ id: EDITOR })
}

/** Done: closes at once with nothing unsaved; else asks Save / Discard / Keep editing (in the header). */
async function closeRoom($: $): Promise<void> {
  if (Object.keys(await read($, drafts)).length === 0) return finishClose($)
  await update($, confirmClose, () => true)
}

async function saveAndClose($: $): Promise<void> {
  await saveDrafts($)
  // A role that could not be saved keeps its draft, and the room stays open.
  if (Object.keys(await read($, drafts)).length === 0) await finishClose($)
}

async function discardAndClose($: $): Promise<void> {
  await discardDrafts($)
  await finishClose($)
}

/**
 * The pane closing however it closes (Done, the person's close mark or key).
 * Closed without Done, nothing is saved: unsaved changes stay in memory only,
 * for Save or Discard when the room opens again.
 */
export async function noteRoomClosed($: $, origin: 'plugin' | 'person' | 'unload'): Promise<void> {
  if (await read($, confirmClose)) await update($, confirmClose, () => false)
  if (origin === 'person' && Object.keys(await read($, drafts)).length > 0) {
    $.ui.toast('Dressing room closed without saving. Your changes are kept until you Save or Discard them in /crew-style.')
  }
}
