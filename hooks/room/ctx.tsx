// What every screen draws with: readRoom (the atoms and the style shown) and layoutRoom (sizes, chip, title, pager, the headers, frame and hint).

import { atom, read, update } from 'claude-code'
import type { RenderInput, RenderNode, UiPressArgument } from 'claude-code'
import type { Look } from '../../types'
import { lookEmoji, lookSvg } from '../art'
import type { Mood } from '../art'
import { lookOf } from '../looks'
import { DEFAULT_STYLES, pickName, roleOf, styleOf } from '../roles'
import { ITEM_BY_ID } from '../wardrobe/index'
import type { Item, Slot } from '../wardrobe/canvas'
import { THEME, tabIconSvg } from '../ui-art'
import { emptyProgress, levelInfo, rankFor, roleXp } from '../xp'
import type { XpContext } from '../xp'
import { SLOT_TABS, MOODS, isSlot } from './state'
import type { $ } from './state'
import { xpRoleOf, lockRolesOf, openTo, roleName, crewFromDigest } from './progress'
import { shownStyle } from './drafts'
import { isScreen, showScreen, switchRole, closeRoom, saveAndClose, discardAndClose } from './nav'
import type { Screen } from './nav'
import { SIZES, leftColumns, GOALS_MIN_INNER, DEFAULT_ROWS, minColumns, rowsOf, addSizes, cellsOf, wrapLines, besideLines, linesOf, svgOf } from './fit'
import type { Mode, Size } from './fit'
import { PX_PER_COL } from './goals'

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

export const WARN = '#F4B23E'
export type ChipOpts = { active?: boolean; primary?: boolean; dim?: boolean; ghost?: boolean; text?: string; icon?: string }

/** Reads what a drawing needs: the atoms, the saved and draft style, the progress. */
export async function readRoom($: $, e: RenderInput<'Pane'>) {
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


  return {
    e, table, Svg, mode, K, isText, cards, allStyles, digest, pending, role, rawTab, tab, rawScreen, screen, rawMood, mood, locked, filter,
    savedPresets, note, picking, trying, picked, seenMap, shownNew, mark, asking, pageMap, now, ctx, savedStyle, style, isDirty, xpRole, look,
    accent, mixins, roleLabel, lvl, rank, lockRoles, isAvailable, tryItem, shownLook, name, wearing, Box, Text, Button, Select, Input,
  }
}
export type Room = Awaited<ReturnType<typeof readRoom>>

/** The sizes, small pieces (chip, title, pager), the header and the frame, for a pane of this size and surface. */
export function layoutRoom($: $, room: Room) {
  const {
    e, Svg, mode, K, isText, cards, allStyles, digest, pending, role, screen, asking, ctx, isDirty, accent, roleLabel, shownLook,
    Box, Text, Button, Select,
  } = room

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

  return {
    ...room,
    bodyCols, rawRows, bodyRows, inner, u, dim, textColor, chipW, chip, title, pagerW, pager, seenTypes, unsavedMark, roleOptions, roleText,
    NAV, navChips, navWidths, confirmText, confirmChips, isAsking, confirmWidths, roomHeaderLines, roomHeader, headerSize, SCREEN_TITLES,
    screenHeader, inputSize, bodyBudget, frame, goalsMin, hint, L, R, columns,
  }
}
export type RoomCtx = ReturnType<typeof layoutRoom>

