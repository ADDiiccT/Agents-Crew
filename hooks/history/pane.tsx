// The History pane (/crew-history): crew stats in the dressing room's dark
// pixel locker. A pixel "CREW INTELLIGENCE" title, the range (7d / 30d / All),
// Export CSV and Clear history; tabs for Overview, Activity, Models, Roles,
// Projects and Runs. Clear history opens a screen that asks first.
//
// Like the dressing room, THE PANE NEVER SCROLLS (hooks/room/fit.ts, "fitting
// the pane"): each screen is planned to fit the rows and columns the pane
// gives, lists page, and a pane too small shows a hint to widen it.
//
// The pane's state lives in the `pages` atom under 'history-*' keys (the tab,
// range and period as indexes, each list's page), the way the Goals screen
// keeps its view; the clear question is the `confirmClear` atom, which
// opening the pane resets. How much task text runs show is the `taskPrivacy`
// atom (saved in the store, see ./data.ts): the chip on the Runs tab steps it.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput, RenderNode } from 'claude-code'
import type { DayTotals, HistoryEntry, TaskPrivacy } from '../../types'
import { lookEmoji, lookSvg } from '../art'
import { lookOf } from '../looks'
import { DEFAULT_STYLES, styleOf } from '../roles'
import { THEME } from '../ui-art'
import { SIZES, DEFAULT_ROWS, addSizes, besideLines, cellsOf, linesOf, rowsOf, svgOf, wrapLines } from '../room/fit'
import type { Mode, Size } from '../room/fit'
import { clearStats, eraseTaskText, exportCsv, setPrivacy } from './data'
import { TASK_PRIVACY, cleanPrivacy, inRange, localDay, summary } from './stats'
import type { Range } from './stats'
import { TITLE_H, pixelTitleSvg } from './history-art'
import { PX_PER_COL, RANGES_SHOWN, RANGES_STORED, RANGE_CHIPS, RANGE_WORDS, TABS, TAB_LABELS, cost, makeKit, plural } from './kit'
import type { HistoryData, HistoryKit, Tab } from './kit'
import { overviewScreen } from './overview'
import { PERIODS, activityScreen } from './activity'
import { breakdownScreen } from './breakdown'
import { privacyChip, runsScreen } from './runs'
import { clearScreen } from './clear'

type $ = EngineInterface

// Each file declares its own copy of an atom (same key, default and shape).
const history = atom({ plugin: 'agent-crew', key: 'history' } as const, [], { shape: 'history-2' })
const historyDays = atom({ plugin: 'agent-crew', key: 'historyDays' } as const, { days: [], seen: [] }, { shape: 'historyDays-1' })
const styles = atom({ plugin: 'agent-crew', key: 'styles' } as const, DEFAULT_STYLES, { shape: 'styles-1' })
const confirmClear = atom({ plugin: 'agent-crew', key: 'confirmClear' } as const, false)
const pages = atom({ plugin: 'agent-crew', key: 'pages' } as const, {}, { shape: 'pages-1' })
const taskPrivacy = atom({ plugin: 'agent-crew', key: 'taskPrivacy' } as const, 'off')

/** What the chip toasts on a change of level. */
const PRIVACY_TOASTS: Record<TaskPrivacy, string> = {
  off: 'Task text: full. Runs keep their whole task.',
  short: 'Task text: short. Runs keep the first 40 characters of their task.',
  hidden: 'Task text: hidden. Runs keep no task text. To erase text already kept, use Clear history.',
}

export const HISTORY_PANE = 'agent-crew-history'
export const TITLE_TEXT = 'Crew intelligence'
/** The fewest cells across the body the pane takes, by mode: less shows the "wider" hint. */
export const MIN_INNER: Record<Mode, number> = { cards: 52, list: 48, text: 44 }

/** The runs whose day is inside the range, newest first. */
export function entriesInRange(entries: readonly HistoryEntry[], range: Range, now: number): HistoryEntry[] {
  const sorted = [...entries].sort((a, b) => b.endedAt - a.endedAt)
  if (range === 'all') return sorted
  const d = new Date(now)
  const from = localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (range === '7d' ? 6 : 29)).getTime())

  return sorted.filter(run => localDay(run.endedAt || run.startedAt) >= from)
}

