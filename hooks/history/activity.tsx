// The Activity screen: runs per day, week or month as stacked pixel bars
// (finished, didn't finish) with the reported cost as a stepped gold line,
// and the window's totals. Day shows 14 buckets, Week and Month 12 (fewer
// when the pane is narrow). The terminal draws a bar per line.

import type { RenderNode } from 'claude-code'
import { activity } from './stats'
import type { ActivityBucket, Period } from './stats'
import { CHART_AXES_W, CHART_MAX_H, CHART_MIN_H, CHART_SLOT_MIN, activityChartSvg } from './history-art'
import { cost, plural } from './kit'
import type { HistoryData, HistoryKit } from './kit'
import { PX_PER_ROW, cellsOf, rowsOf } from '../room/fit'

export const PERIODS: Period[] = ['day', 'week', 'month']
export const PERIOD_LABELS: Record<Period, string> = { day: 'Day', week: 'Week', month: 'Month' }
/** Buckets shown by period, at most. */
export const PERIOD_COUNTS: Record<Period, number> = { day: 14, week: 12, month: 12 }
const PERIOD_WORDS: Record<Period, string> = { day: 'days', week: 'weeks', month: 'months' }

/** A bucket's label on the chart: a day as 'Mo 9', a week or month as stats.ts gives it. */
export const chartLabel = (b: ActivityBucket, period: Period): string => (period === 'day' ? `${b.label.slice(0, 2)} ${Number(b.key.slice(8, 10))}` : b.label)

export function activityScreen(kit: HistoryKit, d: HistoryData, period: Period): RenderNode | undefined {
  const { Box, Text } = kit.el
  const { Svg, K, u, stack } = kit
  // As many buckets as the width holds (bars of CHART_SLOT_MIN px; the terminal a line each).
  const most = Svg ? Math.floor((kit.wpx - CHART_AXES_W) / CHART_SLOT_MIN) : PERIOD_COUNTS[period]
  const count = Math.min(PERIOD_COUNTS[period], most)
  if (count < 4) return undefined
  const buckets = activity(d.allDays, period, count, d.now)
  const runs = buckets.reduce((n, b) => n + b.runs, 0)
  const done = buckets.reduce((n, b) => n + b.completed, 0)
  const spent = buckets.reduce((n, b) => n + b.costUsd, 0)
  const totals = `Last ${count} ${PERIOD_WORDS[period]}: ${plural(runs, 'run')} · ${done} finished · ${cost(spent)}`

  // The switcher and the totals beside it, or under it when they don't fit.
  const chipsW = PERIODS.reduce((n, p, i) => n + (i > 0 ? 1 : 0) + kit.chipW(PERIOD_LABELS[p]), 0)
  const isBeside = chipsW + 2 + cellsOf(totals) <= kit.columns
  const control = isBeside ? u(K.chip) : u(K.chip + K.text)
  const controlRow = (
    <Box key="act-control" flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" columnGap={2}>
      <Box key="act-periods" flexDirection="row" alignItems="center" columnGap={1}>
        {PERIODS.map(p => kit.chip(`period-${p}`, PERIOD_LABELS[p], () => kit.turn('history-period', PERIODS.indexOf(p)), { active: p === period }))}
      </Box>
      <Text key="act-totals" size="caption" tabular color={kit.dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
        {totals}
      </Text>
    </Box>
  )

  // ---- the terminal: a line per bucket, the latest at the bottom ----
  if (!Svg) {
    const room = kit.rows - (rowsOf(control) + 1)
    const lines = Math.min(buckets.length, room)
    if (lines < 3) return undefined
    const shown = buckets.slice(buckets.length - lines)
    const maxRuns = Math.max(1, ...shown.map(b => b.runs))
    const width = Math.max(6, Math.min(20, kit.columns - 40))
    const labelW = Math.max(...shown.map(b => cellsOf(chartLabel(b, period))))

    return (
      <Box key="activity" flexDirection="column" gap={1}>
        {controlRow}
        <Box key="act-lines" flexDirection="column">
          {shown.map(b => {
            const doneN = Math.round((b.completed / maxRuns) * width)
            const badN = b.failed > 0 ? Math.max(1, Math.round((b.failed / maxRuns) * width)) : 0
            const label = chartLabel(b, period)

            return (
              <Text key={`act-${b.key}`} maxLines={1} wrap="truncate-end">
                <Text dimColor>{label.padEnd(labelW + 1)}</Text>
                <Text color="#4CC9FF">{'█'.repeat(doneN)}</Text>
                <Text color="#FF5A6E">{'▒'.repeat(badN)}</Text>
                <Text dimColor>{`${' '.repeat(Math.max(0, width - doneN - badN))} ${plural(b.runs, 'run')}${b.failed > 0 ? ` (${b.failed} didn't finish)` : ''} · ${cost(b.costUsd)}`}</Text>
              </Text>
            )
          })}
        </Box>
      </Box>
    )
  }

  // ---- Svg surfaces: the chart, as tall as the rows left allow ----
  const leftRows = kit.rows - rowsOf(control) - 1
  const height = Math.min(CHART_MAX_H, leftRows * PX_PER_ROW)
  if (height < CHART_MIN_H || !kit.fits(stack(control, u(height)))) return undefined
  const art = activityChartSvg({
    buckets: buckets.map(b => ({ key: b.key, label: chartLabel(b, period), completed: b.completed, failed: b.failed, costUsd: b.costUsd })),
    width: kit.wpx,
    height,
    current: buckets[buckets.length - 1]?.key,
  })
  const alt = `Runs per ${period}, last ${count}: ${buckets.map(b => `${chartLabel(b, period)} ${b.runs} (${b.failed} didn't finish, ${cost(b.costUsd)})`).join('; ')}.`

  return (
    <Box key="activity" flexDirection="column" gap={1}>
      {controlRow}
      <Svg key="act-chart" source={art.source} width={art.width} height={art.height} alt={alt} />
    </Box>
  )
}
