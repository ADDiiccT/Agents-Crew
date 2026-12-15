// What every History screen draws with: the surface's elements and sizes, a
// chip, a small title, a pager, the run row, and the data the screens share.
// No atoms here: the pane (pane.tsx) reads them and hands screens a kit.

import type { ElementTable, RenderInput, RenderNode, UiPressArgument } from 'claude-code'
import type { DayTotals, HistoryEntry, RoleStyle, TaskPrivacy } from '../../types'
import { formatCost, formatElapsed, formatTokens, modelColor, prettyModel, styleOf } from '../roles'
import { THEME } from '../ui-art'
import { SIZES, addSizes, cellsOf, rowsOf } from '../room/fit'
import type { Mode, Size, SvgElement } from '../room/fit'
import { PX_PER_COL } from '../room/goals'
import { taskText } from './stats'
import type { Range, Summary } from './stats'
import { BAD, GOOD, STOPPED, iconSvg } from './history-art'
import type { IconId } from './history-art'

export { PX_PER_COL }

/** The pane's tabs, in the order drawn. */
export const TABS = ['overview', 'activity', 'models', 'roles', 'projects', 'runs'] as const
export type Tab = (typeof TABS)[number]
export const TAB_LABELS: Record<Tab, string> = { overview: 'Overview', activity: 'Activity', models: 'Models', roles: 'Roles', projects: 'Projects', runs: 'Runs' }
/** The ranges, as stored (index 0, the default, is 30 days) and as drawn. */
export const RANGES_STORED: Range[] = ['30d', '7d', 'all']
export const RANGES_SHOWN: Range[] = ['7d', '30d', 'all']
export const RANGE_CHIPS: Record<Range, string> = { '7d': '7d', '30d': '30d', all: 'All' }
export const RANGE_WORDS: Record<Range, string> = { '7d': 'last 7 days', '30d': 'last 30 days', all: 'all time' }

/** The data the screens draw from: the range's days and runs, and everything kept. */
export type HistoryData = {
  range: Range
  /** Days in the range, and every day kept. */
  days: DayTotals[]
  allDays: DayTotals[]
  /** Runs in the range (newest first), and every run kept. */
  entries: HistoryEntry[]
  allEntries: HistoryEntry[]
  sum: Summary
  styles: Record<string, RoleStyle>
  /** How much task text runs show. */
  privacy: TaskPrivacy
  now: number
}

export type ChipOpts = { active?: boolean; primary?: boolean; ghost?: boolean; dim?: boolean; danger?: boolean; icon?: IconId; text?: string }

/** A screen's kit: the surface, its size, the pieces and the pages. */
export type HistoryKit = {
  e: RenderInput<'Pane'>
  el: ElementTable
  Svg: SvgElement | undefined
  mode: Mode
  K: (typeof SIZES)[Mode]
  isText: boolean
  /** Cells across the body; the px they take on Svg surfaces (the art's widths). */
  columns: number
  wpx: number
  /** Rows the body may take, as rowsOf counts them: never more. */
  rows: number
  /** A height in this mode's units (px, or the terminal's rows) and cells of spacing. */
  u: (units: number, cells?: number) => Size
  /** Parts stacked in a column with a cell of gap between them. */
  stack: (...parts: (Size | undefined)[]) => Size
  fits: (s: Size) => boolean
  dim: string | undefined
  textColor: string | undefined
  chipW: (text: string, icon?: boolean) => number
  chip: (key: string, label: string, onPress: (press: UiPressArgument) => unknown, o?: ChipOpts) => RenderNode
  title: (key: string, text: string, right?: string) => RenderNode
  pagerW: (count: number) => number
  pager: (id: string, page: number, count: number) => RenderNode
  /** A list's stored page (0 when none: clamp it). */
  page: (key: string) => number
  turn: (key: string, page: number) => unknown
}