/** The History pane, drawn to fit (it never scrolls). */
export async function drawHistory($: $, e: RenderInput<'Pane'>) {
  const table = $.ui.resolve(e)
  const { Box, Text } = table
  const Svg = svgOf(table, e.surface)
  const mode: Mode = !Svg ? 'text' : e.surface === 'desktop' ? 'cards' : 'list'
  const K = SIZES[mode]
  const isText = mode === 'text'

  const entries = (await read($, history)) as HistoryEntry[]
  const rec = (await read($, historyDays)) as { days: DayTotals[]; seen: string[] }
  const allStyles = await read($, styles)
  const isConfirming = await read($, confirmClear)
  const pageMap = (await read($, pages)) as Record<string, number>
  const privacy = cleanPrivacy(await read($, taskPrivacy))
  const now = await $.clock.now()
  const page = (key: string): number => (typeof pageMap[key] === 'number' && Number.isFinite(pageMap[key]) ? pageMap[key]! : 0)
  const turn = async (key: string, to: number): Promise<void> => {
    const v = Number.isFinite(to) ? Math.max(0, Math.floor(to)) : 0
    if (page(key) === v && Object.hasOwn(pageMap, key)) return
    await update($, pages, p => ({ ...p, [key]: v }))
  }

  const range: Range = RANGES_STORED[page('history-range')] ?? '30d'
  const tab: Tab = TABS[page('history-tab')] ?? 'overview'
  const period = PERIODS[page('history-period')] ?? 'day'
  const allDays = Array.isArray(rec?.days) ? rec.days : []
  const days = inRange(allDays, range, now)
  const allEntries = Array.isArray(entries) ? entries : []
  const d: HistoryData = { range, days, allDays, entries: entriesInRange(allEntries, range, now), allEntries, sum: summary(days), styles: allStyles, privacy, now }
  const isEmpty = allEntries.length === 0 && allDays.length === 0

  // Minimized to a desktop widget: a glance only.
  if (e.props.placement === 'widget') {
    return (
      <Box flexDirection="column">
        <Text weight="semibold">Crew stats · {RANGE_WORDS[range]}</Text>
        <Text size="caption" tabular dimColor>
          {isEmpty ? 'No finished agents yet' : `${plural(d.sum.runs, 'run')} · ${d.sum.completed} finished · ${cost(d.sum.costUsd)}`}
        </Text>
      </Box>
    )
  }

  // ---- the pane's size ----
  const bodyCols = Number.isFinite(e.props.bodyColumns) && e.props.bodyColumns > 0 ? Math.floor(e.props.bodyColumns) : 80
  const rawRows = e.props.scroll?.bodyRows
  const bodyRows = typeof rawRows === 'number' && Number.isFinite(rawRows) && rawRows > 0 ? Math.floor(rawRows) : DEFAULT_ROWS
  const inner = bodyCols - 2 * K.padX
  const u = (units: number, cells = 0): Size => (isText ? { px: 0, cells: units + cells } : { px: units, cells })

  // ---- actions ----
  const toast = (text: string): void => {
    $.ui.toast(text)
  }
  const doExport = async (): Promise<void> => {
    if ((await read($, history)).length === 0) return toast('No runs to export yet.')
    try {
      toast(`Crew stats saved as CSV: ${await exportCsv($)}`)
    } catch {
      toast('Agent Crew could not write the CSV file.')
    }
  }
  const keep = () => update($, confirmClear, () => false)
  const clearNow = async (): Promise<void> => {
    await clearStats($)
    await update($, confirmClear, () => false)
    toast('Crew history cleared. XP, levels and unlocks are kept.')
  }

  const nextPrivacy = async (): Promise<void> => {
    const next = TASK_PRIVACY[(TASK_PRIVACY.indexOf(privacy) + 1) % TASK_PRIVACY.length]!
    await setPrivacy($, next)
    toast(PRIVACY_TOASTS[next])
  }
  const eraseTasks = async (): Promise<void> => {
    const count = await eraseTaskText($)
    await update($, confirmClear, () => false)
    toast(`Task text erased from ${plural(count, 'run')}. Runs, totals and XP are kept.`)
  }

  const kitFor = (rows: number): HistoryKit => makeKit(e, table, Svg, mode, inner, rows, page, turn)
  const base = kitFor(bodyRows)

  // ---- the header: the title; the range, Export and Clear; the tabs ----
  const title = Svg ? pixelTitleSvg(TITLE_TEXT) : undefined
  const titleText = `▚ ${TITLE_TEXT.toUpperCase()}`
  const titleCells = title ? Math.ceil(title.width / PX_PER_COL) : cellsOf(titleText)
  const isFull = !isEmpty && !isConfirming
  const actions = isFull
    ? [
        ...RANGES_SHOWN.map(r => ({ node: base.chip(`range-${r}`, RANGE_CHIPS[r], () => turn('history-range', RANGES_STORED.indexOf(r)), { active: r === range }), w: base.chipW(RANGE_CHIPS[r]) })),
        { node: base.chip('export', 'Export CSV', doExport, { icon: 'export' }), w: base.chipW('Export CSV', true) },
        { node: base.chip('clear-ask', 'Clear history', () => update($, confirmClear, () => true), { ghost: true, icon: 'trash' }), w: base.chipW('Clear history', true) },
      ]
    : []
  const linesA = actions.length > 0 ? besideLines(titleCells, actions.map(a => a.w), inner) : 1
  const heightA = isText ? linesA : linesA === 1 ? Math.max(TITLE_H, actions.length > 0 ? K.chip : 0) : TITLE_H + (linesA - 1) * K.chip
  const tabWidths = TABS.map(t => base.chipW(TAB_LABELS[t], true))
  const linesB = isFull ? wrapLines(tabWidths, inner) : 0
  const header: Size = base.stack(u(heightA), isFull ? u(linesB * K.chip) : undefined)
  const titleNode = title && Svg ? (
    <Svg key="title" source={title.source} width={title.width} height={title.height} alt={isConfirming ? `${TITLE_TEXT}: clear history` : TITLE_TEXT} />
  ) : (
    <Text key="title" weight="bold" maxLines={1} wrap="truncate-end">
      {titleText}
    </Text>
  )
  const headerNode = (
    <Box key="header" flexDirection="column" gap={1}>
      <Box key="header-top" flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" columnGap={1}>
        {titleNode}
        {actions.length > 0 ? (
          <Box key="actions" flexDirection="row" alignItems="center" flexWrap="wrap" columnGap={1}>
            {actions.map(a => a.node)}
          </Box>
        ) : null}
      </Box>
      {isFull ? (
        <Box key="tabs" flexDirection="row" alignItems="center" flexWrap="wrap" columnGap={1}>
          {TABS.map(t => base.chip(`tab-${t}`, TAB_LABELS[t], () => turn('history-tab', TABS.indexOf(t)), { active: t === tab, ghost: t !== tab, icon: t }))}
        </Box>
      ) : null}
    </Box>
  )
  const frame = (body: RenderNode) => (
    <Box flexDirection="column" gap={1} {...(Svg ? { backgroundColor: THEME.bg, paddingX: K.padX, paddingY: K.padY } : {})}>
      {headerNode}
      {body}
    </Box>
  )

  // ---- too small: a hint instead of a cramped pane ----
  const critterLook = lookOf(styleOf('Explore', allStyles))
  const hint = (why: 'wider' | 'taller') => {
    const head = why === 'wider' ? 'Make the pane a bit wider' : 'Make the pane a bit taller'
    const need = MIN_INNER[mode] + 2 * K.padX
    const more =
      why === 'taller'
        ? 'Crew stats need a few more rows to fit without scrolling.'
        : e.surface === 'mobile'
          ? `On a phone, turn it sideways: crew stats need about ${need} columns to fit without scrolling.`
          : `Crew stats need about ${need} columns to fit without scrolling.`
    const escape = isConfirming ? base.chip('clear-no', 'Keep it', keep, { active: true }) : null
    const critterCols = Svg ? Math.ceil(78 / PX_PER_COL) + 2 : 0
    const width = Math.max(8, inner - critterCols)
    const words = addSizes(u(K.text), u(linesOf(cellsOf(more), width) * K.text), escape ? u(K.chip) : u(0), { px: 0, cells: Svg ? (escape ? 2 : 1) : 0 })
    const isMore = Svg ? 2 * K.padY + Math.max(rowsOf(u(60)), rowsOf(words)) <= bodyRows : rowsOf(words) <= bodyRows
    const lines = (
      <Box key="hint-words" flexDirection="column" gap={Svg ? 1 : 0} flexShrink={1}>
        <Text weight="bold" color={base.textColor} maxLines={1} wrap="truncate-end">
          {isText ? `${lookEmoji(critterLook)} ${head}` : head}
        </Text>
        {isMore ? (
          <Text size="caption" color={base.dim} dimColor={!Svg}>
            {more}
          </Text>
        ) : null}
        {escape}
      </Box>
    )
    if (!Svg || !isMore) return lines

    return (
      <Box key="hint" flexDirection="row" alignItems="center" gap={2} backgroundColor={THEME.bg} paddingX={K.padX} paddingY={K.padY}>
        <Svg source={lookSvg(critterLook, 'waiting', 3, { accent: styleOf('Explore', allStyles).color })} width={78} height={60} alt="Explorer critter" />
        {lines}
      </Box>
    )
  }
  if (inner < MIN_INNER[mode]) return hint('wider')

  const budget = bodyRows - (2 * K.padY + rowsOf(header) + 1 + K.spare)
  if (budget < 2) return hint('taller')
  const kit = kitFor(budget)

  // ---- the body ----
  let body: RenderNode | undefined
  if (isEmpty) body = emptyState(kit, critterLook, styleOf('Explore', allStyles).color, privacyChip(kit, d, nextPrivacy))
  else if (isConfirming) body = clearScreen(kit, d, { exportFirst: doExport, eraseTasks, yes: clearNow, keep })
  else if (d.entries.length === 0 && d.sum.runs === 0 && tab !== 'activity') body = rangeEmpty(kit, d, () => turn('history-range', RANGES_STORED.indexOf('all')))
  else if (tab === 'overview') body = overviewScreen(kit, d)
  else if (tab === 'activity') body = activityScreen(kit, d, period)
  else if (tab === 'runs') body = runsScreen(kit, d, nextPrivacy)
  else body = breakdownScreen(kit, d, tab)
  if (!body) return hint('taller')

  return frame(body)
}

