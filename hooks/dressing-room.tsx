// The dressing room: the /crew-style pane, a dark game "locker". A hero
// showcase of the role being dressed (level, rank, XP), the selected item's
// detail strip, the next unlock, tabs, and a grid of framed item tiles.
// Locked items show in full color with how to unlock them, and can be tried
// on in the preview without being saved. Plus the milestone unlocks.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput, UiPressArgument } from 'claude-code'

import type { Look, RoleStyle } from '../types'
import { itemSvg, lookEmoji, lookSvg } from './art'
import type { Mood } from './art'
import { SLOT_LABELS, THEME_LABELS, decodeLook, encodeLook, lookOf, normalizeLook, presetName, randomLook } from './looks'
import { BUILTIN_ROLES, COLOR_OPTIONS, DEFAULT_STYLES, formatCost, pickName, roleOf, styleOf } from './roles'
import { UNLOCKS, newlyEarned, progressText } from './unlocks'
import { ALL_ITEMS, ITEM_BY_ID, itemsFor } from './wardrobe/index'
import type { Item, Slot, Theme, Tier, UnlockId } from './wardrobe/canvas'
import { BASE_LOOK } from './wardrobe/legacy'
import { hatFor, loadProgress, loadSeen, markSeen, saveStyle, sealedGet, sealedUpdate, storeUpdate } from './state'
import { THEME, TIER_COLORS, TIER_LABELS, detailStripSvg, heroSvg, levelBadgeSvg, tabIconSvg, tileSvg, xpBarSvg } from './ui-art'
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
const undoLooks = atom({ plugin: 'agent-crew', key: 'undo' } as const, {}, { shape: 'undo-1' })
const mixinMode = atom({ plugin: 'agent-crew', key: 'mixinMode' } as const, false)
const progress = atom({ plugin: 'agent-crew', key: 'progress' } as const, emptyProgress(), { shape: 'progress-1' })
const seen = atom({ plugin: 'agent-crew', key: 'seen' } as const, {})
const newHere = atom({ plugin: 'agent-crew', key: 'newHere' } as const, { key: '', ids: [] })
const tryOn = atom({ plugin: 'agent-crew', key: 'tryOn' } as const, '')
const selectedItem = atom({ plugin: 'agent-crew', key: 'selectedItem' } as const, '')
const modded = atom({ plugin: 'agent-crew', key: 'modded' } as const, null)

type $ = EngineInterface

export const EDITOR = 'agent-crew-style'
export const EDITOR_TITLE = 'Agent Crew · Dressing room'

/** The slot tabs, in the order drawn. */
export const SLOT_TABS: Slot[] = ['hat', 'outfit', 'back', 'prop', 'face', 'mouth', 'eyes', 'body', 'pet', 'background', 'effect']
const TABS: TabId[] = [...SLOT_TABS, 'role', 'goals', 'presets']
/** Each tab's short name. */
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

