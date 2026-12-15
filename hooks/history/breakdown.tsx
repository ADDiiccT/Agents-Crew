// The Models, Roles and Projects screens: one row per model, role or project
// (cost first): its icon (a role's critter), runs and completion, a bar of
// its share of the cost, and as many numbers as the width holds (cost, cost
// per finished task, tokens, cache share, average time). Paged to fit.

import type { RenderNode } from 'claude-code'
import { lookEmoji, lookSvg } from '../art'
import { lookOf } from '../looks'
import { formatElapsed, formatTokens, modelColor, styleOf } from '../roles'
import { THEME } from '../ui-art'
import { byModel, byProject, byRole } from './stats'
import type { Breakdown } from './stats'
import { COST, ROW_H, statRowSvg } from './history-art'
import type { Metric, RowIcon } from './history-art'
import { RANGE_WORDS, cost, modelName, pct, plural, projectLabel, rowsThatFit } from './kit'
import type { HistoryData, HistoryKit } from './kit'

export type Which = 'models' | 'roles' | 'projects'
const TITLES: Record<Which, string> = { models: 'By model', roles: 'By role', projects: 'By project' }

type Row = { key: string; name: string; color: string; icon: RowIcon; emoji: string; b: Breakdown }

/** The rows of a breakdown, named and colored. */
export function breakdownRows(which: Which, d: HistoryData): Row[] {
  const list = which === 'models' ? byModel(d.days) : which === 'roles' ? byRole(d.days) : byProject(d.days)

  return list.map(b => {
    if (which === 'models') return { key: b.key, name: modelName(b.key), color: modelColor(b.key) ?? THEME.accent, icon: { kind: 'icon', icon: 'models' }, emoji: '◆', b }
    if (which === 'roles') {
      const st = styleOf(b.key, d.styles)
      const look = lookOf(st)

      return { key: b.key, name: st.label, color: st.color, icon: { kind: 'critter', svg: lookSvg(look, 'working', 2, { accent: st.color, bare: true }) }, emoji: lookEmoji(look), b }
    }

    return { key: b.key, name: projectLabel(b.key), color: THEME.glow, icon: { kind: 'icon', icon: 'projects' }, emoji: '▤', b }
  })
}

/** A row's numbers, in the order they drop as the width shrinks. */
export const rowMetrics = (b: Breakdown): Metric[] => [
  { label: 'Cost', value: cost(b.costUsd), color: COST },
  { label: 'Per task', value: b.completed > 0 ? cost(b.costPerCompleted) : '-' },
  { label: 'Tokens', value: formatTokens(b.tokens) },
  { label: 'Cache share', value: pct(b.cacheRate) },
  { label: 'Avg time', value: formatElapsed(b.avgDurationMs) },
]
export const rowSub = (b: Breakdown): string => `${plural(b.runs, 'run')} · ${pct(b.completionRate)} finished`

export function breakdownScreen(kit: HistoryKit, d: HistoryData, which: Which): RenderNode | undefined {
  const { Box, Text } = kit.el
  const { Svg, K, u } = kit
  const rows = breakdownRows(which, d)
  const heading = `${TITLES[which]} · ${RANGE_WORDS[d.range]}`
  if (rows.length === 0) {
    return (
      <Box key={`bd-${which}`} flexDirection="column" gap={1}>
        {kit.title(`bd-${which}-title`, heading)}
        <Text key={`bd-${which}-none`} size="caption" color={kit.dim} dimColor={!Svg}>
          No runs in the {RANGE_WORDS[d.range]} yet. Try a longer range.
        </Text>
      </Box>
    )
  }

  // The header line holds the title and the pager; then as many rows as fit.
  const header = u(K.chip)
  const each = Svg ? u(ROW_H) : u(1)
  const perPage = rowsThatFit(kit, header, each, rows.length)
  if (perPage < 1) return undefined
  const pages = Math.ceil(rows.length / perPage)
  const page = Math.min(pages - 1, Math.max(0, kit.page(`history-${which}`)))
  const shown = rows.slice(page * perPage, page * perPage + perPage)
  const maxCost = Math.max(0, ...rows.map(r => r.b.costUsd))
  const maxRuns = Math.max(1, ...rows.map(r => r.b.runs))
  const share = (r: Row): number => (maxCost > 0 ? r.b.costUsd / maxCost : r.b.runs / maxRuns)
  const head = (
    <Box key={`bd-${which}-head`} flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
      {kit.title(`bd-${which}-title`, heading, plural(rows.length, which === 'models' ? 'model' : which === 'roles' ? 'role' : 'project'))}
      {pages > 1 ? kit.pager(which, page, pages) : null}
    </Box>
  )

  const list = shown.map(r => {
    const metrics = rowMetrics(r.b)
    if (!Svg) {
      return (
        <Text key={`bd-${which}-${r.key}`} maxLines={1} wrap="truncate-end">
          {r.emoji} <Text weight="bold" color={r.color}>{r.name}</Text>
          <Text dimColor>{` · ${rowSub(r.b)} · ${metrics.map(m => `${m.label.toLowerCase()} ${m.value}`).join(' · ')}`}</Text>
        </Text>
      )
    }
    const art = statRowSvg({ name: r.name, sub: rowSub(r.b), color: r.color, icon: r.icon, share: share(r), metrics, width: kit.wpx })
    const alt = `${r.name}: ${rowSub(r.b)}, ${metrics.map(m => `${m.label.toLowerCase()} ${m.value}`).join(', ')}`

    return <Svg key={`bd-${which}-${r.key}`} source={art.source} width={art.width} height={art.height} alt={alt} />
  })

  return (
    <Box key={`bd-${which}`} flexDirection="column" gap={1}>
      {head}
      <Box key={`bd-${which}-list`} flexDirection="column">
        {list}
      </Box>
    </Box>
  )
}