/** Builds the kit for a body `columns` × `rows`. */
export function makeKit(
  e: RenderInput<'Pane'>,
  el: ElementTable,
  Svg: SvgElement | undefined,
  mode: Mode,
  columns: number,
  rows: number,
  page: (key: string) => number,
  turn: (key: string, page: number) => unknown,
): HistoryKit {
  const { Box, Text, Button } = el
  const K = SIZES[mode]
  const isText = mode === 'text'
  const cards = mode === 'cards'
  const u = (units: number, cells = 0): Size => (isText ? { px: 0, cells: units + cells } : { px: units, cells })
  const stack = (...parts: (Size | undefined)[]): Size => {
    const list = parts.filter((s): s is Size => !!s)

    return addSizes(...list, { px: 0, cells: Math.max(0, list.length - 1) })
  }
  const dim = Svg ? THEME.textDim : undefined
  const textColor = Svg ? THEME.text : undefined
  const chipW = (text: string, icon = false): number => cellsOf(text) + K.chipPad + (cards && icon ? 3 : 0)
  const chip = (key: string, label: string, onPress: (press: UiPressArgument) => unknown, o: ChipOpts = {}) => {
    const shown = o.text ?? label
    if (!cards) {
      const isPrimary = o.primary || o.danger || (isText && o.active)

      return <Button key={key} label={shown} variant={isPrimary ? 'primary' : undefined} plain={isPrimary ? undefined : true} dimColor={o.dim} onPress={onPress} />
    }
    const bg = o.danger ? '#5A1E2A' : o.primary ? THEME.accent : o.active ? THEME.panelHi : o.ghost ? undefined : THEME.panel
    const fg = o.danger ? '#FFD0D6' : o.primary ? THEME.bg : o.active ? THEME.glow : o.dim ? THEME.line : o.ghost ? THEME.textDim : THEME.text

    return (
      <Button key={key} label={label} plain onPress={onPress}>
        <Box flexDirection="row" alignItems="center" paddingX={1} {...(bg ? { backgroundColor: bg } : {})}>
          {o.icon && Svg ? <Svg source={iconSvg(o.icon, 12, fg)} width={12} height={12} alt={`${shown} icon`} /> : null}
          <Text size="caption" weight={o.primary || o.active || o.danger ? 'bold' : 'semibold'} color={fg}>
            {o.icon ? ` ${shown}` : shown}
          </Text>
        </Box>
      </Button>
    )
  }
  const title = (key: string, text: string, right?: string) => (
    <Text key={key} size="caption" weight="bold" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
      {text.toUpperCase()}
      {right ? <Text weight="semibold">{`  ${right}`}</Text> : null}
    </Text>
  )
  const pagerW = (count: number): number => 2 * chipW('◀') + cellsOf(`${count} / ${count}`) + 2
  const pager = (id: string, at: number, count: number) => (
    <Box key={`${id}-pager`} flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
      {chip(`${id}-prev`, '◀', () => (at > 0 ? turn(`history-${id}`, at - 1) : undefined), { dim: at <= 0, ghost: true })}
      <Text size="caption" tabular color={dim} dimColor={!Svg}>
        {at + 1} / {count}
      </Text>
      {chip(`${id}-next`, '▶', () => (at < count - 1 ? turn(`history-${id}`, at + 1) : undefined), { dim: at >= count - 1, ghost: true })}
    </Box>
  )

  return {
    e, el, Svg, mode, K, isText, columns, wpx: columns * PX_PER_COL, rows, u, stack, fits: s => rowsOf(s) <= rows, dim, textColor, chipW, chip, title, pagerW, pager, page, turn,
  }
}

// ---------------------------------------------------------------- small words