async function xpContext($: $): Promise<XpContext> {
  const all = await read($, styles)

  return {
    progress: await read($, progress),
    unlocked: await read($, unlocked),
    history: await read($, history),
    crew: await read($, crew),
    label: role => styleOf(role, all).label,
  }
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

/** The next tier a role's level opens, for the Goals rows: 'Rare items at Lv 5'. */
function nextTierText(level: number): string {
  if (level < LEVEL_FOR_TIER.rare) return `Rare items at Lv ${LEVEL_FOR_TIER.rare}`
  if (level < LEVEL_FOR_TIER.epic) return `Epic items at Lv ${LEVEL_FOR_TIER.epic}`

  return 'Rare and epic items unlocked'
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
  await viewTab($, await read($, editRole), await read($, editTab))
  await $.ui.open({ id: EDITOR, title: EDITOR_TITLE })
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

async function styleFor($: $, role: string): Promise<RoleStyle> {
  const all = await read($, styles)

  return styleOf(Object.hasOwn(all, role) ? role : roleOf(role, all), all)
}

/** Saves a role's look (and keeps its legacy hat in step), remembering the old one for Undo. */
async function setLook($: $, role: string, look: Look, opts: { undo?: boolean; patch?: Partial<RoleStyle> } = {}): Promise<void> {
  const style = await styleFor($, role)
  const old = lookOf(style)
  if (opts.undo !== false) await update($, undoLooks, u => ({ ...u, [role]: old }))
  await saveStyle($, role, { ...opts.patch, look, hat: hatFor(look, style.hat) })
}

/** Items the role hasn't unlocked (milestone or level), put back to the slot's default; how many were. */
async function withoutLocked($: $, role: string, look: Look): Promise<{ look: Look; removed: number }> {
  const ctx = await xpContext($)
  const xpRole = xpRoleOf(role, await read($, styles))
  const out = { ...look }
  let removed = 0
  for (const slot of SLOT_TABS) {
    if (!itemAvailable(out[slot], xpRole, ctx)) {
      out[slot] = BASE_LOOK[slot]
      removed += 1
    }
  }

  return { look: out, removed }
}

/**
 * A tile pressed: an available item is worn and saved; a locked one is tried
 * on in the preview only (the detail strip says how to unlock it).
 */
async function pressTile($: $, role: string, slot: Slot, id: string): Promise<void> {
  if (await read($, mixinMode)) return toggleMixin($, role, slot, id)
  const look = lookOf(await styleFor($, role))
  const available = itemAvailable(id, xpRoleOf(role, await read($, styles)), await xpContext($))
  if ((await read($, selectedItem)) !== id) await update($, selectedItem, () => id)
  if (look[slot] === id || available) {
    if ((await read($, tryOn)) !== '') await update($, tryOn, () => '')
    if (look[slot] !== id) await setLook($, role, { ...look, [slot]: id })
    return
  }
  await update($, tryOn, () => id)
}

async function toggleMixin($: $, role: string, slot: Slot, id: string): Promise<void> {
  const style = await styleFor($, role)
  const item = ITEM_BY_ID.get(id)
  if (!item) return
  const ctx = await xpContext($)
  const xpRole = xpRoleOf(role, await read($, styles))
  if (!itemAvailable(id, xpRole, ctx)) {
    $.ui.toast(`🔒 ${item.label} isn't unlocked yet: ${requirementText(id, xpRole, ctx)}`)
    return
  }
  if (lookOf(style)[slot] === id) {
    $.ui.toast(`${item.label} is the item this role wears; pick another to mix in.`)
    return
  }
  const list = style.mixins ?? []
  await saveStyle($, role, { mixins: list.includes(id) ? list.filter(m => m !== id) : [...list, id] })
}

async function roll($: $, role: string): Promise<void> {
  const look = lookOf(await styleFor($, role))
  const theme = await read($, themeFilter)
  const ctx = await xpContext($)
  const xpRole = xpRoleOf(role, await read($, styles))
  const next = randomLook({
    current: look,
    locks: await read($, locks),
    unlocked: ctx.unlocked,
    theme: theme === 'all' || !THEMES.includes(theme as Theme) ? 'all' : (theme as Theme),
    available: id => itemAvailable(id, xpRole, ctx),
  })
  await clearPreview($)
  await setLook($, role, next)
}

async function undo($: $, role: string): Promise<void> {
  const prev = (await read($, undoLooks))[role]
  if (!prev) {
    $.ui.toast('Nothing to undo yet')
    return
  }
  await update($, undoLooks, u => {
    const out = { ...u }
    delete out[role]

    return out
  })
  await clearPreview($)
  await setLook($, role, prev, { undo: false })
}

/** The look a role starts with: a built-in's default, else the one of the role it falls under. */
function defaultStyleFor(role: string, all: Record<string, RoleStyle>): RoleStyle {
  return DEFAULT_STYLES[role] ?? all[roleOf(role, DEFAULT_STYLES)] ?? DEFAULT_STYLES[roleOf(role, DEFAULT_STYLES)] ?? DEFAULT_STYLES.other!
}

async function resetLook($: $, role: string): Promise<void> {
  const base = defaultStyleFor(role, await read($, styles))
  await clearPreview($)
  await setLook($, role, lookOf(base), { patch: { mixins: base.mixins } })
}

async function switchTab($: $, to: string): Promise<void> {
  const role = await read($, editRole)
  await leaveTab($, role, await read($, editTab))
  await update($, editTab, () => to)
  await update($, codeNote, () => '')
  await clearPreview($)
  await viewTab($, role, to)
}

async function switchRole($: $, to: string): Promise<void> {
  const tab = await read($, editTab)
  await leaveTab($, await read($, editRole), tab)
  await update($, editRole, () => to)
  await update($, codeNote, () => '')
  await clearPreview($)
  await viewTab($, to, tab)
}

// ---------------------------------------------------------------- presets and codes

async function savePreset($: $, role: string, raw: string): Promise<void> {
  const name = presetName(raw)
  if (!name) {
    $.ui.toast('Give the preset a name of 1 to 24 characters')
    return
  }
  const look = lookOf(await styleFor($, role))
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

async function applyLook($: $, role: string, look: Look, patch?: Partial<RoleStyle>): Promise<number> {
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
  const patch: Partial<RoleStyle> = {}
  if (decoded.color) patch.color = decoded.color
  if (decoded.label) patch.label = decoded.label
  const locked = await applyLook($, role, decoded.look, patch)
  const notes: string[] = []
  if (decoded.dropped > 0) notes.push(`${decoded.dropped} unknown item${decoded.dropped === 1 ? ' was' : 's were'} skipped`)
  if (locked > 0) notes.push(leftOff(locked))
  const note = notes.length > 0 ? `Code applied; ${notes.join(', and ')}.` : 'Code applied!'
  await update($, codeNote, () => note)
  if (notes.length > 0) $.ui.toast(note)
}

// ---------------------------------------------------------------- drawing

const STATUS = { worn: 'Equipped', available: 'Available', locked: 'Locked' } as const

/** The dressing room pane. */
export async function drawDressingRoom($: $, e: RenderInput<'Pane'>) {
  const table = $.ui.resolve(e)
  const { Box, Text, Button, Select, Input } = table
  // The terminal draws no Svg: it gets emoji and text bars instead.
  const Svg = e.surface !== 'terminal' && 'Svg' in table ? table.Svg : undefined

  const allStyles = await read($, styles)
  const list = await read($, crew)
  const role = await read($, editRole)
  const rawTab = await read($, editTab)
  const tab: TabId = (TABS as string[]).includes(rawTab) ? (rawTab as TabId) : 'hat'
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
  const now = await $.clock.now()
  const ctx: XpContext = {
    progress: await read($, progress),
    unlocked: await read($, unlocked),
    history: await read($, history),
    crew: list,
    label: r => styleOf(r, allStyles).label,
  }

  const style = styleOf(Object.hasOwn(allStyles, role) ? role : roleOf(role, allStyles), allStyles)
  const xpRole = xpRoleOf(role, allStyles)
  const look = lookOf(style)
  const accent = style.color
  const mixins = style.mixins ?? []
  const roleLabel = style.label
  const lvl = levelInfo(roleXp(ctx.progress, xpRole))
  const rank = rankFor(lvl.level)
  const streak = streakInfo(ctx.progress, now)
  const xpText = `${lvl.into} / ${lvl.needed} XP to Lv ${lvl.level + 1}`
  const isAvailable = (id: string): boolean => itemAvailable(id, xpRole, ctx)

  // A locked item being tried on shows in the hero only, never saved.
  const tryItem = trying ? ITEM_BY_ID.get(trying) : undefined
  const shownLook: Look = tryItem ? { ...look, [tryItem.slot]: tryItem.id } : look
  const name = pickName(style, 0)

  // Sized to the pane: 560 px at 80 columns.
  const W = Math.max(320, Math.min(640, Math.round((e.props.bodyColumns || 80) * 7)))

  const seenRole = seenMap
  const isNew = (slot: Slot, id: string): boolean => {
    const key = seenKey(xpRole, slot)
    if (shownNew.key === key && shownNew.ids.includes(id)) return true

    return tierOf(id) !== 'common' && isAvailable(id) && !(seenRole[key] ?? []).includes(id)
  }
  const tabHasNew = (slot: Slot): boolean => {
    const key = seenKey(xpRole, slot)

    return itemsFor(slot).some(item => tierOf(item.id) !== 'common' && isAvailable(item.id) && !(seenRole[key] ?? []).includes(item.id))
  }

  // Minimized to a desktop widget: clicks and the wheel may not reach it, so a
  // glance only — the full locker there could be neither used nor scrolled.
  if (e.props.placement === 'widget') {
    return (
      <Box flexDirection="row" gap={1} alignItems="center">
        {Svg ? <Svg source={lookSvg(shownLook, mood, 2, { accent, bare: true })} alt={`${roleLabel} critter`} /> : <Text>{lookEmoji(shownLook)}</Text>}
        <Box flexDirection="column">
          <Text weight="semibold">{roleLabel} · Lv {lvl.level}</Text>
          <Text size="caption" dimColor>Dressing room · expand to edit</Text>
        </Box>
      </Box>
    )
  }

  // ---- small pieces ----

  /** A clean chip on Svg surfaces (a card Button), a plain Button in the terminal. */
  const chip = (key: string, label: string, onPress: (press: UiPressArgument) => unknown, o: { active?: boolean; primary?: boolean; text?: string } = {}) =>
    Svg ? (
      <Button key={key} label={label} plain onPress={onPress}>
        <Box
          paddingX={1}
          backgroundColor={o.primary ? THEME.accent : o.active ? THEME.panelHi : THEME.panel}
          borderStyle="round"
          borderColor={o.primary || o.active ? THEME.accent : THEME.line}
        >
          <Text size="caption" weight="semibold" color={o.primary ? THEME.bg : o.active ? THEME.glow : THEME.textDim}>
            {o.text ?? label}
          </Text>
        </Box>
      </Button>
    ) : (
      <Button key={key} label={label} plain dimColor={!o.active && !o.primary} onPress={onPress} />
    )

  const sectionTitle = (key: string, text: string, right?: string) => (
    <Box key={key} flexDirection="row" justifyContent="space-between" marginTop={1}>
      <Text size="caption" weight="bold" color={Svg ? THEME.textDim : undefined}>
        {text.toUpperCase()}
      </Text>
      {right ? (
        <Text size="caption" color={Svg ? THEME.textDim : undefined} dimColor={!Svg}>
          {right}
        </Text>
      ) : null}
    </Box>
  )

  const panelProps = Svg
    ? ({ backgroundColor: THEME.panel, borderStyle: 'round', borderColor: THEME.line, padding: 1 } as const)
    : ({} as const)
  const textColor = Svg ? THEME.text : undefined
  const dimText = Svg ? THEME.textDim : undefined

  // ---- role switcher and actions ----
  const seenTypes = [...new Set(list.map(a => a.type))].filter(t => !Object.hasOwn(allStyles, t))
  const roleOptions = [
    ...Object.keys(allStyles).map(key => {
      const lv = levelInfo(roleXp(ctx.progress, key)).level

      return { value: key, label: `${lookEmoji(lookOf(allStyles[key]!))} ${allStyles[key]!.label} · Lv ${lv}` }
    }),
    ...seenTypes.map(type => ({ value: type, label: `${type} (now uses ${styleOf(roleOf(type, allStyles), allStyles).label})` })),
  ]
  if (!roleOptions.some(o => o.value === role)) roleOptions.push({ value: role, label: role })

  // Top bar: who is being dressed, and the way out (always in the same corner).
  const header = (
    <Box key="header" flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
      <Select key="role" label="Role" options={roleOptions} value={role} onSelect={value => switchRole($, value)} />
      {chip('done', 'Done', () => closeRoom($), { active: true, text: '✓ Done' })}
    </Box>
  )

  // Under the hero, grouped with it: the pose on the left, the look's actions on the right.
  // 🎲 Randomize is the one primary action.
  const moods = (
    <Box key="moods" flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
      <Box flexDirection="row" gap={1} alignItems="center">
        <Text size="caption" weight="semibold" color={dimText} dimColor={!Svg}>
          Pose
        </Text>
        {MOODS.map(m =>
          chip(`mood-${m.value}`, m.value === mood ? `● ${m.label}` : m.label, () => update($, previewMood, () => m.value), {
            active: m.value === mood,
            text: m.label,
          }),
        )}
      </Box>
      <Box flexDirection="row" gap={1} alignItems="center">
        {chip('dice', '🎲 Randomize', () => roll($, role), { primary: true })}
        {chip('undo', '↶ Undo', () => undo($, role))}
        {chip('reset-look', '↺ Reset', () => resetLook($, role))}
      </Box>
    </Box>
  )

  // ---- the hero ----
  const wearing = SLOT_TABS.map(slot => ITEM_BY_ID.get(shownLook[slot]))
    .filter((item): item is Item => !!item)
    .map(item => item.label)
    .join(', ')
  const hero = Svg ? (
    <Svg
      key="hero"
      source={heroSvg({
        look: shownLook,
        mood,
        accent,
        name,
        roleLabel,
        rank,
        level: lvl.level,
        xpProgress: lvl.progress,
        xpText,
        width: W,
        locked: !!tryItem,
        streak: streak.alive ? streak.count : 0,
      })}
      width={W}
      alt={`${name}, ${roleLabel} level ${lvl.level} ${rank}, ${xpText}${tryItem ? `, previewing ${tryItem.label} (locked)` : ''}; wearing ${wearing}`}
    />
  ) : (
    <Box key="hero" flexDirection="column">
      <Box flexDirection="row" gap={1}>
        <Text>{lookEmoji(shownLook)}</Text>
        <Text weight="bold" color={accent}>
          {name}
        </Text>
        <Text dimColor>· {roleLabel}</Text>
        {tryItem ? <Text color="#F4B23E">PREVIEW</Text> : null}
        {tryItem ? <Text dimColor>not saved</Text> : null}
      </Box>
      <Text tabular>
        <Text weight="bold">
          Lv {lvl.level} {rank}{' '}
        </Text>
        <Text color={THEME.accent}>{textBar(lvl.progress, 16)}</Text>
        <Text>
          {' '}
          {lvl.into}/{lvl.needed} XP
        </Text>
        <Text dimColor> to Lv {lvl.level + 1}</Text>
        {streak.alive && streak.count >= 2 ? <Text> · 🔥 {streak.count}-day streak</Text> : null}
      </Text>
      <Text size="caption" dimColor maxLines={2}>
        Wearing: {wearing}
      </Text>
    </Box>
  )

  // ---- the detail strip (slot tabs) ----
  const detailFor = (slot: Slot) => {
    const fromPick = picked ? ITEM_BY_ID.get(picked) : undefined
    const item = fromPick && fromPick.slot === slot ? fromPick : ITEM_BY_ID.get(look[slot])
    if (!item) return null
    const tier = tierOf(item.id)
    const worn = look[slot] === item.id
    const open = isAvailable(item.id)
    const status = worn && item.id !== trying ? STATUS.worn : open ? STATUS.available : STATUS.locked
    const requirement = status === STATUS.locked ? requirementText(item.id, xpRole, ctx) : ''
    // The same words the tile and the Goals tab use: 'Reach Explorer level 10 (now 6)'.
    const stripText = requirement
    const frac = status === STATUS.locked ? unlockProgress(item.id, xpRole, ctx) : undefined
    const preview = item.id === trying
    if (Svg) {
      return (
        <Svg
          key="detail"
          source={detailStripSvg({
            name: item.label,
            tier,
            slotLabel: SLOT_LABELS[slot],
            status,
            requirement: stripText || undefined,
            progress: frac,
            width: W,
          })}
          width={W}
          alt={`${item.label}: ${TIER_LABELS[tier]} ${SLOT_LABELS[slot]}, ${status}${requirement ? `. ${requirement}` : ''}${preview ? '. Preview only, not saved' : ''}`}
        />
      )
    }

    return (
      <Box key="detail" flexDirection="column">
        <Text maxLines={1} wrap="truncate-end">
          <Text weight="bold">
            ▸ {item.emoji} {item.label}
          </Text>
          <Text dimColor>
            {'  '}
            {TIER_LABELS[tier]} {SLOT_LABELS[slot].toLowerCase()}
            {'  '}
          </Text>
          <Text color={status === STATUS.locked ? '#F4B23E' : status === STATUS.worn ? '#2FBF6E' : undefined}>
            {status === STATUS.locked ? '🔒 ' : status === STATUS.worn ? '✓ ' : ''}
            {status}
          </Text>
          {preview ? <Text dimColor> · preview only, not saved</Text> : null}
        </Text>
        {requirement ? (
          <Text tabular maxLines={1} wrap="truncate-end">
            {'  '}
            <Text color={TIER_COLORS[tier].main}>{textBar(frac ?? 0, 10)}</Text> {String(Math.round((frac ?? 0) * 100)).padStart(3)}%  <Text dimColor>{requirement}</Text>
          </Text>
        ) : null}
      </Box>
    )
  }

  // ---- next unlock ----
  const next = nextUnlocks(xpRole, ctx, 1)[0]
  const nextLine = (() => {
    if (!next) {
      return (
        <Text key="next" size="caption" color={dimText} dimColor={!Svg}>
          🎉 Everything is unlocked for {roleLabel}. Nice work!
        </Text>
      )
    }
    const item = ITEM_BY_ID.get(next.itemId)
    const tier = tierOf(next.itemId)
    let how = next.text
    if (!item?.unlock && (tier === 'rare' || tier === 'epic')) {
      // XP to go, in agents of this role (their average so far, or ~75 XP each).
      const awards = Object.values(ctx.progress.awards).filter(a => a.role === xpRole)
      const avg = awards.length > 0 ? awards.reduce((s, a) => s + a.xp, 0) / awards.length : 75
      const left = Math.max(1, Math.ceil((xpForLevel(LEVEL_FOR_TIER[tier]) - roleXp(ctx.progress, xpRole)) / Math.max(20, avg)))
      how = `Reach ${roleLabel} Lv ${LEVEL_FOR_TIER[tier]} · about ${left} more agent${left === 1 ? '' : 's'}`
    }
    const pct = Math.round(Math.min(1, Math.max(0, next.progress)) * 100)
    const label = item ? item.label : next.itemId

    if (!Svg) {
      return (
        <Text key="next" tabular maxLines={1} wrap="truncate-end">
          <Text weight="bold">🎯 Next unlock </Text>
          <Text weight="bold">{item ? `${item.emoji} ${label}` : label}</Text>
          <Text dimColor>
            {' '}
            {TIER_LABELS[tier].toLowerCase()} · {how}
          </Text>
        </Text>
      )
    }

    // An objective tracker: the item, what to do, how far along.
    return (
      <Box key="next" flexDirection="row" gap={1} alignItems="center" backgroundColor={THEME.panel} borderStyle="round" borderColor={THEME.line} paddingX={1}>
        {item ? <Svg source={tileSvg({ itemThumb: itemSvg(item.id, 3, { accent }), tier, state: 'locked', width: 36 })} width={36} height={36} alt={`Next unlock: ${label}`} /> : null}
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text size="caption" maxLines={1} wrap="truncate-end">
            <Text weight="bold" color={THEME.accent}>
              NEXT UNLOCK{'  '}
            </Text>
            <Text weight="bold" color={TIER_COLORS[tier].glow}>
              {label}
            </Text>
            <Text weight="semibold" color={THEME.textDim}>
              {'  '}
              {TIER_LABELS[tier]}
            </Text>
          </Text>
          <Text size="caption" color={THEME.textDim} maxLines={1} wrap="truncate-end">
            {how}
          </Text>
        </Box>
        <Svg source={xpBarSvg({ progress: next.progress, width: 120, height: 6, color: TIER_COLORS[tier].main })} width={120} alt={`${pct}% of the way to ${label}`} />
        <Text size="caption" weight="bold" color={THEME.text} tabular>
          {pct}%
        </Text>
      </Box>
    )
  })()

  // ---- tabs ----
  // Two rows: the wardrobe's slots, then progress and setup (Goals, Presets, Role).
  const META_TABS: TabId[] = ['goals', 'presets', 'role']
  const tabButton = (t: TabId) => {
    const active = t === tab
    const dot = isSlot(t) && t !== tab && tabHasNew(t)
    const label = `${active ? '▸ ' : ''}${TAB_LABELS[t]}${dot ? ' •' : ''}`
    if (!Svg) {
      return <Button key={`tab-${t}`} label={label} variant={active ? 'primary' : undefined} plain={active ? undefined : true} onPress={() => switchTab($, t)} />
    }

    return (
      <Button key={`tab-${t}`} label={label} plain onPress={() => switchTab($, t)}>
        <Box
          flexDirection="row"
          gap={0}
          alignItems="center"
          paddingX={1}
          backgroundColor={active ? THEME.panelHi : THEME.panel}
          borderStyle="round"
          borderColor={active ? THEME.accent : THEME.panel}
        >
          <Svg source={tabIconSvg(t, active, 16)} width={16} height={16} alt={`${TAB_LABELS[t]} icon`} />
          <Text size="caption" weight={active ? 'bold' : 'semibold'} color={active ? THEME.text : THEME.textDim}>
            {` ${TAB_LABELS[t]}`}
          </Text>
          {dot ? (
            <Text size="caption" weight="bold" color="#FF4F6E">
              {' •'}
            </Text>
          ) : null}
        </Box>
      </Button>
    )
  }
  const tabs = Svg ? (
    <Box key="tabs" flexDirection="column" gap={0} backgroundColor={THEME.panel} borderStyle="round" borderColor={THEME.line} paddingX={1} paddingY={0}>
      <Box flexDirection="row" flexWrap="wrap" gap={0}>
        {SLOT_TABS.map(tabButton)}
      </Box>
      <Box flexDirection="row" flexWrap="wrap" gap={0} alignItems="center">
        {META_TABS.map(tabButton)}
      </Box>
    </Box>
  ) : (
    <Box key="tabs" flexDirection="column">
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        {SLOT_TABS.map(tabButton)}
      </Box>
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        {META_TABS.map(tabButton)}
      </Box>
    </Box>
  )

  // ---- a slot tab ----
  const slotTab = (slot: Slot) => {
    const items = itemsFor(slot)
    const themes = THEMES.filter(t => items.some(item => item.theme === t))
    const active = themes.includes(filter as Theme) ? (filter as Theme) : 'all'
    const shown = active === 'all' ? items : items.filter(item => item.theme === active)
    const isLocked = locked.includes(slot)
    const slotMixins = mixins.map(id => ITEM_BY_ID.get(id)).filter((item): item is Item => !!item && item.slot === slot)
    const owned = items.filter(item => isAvailable(item.id)).length
    const tileW = 72

    const stateOf = (item: Item): TileState =>
      look[slot] === item.id ? 'worn' : !isAvailable(item.id) ? 'locked' : isNew(slot, item.id) ? 'new' : 'available'

    const tile = (item: Item) => {
      const state = stateOf(item)
      const isMixin = mixins.includes(item.id)
      const open = isAvailable(item.id)
      const tier = tierOf(item.id)
      const marker = state === 'worn' ? '✓ ' : isMixin ? '◇ ' : state === 'locked' ? '🔒 ' : ''
      const spark = item.unlock && open ? ' ✨' : ''
      const hint = open ? '' : requirementText(item.id, xpRole, ctx)
      const press = () => pressTile($, role, slot, item.id)

      if (!Svg) {
        // Aligned columns: a 2-cell mark, the item, its rarity (rare and up), then NEW or how to unlock it.
        const mark = state === 'worn' ? '✓ ' : isMixin ? '◇ ' : state === 'locked' ? '🔒' : state === 'new' ? '✦ ' : '  '
        const tierWord = tier === 'common' ? '' : TIER_LABELS[tier].toLowerCase()
        const extra = state === 'new' ? 'NEW' : hint

        return (
          <Button
            key={`tile-${item.id}`}
            label={`${mark} ${item.emoji} ${col(item.label + spark, 18)} ${col(tierWord, 9)} ${extra}`.trimEnd()}
            plain
            dimColor={!open && item.id !== trying}
            onPress={press}
          />
        )
      }

      const selected = item.id === picked || item.id === trying || isMixin
      const short = open ? '' : shortRequirement(item.id)

      return (
        <Button key={`tile-${item.id}`} label={`${marker}${state === 'new' ? 'NEW ' : ''}${item.label}${spark}${hint ? ` — ${hint}` : ''}`} plain onPress={press}>
          <Box flexDirection="column" alignItems="center" width={10}>
            <Svg source={tileSvg({ itemThumb: itemSvg(item.id, 3, { accent }), tier, state, selected, width: tileW })} width={tileW} height={tileW} alt={item.label} />
            <Text size="caption" weight={state === 'worn' ? 'bold' : 'semibold'} color={state === 'worn' ? THEME.text : isMixin ? THEME.glow : THEME.textDim} maxLines={1} wrap="truncate-end">
              {isMixin ? '◇ ' : ''}
              {item.label}
            </Text>
            {short ? (
              <Text size="caption" color={TIER_COLORS[tier].glow} maxLines={1} wrap="truncate-end">
                {short}
              </Text>
            ) : null}
          </Box>
        </Button>
      )
    }

    const noneTile = () => {
      const isWorn = look[slot] === 'none'
      const press = () => pressTile($, role, slot, 'none')
      if (!Svg) return <Button key={`tile-${slot}-none`} label={`${isWorn ? '✓ ' : '  '} ⬚ None`} plain onPress={press} />

      return (
        <Button key={`tile-${slot}-none`} label={`${isWorn ? '✓ ' : ''}None`} plain onPress={press}>
          <Box flexDirection="column" alignItems="center" width={10}>
            <Svg source={tileSvg({ itemThumb: itemSvg('none', 3, { accent }), tier: 'common', state: isWorn ? 'worn' : 'available', width: tileW })} width={tileW} height={tileW} alt="No item" />
            <Text size="caption" weight={isWorn ? 'bold' : 'semibold'} color={isWorn ? THEME.text : THEME.textDim}>
              None
            </Text>
          </Box>
        </Button>
      )
    }

    return (
      <Box key={`slot-${slot}`} flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Text size="caption" color={dimText} dimColor={!Svg}>
            {owned} / {items.length} unlocked
            {picking ? ' · picking mix-ins' : slotMixins.length > 0 ? ` · mix-ins: ${slotMixins.map(item => item.label).join(', ')}` : ''}
            {!picking && slotMixins.length > 0 && style.variety === false ? ' (variety off)' : ''}
          </Text>
          <Box flexDirection="row" gap={1}>
            {chip(`lock-${slot}`, isLocked ? '🔒 Kept when rolling' : '🔓 Dice can change', () => update($, locks, l => (l.includes(slot) ? l.filter(s => s !== slot) : [...l, slot])), {
              active: isLocked,
            })}
            {chip('mixin-mode', picking ? '✓ Finish picking' : '＋ Pick mix-ins', () => update($, mixinMode, v => !v), { active: picking })}
          </Box>
        </Box>
        {picking && (
          <Text size="caption" color={dimText} dimColor={!Svg}>
            Press items to add or remove them. Now and then, an agent of this role wears a mix-in instead.
          </Text>
        )}
        {themes.length > 1 && (
          <Box key={`themes-${slot}`} flexDirection="row" gap={1} flexWrap="wrap">
            {(['all', ...themes] as const).map(t => (
              <Button
                key={`theme-${t}`}
                label={`${t === active ? '▸ ' : ''}${t === 'all' ? 'All' : THEME_LABELS[t]}`}
                plain
                dimColor={t !== active}
                onPress={() => update($, themeFilter, () => t)}
              />
            ))}
          </Box>
        )}
        <Box key={`tiles-${slot}`} flexDirection={Svg ? 'row' : 'column'} gap={Svg ? 1 : 0} flexWrap="wrap" {...panelProps}>
          {!NO_NONE.includes(slot) && !picking && noneTile()}
          {shown.map(tile)}
        </Box>
      </Box>
    )
  }

  // ---- the Goals tab ----
  // Read top to bottom: the crew's level, what is about to unlock, each role's XP, the legendary milestones.
  const goalsTab = () => {
    const crewInfo = crewLevelInfo(totalXp(ctx.progress))
    const roles = [...new Set([...Object.keys(allStyles), ...Object.keys(xpByRole(ctx.progress))])]
    const collected = ALL_ITEMS.filter(item => roles.some(r => itemAvailable(item.id, r, ctx))).length
    const barW = Math.max(120, Math.min(200, W - 340))
    // The few words above a closest-unlock bar: the milestone's count, or the level it needs.
    const barLabel = (item: Item, role: string): string => {
      if (item.unlock) return progressText(item.unlock, { history: ctx.history ?? [], crew: ctx.crew ?? [] }) || 'Not yet'
      const tier = tierOf(item.id)
      if (tier !== 'rare' && tier !== 'epic') return ''

      return `${roleXp(ctx.progress, role)} / ${xpForLevel(LEVEL_FOR_TIER[tier])} XP`
    }

    // The closest unlocks across roles: each role's two nearest, then every milestone's item, nearest first.
    const candidates: { itemId: string; role: string; text: string; progress: number }[] = []
    for (const r of roles) {
      for (const u of nextUnlocks(r, ctx, 40).filter(u => !ITEM_BY_ID.get(u.itemId)?.unlock).slice(0, 2)) candidates.push({ ...u, role: r })
    }
    for (const u of nextUnlocks(xpRole, ctx, 200).filter(u => ITEM_BY_ID.get(u.itemId)?.unlock)) candidates.push({ ...u, role: '' })
    const closest = candidates.sort((a, b) => b.progress - a.progress).slice(0, 8)
    const nothingClose = closest.length > 0 && closest.every(u => u.progress === 0)
    const pctOf = (f: number): string => `${Math.round(Math.min(1, Math.max(0, f)) * 100)}%`

    // Display order only: the most-played roles first; milestones nearest first, earned ones last.
    const byXp = [...roles].sort((a, b) => roleXp(ctx.progress, b) - roleXp(ctx.progress, a))
    const milestoneIds = (Object.keys(UNLOCKS) as UnlockId[])
      .map((id, order) => ({ id, order, done: ctx.unlocked.includes(id), frac: ctx.unlocked.includes(id) ? 1 : milestoneFraction(id, ctx) }))
      .sort((a, b) => Number(a.done) - Number(b.done) || b.frac - a.frac || a.order - b.order)
    const earned = milestoneIds.filter(m => m.done).length

    const crewPanel = (
      <Box key="g-crew" flexDirection="row" gap={2} alignItems="center" {...panelProps}>
        {Svg ? <Svg source={levelBadgeSvg(crewInfo.level, 44)} width={44} height={44} alt={`Crew level ${crewInfo.level}`} /> : null}
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text weight="bold" color={textColor}>
            Crew level {crewInfo.level}
            <Text size="caption" weight="semibold" color={dimText} dimColor={!Svg}>
              {'  '}
              {totalXp(ctx.progress)} XP total · Collected {collected} / {ALL_ITEMS.length}
              {streak.alive && streak.count >= 2 ? ` · 🔥 ${streak.count}-day streak` : ''}
            </Text>
          </Text>
          {mark ? (
            <Text size="caption" weight="semibold" color="#f5a524">
              🛠 Modded since {dayKey(mark.since)}: {moddedWhat(mark)} changed outside Agent Crew. Everything still works, and this mark stays.
            </Text>
          ) : null}
          {Svg ? (
            <Svg
              source={xpBarSvg({ progress: crewInfo.progress, label: `${crewInfo.into} / ${crewInfo.needed} XP to crew level ${crewInfo.level + 1}`, width: W - 100 })}
              width={W - 100}
              alt={`Crew XP ${crewInfo.into} of ${crewInfo.needed}`}
            />
          ) : (
            <Text tabular>
              <Text color={THEME.accent}>{textBar(crewInfo.progress, 20)}</Text> {crewInfo.into}/{crewInfo.needed} XP <Text dimColor>to crew level {crewInfo.level + 1}</Text>
            </Text>
          )}
        </Box>
      </Box>
    )

    const unlockRows = (
      <Box key="g-closest" flexDirection="column" gap={Svg ? 1 : 0} {...panelProps}>
        {closest.length === 0 && (
          <Text size="caption" color={dimText} dimColor={!Svg}>
            🎉 Every item is unlocked. Nothing left to chase!
          </Text>
        )}
        {nothingClose && (
          <Text size="caption" color={dimText} dimColor={!Svg}>
            Nothing is close yet. Finish a few agents to start earning XP.
          </Text>
        )}
        {closest.map(u => {
          const item = ITEM_BY_ID.get(u.itemId)
          if (!item) return null
          const tier = tierOf(item.id)
          const roleStyle = u.role ? styleOf(u.role, allStyles) : undefined
          const key = `g-next-${u.role}-${item.id}`
          const how = item.unlock ? UNLOCKS[item.unlock].hint : u.text
          if (!Svg) {
            return (
              <Text key={key} tabular maxLines={1} wrap="truncate-end">
                🔒 {item.emoji} {col(item.label, 16)} <Text color={TIER_COLORS[tier].main}>{textBar(u.progress, 8)}</Text> {pctOf(u.progress).padStart(4)}
                <Text dimColor>
                  {'  '}
                  {col(TIER_LABELS[tier].toLowerCase(), 9)} {how}
                </Text>
              </Text>
            )
          }

          return (
            <Box key={key} flexDirection="row" gap={1} alignItems="center">
              <Svg source={tileSvg({ itemThumb: itemSvg(item.id, 3, { accent }), tier, state: 'locked', width: 40 })} width={40} height={40} alt={item.label} />
              <Box flexDirection="column" flexGrow={1} flexShrink={1}>
                <Text size="caption" weight="bold" color={THEME.text} maxLines={1} wrap="truncate-end">
                  {item.label}
                  <Text weight="semibold" color={TIER_COLORS[tier].glow}>
                    {'  '}
                    {TIER_LABELS[tier]}
                  </Text>
                  {roleStyle ? (
                    <Text weight="semibold" color={roleStyle.color}>
                      {' · '}
                      {roleStyle.label}
                    </Text>
                  ) : null}
                </Text>
                <Text size="caption" color={THEME.textDim} maxLines={1} wrap="truncate-end">
                  {how}
                </Text>
              </Box>
              <Svg
                source={xpBarSvg({ progress: u.progress, label: barLabel(item, u.role), width: barW, height: 6, color: TIER_COLORS[tier].main })}
                width={barW}
                alt={`${pctOf(u.progress)} of the way`}
              />
            </Box>
          )
        })}
      </Box>
    )

    const roleRows = (
      <Box key="g-roles" flexDirection="column" gap={Svg ? 1 : 0} {...panelProps}>
        {byXp.map(r => {
          const s = styleOf(r, allStyles)
          const info = levelInfo(roleXp(ctx.progress, r))
          const label = `${s.label} · Lv ${info.level} ${rankFor(info.level)}`
          const here = r === xpRole
          if (!Svg) {
            return (
              <Text key={`g-role-${r}`} tabular maxLines={1} wrap="truncate-end">
                {here ? '▸' : ' '} {lookEmoji(lookOf(s))} <Text color={s.color}>{col(s.label, 12)}</Text> Lv {String(info.level).padStart(2)} {col(rankFor(info.level), 7)}{' '}
                <Text color={THEME.accent}>{textBar(info.progress, 8)}</Text> {`${info.into}/${info.needed}`.padStart(9)} XP
                <Text dimColor>
                  {'  '}
                  {nextTierText(info.level)}
                </Text>
              </Text>
            )
          }

          return (
            <Box key={`g-role-${r}`} flexDirection="row" gap={1} alignItems="center" {...(here ? { backgroundColor: THEME.panelHi } : {})}>
              <Svg source={levelBadgeSvg(info.level, 26)} width={26} height={26} alt={`Level ${info.level}`} />
              <Box flexDirection="column" flexGrow={1} flexShrink={1}>
                <Text size="caption" weight="bold" color={s.color} maxLines={1} wrap="truncate-end">
                  {s.label}
                  <Text weight="semibold" color={THEME.text}>
                    {'  '}
                    {rankFor(info.level)}
                  </Text>
                </Text>
                <Text size="caption" color={THEME.textDim} maxLines={1} wrap="truncate-end">
                  {nextTierText(info.level)}
                </Text>
              </Box>
              <Svg
                source={xpBarSvg({ progress: info.progress, label: `${info.into} / ${info.needed} XP to Lv ${info.level + 1}`, width: barW, height: 6 })}
                width={barW}
                alt={`${label}, ${info.into} of ${info.needed} XP`}
              />
            </Box>
          )
        })}
      </Box>
    )

    const milestoneRows = (
      <Box key="g-milestones" flexDirection="column" gap={Svg ? 1 : 0} {...panelProps}>
        {milestoneIds.map(({ id, done, frac }) => {
          const count = done ? '' : progressText(id, { history: ctx.history ?? [], crew: ctx.crew ?? [] })
          const items = ALL_ITEMS.filter(item => item.unlock === id)
          if (!Svg) {
            return (
              <Text key={`g-ms-${id}`} tabular maxLines={1} wrap="truncate-end">
                {done ? '✓ ' : '🏆'} {col(UNLOCKS[id].label, 18)} <Text color={TIER_COLORS.legendary.main}>{textBar(frac, 8)}</Text> {col(done ? 'earned' : count || 'not yet', 9)}
                <Text dimColor>
                  {' '}
                  {UNLOCKS[id].hint} → {items.map(item => `${item.emoji} ${item.label}`).join(', ')}
                </Text>
              </Text>
            )
          }

          return (
            <Box key={`g-ms-${id}`} flexDirection="row" gap={1} alignItems="center">
              <Box flexDirection="column" flexGrow={1} flexShrink={1}>
                <Text size="caption" weight="bold" color={done ? TIER_COLORS.legendary.glow : THEME.text} maxLines={1} wrap="truncate-end">
                  {done ? '✓ ' : ''}
                  {UNLOCKS[id].label}
                  <Text weight="semibold" color={TIER_COLORS.legendary.main}>
                    {'  '}→ {items.map(item => item.label).join(', ')}
                  </Text>
                </Text>
                <Text size="caption" color={THEME.textDim} maxLines={1} wrap="truncate-end">
                  {UNLOCKS[id].hint}
                </Text>
              </Box>
              <Svg
                source={xpBarSvg({ progress: frac, label: done ? 'Earned' : count || 'Not yet', width: barW, height: 6, color: TIER_COLORS.legendary.main })}
                width={barW}
                alt={`${UNLOCKS[id].label}: ${done ? 'earned' : pctOf(frac)}`}
              />
            </Box>
          )
        })}
      </Box>
    )

    return (
      <Box key="goals-tab" flexDirection="column" gap={1}>
        {crewPanel}
        {sectionTitle('g-closest-title', 'Up next', 'Closest first')}
        {unlockRows}
        {sectionTitle('g-roles-title', 'XP by role', `Rare at Lv ${LEVEL_FOR_TIER.rare} · Epic at Lv ${LEVEL_FOR_TIER.epic}`)}
        {roleRows}
        {sectionTitle('g-ms-title', 'Legendary milestones', `${earned} / ${milestoneIds.length} earned`)}
        {milestoneRows}
        <Text key="g-collected" size="caption" color={dimText} dimColor={!Svg}>
          How to earn XP: +40 per finished agent (+10 if it stops early), plus bonuses for tokens used, a role's or model's first run, and days in a row.
        </Text>
      </Box>
    )
  }

  // ---- the Role tab ----
  const roleTab = () => {
    const isBuiltin = BUILTIN_ROLES.includes(role)
    const chips = mixins.map(id => ITEM_BY_ID.get(id)).filter((item): item is Item => !!item)

    return (
      <Box key="role-tab" flexDirection="column" gap={1}>
        <Box key="role-names" flexDirection="column" gap={1} {...panelProps}>
          <Input
            key={`label-${role}`}
            label="Role label"
            value={style.label}
            submitLabel="Save label"
            onSubmit={value => (value.trim() ? saveStyle($, role, { label: value.trim() }) : undefined)}
          />
          <Input
            key={`names-${role}`}
            label="Name pool (comma-separated)"
            value={style.names.join(', ')}
            rows={3}
            submitLabel="Save names"
            onSubmit={value =>
              saveStyle($, role, {
                names: value
                  .split(',')
                  .map(n => n.trim())
                  .filter(Boolean),
              })
            }
          />
          <Text size="caption" color={dimText} dimColor={!Svg}>
            New agents use these names. Agents already on the crew keep theirs.
          </Text>
        </Box>
        <Box key="role-color" flexDirection="column" gap={1} {...panelProps}>
          <Select
            key={`color-${role}`}
            label="Accent color"
            options={[
              ...COLOR_OPTIONS,
              ...(COLOR_OPTIONS.some(c => c.value === style.color) ? [] : [{ value: style.color, label: `Custom ${style.color}` }]),
            ]}
            value={style.color}
            onSelect={value => saveStyle($, role, { color: value })}
          />
          <Input
            key={`hex-${role}`}
            label="Custom color (hex)"
            placeholder="#4A86E8"
            submitLabel="Use color"
            onSubmit={value => {
              const hex = value.trim()
              if (HEX.test(hex)) return saveStyle($, role, { color: hex })
              $.ui.toast('Use a hex color like #4A86E8')
            }}
          />
        </Box>
        <Box key="role-cost" flexDirection="column" gap={1} {...panelProps}>
          <Input
            key={`cost-${role}`}
            label="Cost alert in USD (blank for none)"
            placeholder="0.50"
            value={style.costLimitUsd === undefined ? '' : String(style.costLimitUsd)}
            submitLabel="Save alert"
            onSubmit={value => {
              const text = value.trim().replace(/^\$/, '')
              if (text === '') return saveStyle($, role, { costLimitUsd: undefined })
              const usd = Number(text)
              if (Number.isFinite(usd) && usd > 0) return saveStyle($, role, { costLimitUsd: usd })
              $.ui.toast('Use a dollar amount like 0.50, or leave it blank for no alert')
            }}
          />
          <Text size="caption" color={dimText} dimColor={!Svg}>
            {style.costLimitUsd === undefined
              ? 'No cost alert for this role.'
              : `A toast shows once when one ${style.label} agent passes ${formatCost(style.costLimitUsd)}.`}
          </Text>
        </Box>
        <Box key="role-variety" flexDirection="column" gap={1} {...panelProps}>
          <Box flexDirection="row" gap={1} alignItems="center">
            {chip('variety', style.variety === false ? 'Variety: off' : 'Variety: on', () => saveStyle($, role, { variety: style.variety === false ? undefined : false }), {
              active: style.variety !== false,
            })}
            <Text size="caption" color={dimText} dimColor={!Svg} maxLines={2}>
              {style.variety === false
                ? 'Every agent of this role looks the same.'
                : 'Each agent gets a slightly different shade, and sometimes one of the mix-ins.'}
            </Text>
          </Box>
          <Text size="caption" weight="bold" color={textColor}>
            Mix-ins
          </Text>
          {chips.length === 0 ? (
            <Text size="caption" color={dimText} dimColor={!Svg}>
              None yet. On a slot tab, press ＋ Pick mix-ins, then the items agents may wear in place of the worn one.
            </Text>
          ) : (
            <Box key="mixin-chips" flexDirection="row" gap={1} flexWrap="wrap">
              {chips.map(item =>
                chip(`mixin-del-${item.id}`, `${item.emoji} ${item.label} ✕`, () => saveStyle($, role, { mixins: mixins.filter(id => id !== item.id) })),
              )}
            </Box>
          )}
        </Box>
        {isBuiltin && chip('reset', 'Reset whole role to default', () => saveStyle($, role, { ...DEFAULT_STYLES[role]! }, true))}
      </Box>
    )
  }

  // ---- the Presets tab ----
  const presetsTab = () => {
    const names = Object.keys(savedPresets).sort((x, y) => x.localeCompare(y))
    const code = encodeLook(look, { color: style.color, label: style.label })

    return (
      <Box key="presets-tab" flexDirection="column" gap={1}>
        <Box key="preset-list" flexDirection="column" gap={1} {...panelProps}>
          <Input key="preset-name" label="Save this look as" placeholder="My explorer" submitLabel="Save" onSubmit={value => savePreset($, role, value)} />
          {names.length === 0 && (
            <Text size="caption" color={dimText} dimColor={!Svg}>
              No saved looks yet. Type a name above and press Save to keep this outfit.
            </Text>
          )}
          {names.map(presetKey => {
            const saved = savedPresets[presetKey]!

            return (
              <Box key={`preset-${presetKey}`} flexDirection="row" gap={1} alignItems="center">
                {Svg ? <Svg source={lookSvg(saved, 'working', 2, { accent, still: true })} alt={`Preset ${presetKey}`} /> : <Text>{lookEmoji(saved)}</Text>}
                <Box flexGrow={1} flexShrink={1}>
                  <Text weight="semibold" color={textColor}>
                    {presetKey}
                  </Text>
                </Box>
                {chip(`preset-apply-${presetKey}`, 'Apply', async () => {
                  const removed = await applyLook($, role, saved)
                  if (removed > 0) $.ui.toast(leftOff(removed))
                })}
                {chip(`preset-del-${presetKey}`, 'Delete', () => deletePreset($, presetKey))}
              </Box>
            )
          })}
        </Box>
        {sectionTitle('share-title', 'Share')}
        <Box key="share" flexDirection="column" gap={1} {...panelProps}>
          <Text size="caption" color={dimText} dimColor={!Svg}>
            Share this role's look, color and label as a code. Anyone with Agent Crew can paste it; items they haven't unlocked are skipped.
          </Text>
          <Text key="share-code" mono color={textColor}>
            {code}
          </Text>
          <Box flexDirection="row">
            {chip(
              'copy-code',
              'Copy share code',
              async press => {
                const result = await $.ui.copy({ text: code, surface: press.surface })
                const why = result.isCopied ? '' : ((result as { reason?: string }).reason ?? 'unknown')
                await update($, codeNote, () => (result.isCopied ? 'Copied!' : `Couldn't copy (${why}). Select the code above instead.`))
              },
              { primary: true },
            )}
          </Box>
          <Input key="paste-code" label="Paste a code" placeholder="CREW1-…" submitLabel="Apply code" onSubmit={value => pasteCode($, role, value)} />
          {note !== '' && (
            <Text key="code-note" size="caption" color={textColor}>
              {note}
            </Text>
          )}
        </Box>
      </Box>
    )
  }

  const body = tab === 'role' ? roleTab() : tab === 'presets' ? presetsTab() : tab === 'goals' ? goalsTab() : slotTab(tab)

  return (
    <Box flexDirection="column" gap={1} {...(Svg ? { backgroundColor: THEME.bg, paddingX: 2, paddingY: 1 } : {})}>
      {header}
      {/* The terminal scrolls only a Box marked to: everything under the header
          scrolls with the wheel and the scroll keys there, the header stays put.
          Other surfaces scroll the whole tree. */}
      <Box key="locker-body" flexDirection="column" gap={1} {...(Svg ? {} : { overflowY: 'scroll' as const })}>
        {hero}
        {moods}
        {nextLine}
        {tabs}
        {isSlot(tab) ? detailFor(tab) : null}
        {body}
      </Box>
    </Box>
  )
}

/** Done: what the open tab showed counts as seen, the try-on ends, the pane closes. */
async function closeRoom($: $): Promise<void> {
  await leaveTab($, await read($, editRole), await read($, editTab))
  await clearPreview($)
  await $.ui.close({ id: EDITOR })
}