/** No runs at all yet: a waiting critter, a friendly line and the task-text chip (when it fits). */
function emptyState(kit: HistoryKit, look: ReturnType<typeof lookOf>, accent: string, chip: RenderNode): RenderNode | undefined {
  const { Box, Text } = kit.el
  const { Svg, K, u } = kit
  const head = 'No crew stats yet'
  const line = 'No finished agents yet. Each agent lands here when it ends, and stays across sessions.'
  const critterCols = Svg ? Math.ceil(78 / PX_PER_COL) + 2 : 0
  const plain = addSizes(u(K.text), u(linesOf(cellsOf(line), kit.columns - critterCols) * K.text), { px: 0, cells: Svg ? 1 : 0 })
  const sizeOf = (words: Size): Size => (Svg ? (rowsOf(u(60)) > rowsOf(words) ? u(60) : words) : words)
  const withChip = addSizes(plain, u(K.chip), { px: 0, cells: Svg ? 1 : 0 })
  const isChip = kit.fits(sizeOf(withChip))
  if (!isChip && !kit.fits(sizeOf(plain))) return kit.fits(u(K.text)) ? <Text key="empty">{line}</Text> : undefined
  const text = (
    <Box key="empty-words" flexDirection="column" gap={Svg ? 1 : 0} flexShrink={1}>
      <Text weight="bold" color={kit.textColor} maxLines={1} wrap="truncate-end">
        {Svg ? head : `${lookEmoji(look)} ${head}`}
      </Text>
      <Text size="caption" color={kit.dim} dimColor={!Svg}>
        {line}
      </Text>
      {isChip ? (
        <Box key="empty-actions" flexDirection="row" columnGap={1}>
          {chip}
        </Box>
      ) : null}
    </Box>
  )
  if (!Svg) return text

  return (
    <Box key="empty" flexDirection="row" alignItems="center" gap={2}>
      <Svg source={lookSvg(look, 'waiting', 3, { accent })} width={78} height={60} alt="A critter waiting for its first run" />
      {text}
    </Box>
  )
}

/** Runs are kept, but none in this range: say so and offer all time. */
function rangeEmpty(kit: HistoryKit, d: HistoryData, showAll: () => unknown): RenderNode {
  const { Box, Text } = kit.el

  return (
    <Box key="range-empty" flexDirection="column" gap={1}>
      <Text size="caption" color={kit.textColor} maxLines={2}>
        No runs in the {RANGE_WORDS[d.range]}. {plural(d.allEntries.length, 'run')} kept from before.
      </Text>
      <Box key="range-empty-actions" flexDirection="row" columnGap={1}>
        {kit.chip('range-empty-all', 'Show all time', showAll, { primary: true })}
      </Box>
    </Box>
  )
}
