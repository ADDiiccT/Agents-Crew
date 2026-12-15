// The Runs screen: each run in the range, newest first (✓ finished, ✗ not),
// its name in its role's color, model, tokens, cost, time and when. Paged to
// fit the pane, with the pager the dressing room uses. Its header carries the
// task-text chip (full / short / hidden), which steps through the levels.

import type { RenderNode } from 'claude-code'
import { PRIVACY_CHIPS, RANGE_WORDS, plural, rowsThatFit, runRow, runRowSize } from './kit'
import type { HistoryData, HistoryKit } from './kit'

/** The task-text chip: shows the level, a press steps to the next. */
export const privacyChip = (kit: HistoryKit, d: HistoryData, onPress: () => unknown): RenderNode =>
  kit.chip('task-privacy', PRIVACY_CHIPS[d.privacy], onPress, { ghost: d.privacy === 'off', active: d.privacy !== 'off' })

export function runsScreen(kit: HistoryKit, d: HistoryData, nextPrivacy: () => unknown): RenderNode | undefined {
  const { Box, Text } = kit.el
  const { Svg, K, u } = kit
  const heading = d.range === 'all' ? 'Runs · all kept' : `Runs · ${RANGE_WORDS[d.range]}`
  const chip = privacyChip(kit, d, nextPrivacy)
  if (d.entries.length === 0) {
    return (
      <Box key="runs" flexDirection="column" gap={1}>
        <Box key="runs-head" flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
          {kit.title('runs-title', heading)}
          {chip}
        </Box>
        <Text key="runs-none" size="caption" color={kit.dim} dimColor={!Svg}>
          No runs in the {RANGE_WORDS[d.range]} yet. Try a longer range.
        </Text>
      </Box>
    )
  }
  const perPage = rowsThatFit(kit, u(K.chip), runRowSize(kit), d.entries.length)
  if (perPage < 1) return undefined
  const pages = Math.ceil(d.entries.length / perPage)
  const page = Math.min(pages - 1, Math.max(0, kit.page('history-runs')))
  const shown = d.entries.slice(page * perPage, page * perPage + perPage)
  const done = d.entries.filter(run => run.status === 'completed').length

  return (
    <Box key="runs" flexDirection="column" gap={1}>
      <Box key="runs-head" flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
        {kit.title('runs-title', heading, `${plural(d.entries.length, 'run')} · ${done} finished`)}
        <Box key="runs-tools" flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
          {chip}
          {pages > 1 ? kit.pager('runs', page, pages) : null}
        </Box>
      </Box>
      <Box key="runs-list" flexDirection="column">
        {shown.map((run, i) => runRow(kit, run, d.styles, i % 2 === 0, d.privacy))}
      </Box>
    </Box>
  )
}