export const pct = (v: number): string => `${Math.round((Number.isFinite(v) ? v : 0) * 100)}%`
/** A cost: '$0.00' for none, '<$0.01' for a little. */
export const cost = (usd: number): string => (!(usd > 0) ? '$0.00' : formatCost(usd))
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`

/** Dec 14, 10:05. */
export function formatWhen(ms: number): string {
  try {
    return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
  }
}

/** A model's name; a blank or unknown one says so. */
export const modelName = (key: string): string => (!key || key === 'unknown' ? 'Unknown model' : prettyModel(key))
/** A project's name: runs from before projects were kept say so. */
export const projectLabel = (key: string): string => (!key || key === 'unknown' ? 'Unknown (older runs)' : key)
/** How a run that didn't finish ended, in words. */
export const STATUS_WORDS: Record<string, string> = { failed: 'failed', killed: 'stopped', pending: 'never started', running: 'cut off', waiting: 'cut off', idle: 'cut off' }
export const statusWord = (s: string): string => (Object.hasOwn(STATUS_WORDS, s) ? STATUS_WORDS[s]! : s)

/** A run's mark: ✓ finished, ✗ failed or stopped. */
export const runMark = (status: string): { mark: string; color: string } =>
  status === 'completed' ? { mark: '✓', color: GOOD } : status === 'killed' ? { mark: '✗', color: STOPPED } : { mark: '✗', color: BAD }

/** A run's line of numbers: tokens, cost, time, when. */
export const runNumbers = (run: HistoryEntry): string =>
  `${formatTokens(run.tokensIn + run.tokensOut)} tokens · ${cost(run.costUsd)} · ${formatElapsed(run.endedAt - run.startedAt)} · ${formatWhen(run.endedAt)}`

/** The task-text chip's words, by level. */
export const PRIVACY_CHIPS: Record<TaskPrivacy, string> = { off: 'Task text: full', short: 'Task text: short', hidden: 'Task text: hidden' }

/** What a run row says it did, at the level: 'task hidden' when hidden, '' when it kept none. */
export const taskShown = (run: HistoryEntry, level: TaskPrivacy): string => (level === 'hidden' ? 'task hidden' : taskText(run.description, level))

/** The height a run row takes: two lines (one in the terminal). */
export const runRowSize = (kit: HistoryKit): Size => (kit.isText ? kit.u(1) : kit.u(2 * kit.K.text))

/**
 * One run: ✓ or ✗, its name in its role's color and what it did; under it
 * the model, tokens, cost, time and when. The terminal: all on one line.
 */
export function runRow(kit: HistoryKit, run: HistoryEntry, styles: Record<string, RoleStyle>, isZebra: boolean, level: TaskPrivacy = 'off'): RenderNode {
  const { Box, Text } = kit.el
  const task = taskShown(run, level)
  const style = styleOf(run.role, styles)
  const m = runMark(run.status)
  const markColor = kit.Svg ? m.color : undefined
  const model = run.model ? prettyModel(run.model) : ''
  const mColor = modelColor(run.model) ?? style.color
  if (kit.isText) {
    return (
      <Box key={`h-${run.id}`} flexDirection="row">
        <Text maxLines={1} wrap="truncate-end">
          <Text color={m.color}>{m.mark}</Text> <Text weight="semibold" color={style.color}>{run.name}</Text>
          <Text dimColor>
            {model ? ` · ${model}` : ''} · {runNumbers(run)}
            {task ? ` · ${task}` : ''}
          </Text>
        </Text>
      </Box>
    )
  }

  return (
    <Box key={`h-${run.id}`} flexDirection="column" paddingX={1} {...(isZebra ? { backgroundColor: THEME.panel } : {})}>
      <Text size="caption" maxLines={1} wrap="truncate-end" color={kit.textColor}>
        <Text weight="bold" color={markColor}>{m.mark}</Text> <Text weight="semibold" color={style.color}>{run.name}</Text>
        <Text color={kit.dim}>{task ? ` · ${task}` : ''}</Text>
      </Text>
      <Text size="caption" tabular maxLines={1} wrap="truncate-end" color={kit.dim}>
        {model ? <Text color={mColor}>◆ {model} · </Text> : null}
        {run.status === 'completed' ? '' : `${statusWord(run.status)} · `}
        {runNumbers(run)}
      </Text>
    </Box>
  )
}

/** Rows a list may show under a header line, at `each` a row: the most that fit (0 when none). */
export function rowsThatFit(kit: HistoryKit, header: Size, each: Size, max: number): number {
  let best = 0
  for (let r = 1; r <= max; r += 1) {
    const list = addSizes(...Array.from({ length: r }, () => each))
    if (!kit.fits(kit.stack(header, list))) break
    best = r
  }

  return best
}
