// The Overview screen: KPI tiles (finished tasks, completion rate, tokens,
// reported cost, cost per finished task, cache use, average time), where runs
// stop (the roles and models that don't finish most, failed vs stopped) and
// the latest runs, as many of each as fit the pane.

import type { RenderNode } from 'claude-code'
import { formatElapsed, formatTokens, modelColor, styleOf } from '../roles'
import { THEME } from '../ui-art'
import { failurePatterns } from './stats'
import type { FailurePatterns } from './stats'
import { COST, DONE, FAILURE_TWO_W, GOOD, KPI_H, KPI_MIN_W, KPI_SHORT_H, failureHeight, failureSvg, kpiTileSvg } from './history-art'
import type { KpiOpts, StopLine } from './history-art'
import { PX_PER_COL, RANGE_WORDS, cost, modelName, pct, plural, runRow, statusWord } from './kit'
import type { HistoryData, HistoryKit } from './kit'
import type { Size } from '../room/fit'

/** The KPI tiles, in order; the first four are kept when only a few fit. */
export function kpis(d: HistoryData): KpiOpts[] {
  const s = d.sum

  return [
    { label: 'Finished tasks', value: String(s.completed), sub: `of ${plural(s.runs, 'run')}`, icon: 'check', color: DONE },
    { label: 'Completion rate', value: pct(s.completionRate), sub: s.failed > 0 ? `${s.failed} didn't finish` : 'every run finished', meter: s.completionRate, icon: 'chart', color: GOOD },
    { label: 'Reported cost', value: cost(s.costUsd), sub: 'as the models report it', icon: 'coin', color: COST },
    { label: 'Cost per task', value: s.completed > 0 ? cost(s.costPerCompleted) : '-', sub: 'per finished task', icon: 'coin', color: COST },
    { label: 'Tokens', value: formatTokens(s.tokens), sub: `${formatTokens(s.tokensIn)} in · ${formatTokens(s.tokensOut)} out`, icon: 'token', color: '#8DBBFF' },
    { label: 'Cache use', value: pct(s.cacheRate), sub: `${formatTokens(s.cacheRead)} of input from cache`, meter: s.cacheRate, icon: 'bolt', color: '#CFA6FF' },
    { label: 'Avg time', value: s.runs > 0 ? formatElapsed(s.avgDurationMs) : '-', sub: 'per run', icon: 'clock', color: THEME.glow },
  ]
}

/** The terminal's KPI lines. */
export function kpiLines(d: HistoryData): string[] {
  const s = d.sum

  return [
    `✓ ${s.completed} finished of ${plural(s.runs, 'run')} · ${pct(s.completionRate)} completion`,
    `$ ${cost(s.costUsd)} reported cost · ${s.completed > 0 ? cost(s.costPerCompleted) : '-'} per finished task`,
    `◆ ${formatTokens(s.tokens)} tokens · ${pct(s.cacheRate)} of input from cache`,
    `⏱ ${s.runs > 0 ? formatElapsed(s.avgDurationMs) : '-'} average per run`,
  ]
}

/** "2 failed · 1 stopped". */
export const statusLine = (f: FailurePatterns): string => f.byStatus.map(b => `${b.count} ${statusWord(b.status)}`).join(' · ')

type Plan = { tiles: number; isShort: boolean; perRow: number; tileCols: number; failLines: number; isFail: boolean; latest: number }

export function overviewScreen(kit: HistoryKit, d: HistoryData): RenderNode | undefined {
  const { Box, Text } = kit.el
  const { Svg, K, u, stack } = kit
  const f = failurePatterns(d.entries)
  const roleLines: StopLine[] = f.byRole.map(r => {
    const st = styleOf(r.key, d.styles)

    return { name: st.label, failed: r.failed, runs: r.runs, rate: r.rate, color: st.color }
  })
  const modelLines: StopLine[] = f.byModel.map(r => ({ name: modelName(r.key), failed: r.failed, runs: r.runs, rate: r.rate, color: modelColor(r.key) }))
  const isTwo = kit.wpx >= FAILURE_TWO_W
  const maxFail = f.total === 0 ? 0 : isTwo ? Math.min(3, Math.max(roleLines.length, modelLines.length)) : Math.min(4, roleLines.length + modelLines.length)
  const tiles = kpis(d)
  const latestMax = Math.min(3, d.entries.length)
  const latestSize = (k: number): Size | undefined => (k > 0 ? stack(u(K.text), kit.isText ? u(k) : u(k * 2 * K.text)) : undefined)

  // ---- the plan: the richest that fits (the tiles first, then where runs stop, then the latest runs) ----
  let plan: Plan | undefined
  if (kit.isText) {
    const failSize = (lines: number): Size => u(1 + Math.max(1, lines))
    const options: Plan[] = []
    for (const tilesN of [4, 2]) {
      for (const isFail of [true, false]) {
        for (let fl = isFail ? Math.max(1, Math.min(2, maxFail)) : 0; fl >= (isFail ? 1 : 0); fl -= 1) {
          for (let k = latestMax; k >= 0; k -= 1) options.push({ tiles: tilesN, isShort: false, perRow: 1, tileCols: 0, failLines: fl, isFail, latest: k })
        }
      }
    }
    plan = options.find(p => kit.fits(stack(u(p.tiles), p.isFail ? failSize(f.total === 0 ? 0 : p.failLines) : undefined, latestSize(p.latest))))
  } else {
    const tileMinCols = Math.ceil(KPI_MIN_W / PX_PER_COL)
    const most = Math.max(1, Math.floor((kit.columns + 1) / (tileMinCols + 1)))
    const grid = (count: number): { count: number; perRow: number; tileCols: number; lines: number } => {
      // Seven tiles go 7, or 4 + 3; in fewer columns six (Avg time left out) keep the rows even.
      if (count === 7 && most < 4) count = 6
      const perRow = most >= count ? count : count === 7 && most >= 4 ? 4 : Math.min(most, count)
      const tileCols = Math.floor((kit.columns - (perRow - 1)) / perRow)

      return { count, perRow, tileCols, lines: Math.ceil(count / perRow) }
    }
    const options: Plan[] = []
    const variants: [number, boolean][] = [
      [7, false],
      [7, true],
      [4, true],
    ]
    // Where runs stop is worth more than tall tiles; the latest runs come last.
    for (const isFail of [true, false]) {
      for (const [count, isShort] of variants) {
        const g = grid(count)
        const failOpts = isFail ? (maxFail === 0 ? [0] : Array.from({ length: maxFail }, (_, i) => maxFail - i)) : [0]
        for (const fl of failOpts) {
          for (let k = latestMax; k >= 0; k -= 1) options.push({ tiles: g.count, isShort, perRow: g.perRow, tileCols: g.tileCols, failLines: fl, isFail, latest: k })
        }
      }
    }
    const sizeOf = (p: Plan): Size =>
      stack(u(Math.ceil(p.tiles / p.perRow) * (p.isShort ? KPI_SHORT_H : KPI_H)), p.isFail ? u(failureHeight(f.total === 0 ? 0 : p.failLines)) : undefined, latestSize(p.latest))
    plan = options.find(p => kit.fits(sizeOf(p)))
  }
  if (!plan) return undefined

  // ---- the drawing ----
  const sections: RenderNode[] = []
  if (!Svg) {
    sections.push(
      <Box key="ov-kpis" flexDirection="column">
        {kpiLines(d)
          .slice(0, plan.tiles)
          .map((line, i) => (
            <Text key={`ov-kpi-${i}`} maxLines={1} wrap="truncate-end" weight={i === 0 ? 'bold' : undefined}>
              {line}
            </Text>
          ))}
      </Box>,
    )
    if (plan.isFail) {
      const list = (lines: StopLine[]): string => lines.slice(0, 3).map(l => `${l.name} ${l.failed}/${l.runs}`).join(' · ') || 'none'
      sections.push(
        <Box key="ov-fail" flexDirection="column">
          <Text weight="bold" dimColor maxLines={1} wrap="truncate-end">
            WHERE RUNS STOP{f.total > 0 ? ` · ${statusLine(f)}` : ''}
          </Text>
          {f.total === 0 ? (
            <Text key="ov-fail-clear" maxLines={1} wrap="truncate-end">
              ✓ Every run in this range finished. Clean sheet!
            </Text>
          ) : (
            [
              <Text key="ov-fail-roles" maxLines={1} wrap="truncate-end">
                Roles: {list(roleLines)}
              </Text>,
              plan.failLines >= 2 ? (
                <Text key="ov-fail-models" maxLines={1} wrap="truncate-end">
                  Models: {list(modelLines)}
                </Text>
              ) : null,
            ]
          )}
        </Box>,
      )
    }
  } else {
    const shown = tiles.slice(0, plan.tiles)
    const tileW = plan.tileCols * PX_PER_COL
    const lines: KpiOpts[][] = []
    for (let i = 0; i < shown.length; i += plan.perRow) lines.push(shown.slice(i, i + plan.perRow))
    sections.push(
      <Box key="ov-kpis" flexDirection="column">
        {lines.map((line, r) => (
          <Box key={`ov-kpi-row-${r}`} flexDirection="row" columnGap={1}>
            {line.map(t => {
              const art = kpiTileSvg({ ...t, width: tileW, short: plan!.isShort })

              return <Svg key={`ov-kpi-${t.label}`} source={art.source} width={art.width} height={art.height} alt={`${t.label}: ${t.value}${t.sub ? `, ${t.sub}` : ''}`} />
            })}
          </Box>
        ))}
      </Box>,
    )
    if (plan.isFail) {
      const art = failureSvg({ width: kit.wpx, total: f.total, statusLine: statusLine(f), roles: roleLines, models: modelLines, lines: plan.failLines })
      const alt =
        f.total === 0
          ? 'Where runs stop: every run in this range finished.'
          : `Where runs stop: ${statusLine(f)}. Roles: ${roleLines.map(l => `${l.name} ${l.failed} of ${l.runs}`).join(', ') || 'none'}. Models: ${modelLines.map(l => `${l.name} ${l.failed} of ${l.runs}`).join(', ') || 'none'}.`
      sections.push(<Svg key="ov-fail" source={art.source} width={art.width} height={art.height} alt={alt} />)
    }
  }
  if (plan.latest > 0) {
    sections.push(
      <Box key="ov-latest" flexDirection="column">
        {kit.title('ov-latest-title', 'Latest runs', d.range === 'all' ? `${plural(d.entries.length, 'run')} kept` : `${plural(d.entries.length, 'run')} in the ${RANGE_WORDS[d.range]}`)}
        {d.entries.slice(0, plan.latest).map((run, i) => runRow(kit, run, d.styles, i % 2 === 0, d.privacy))}
      </Box>,
    )
  }

  return (
    <Box key="overview" flexDirection="column" gap={1}>
      {sections}
    </Box>
  )
}
