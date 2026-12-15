// The Clear history screen: what clearing erases (runs, reported cost,
// tokens), that XP, levels and unlocks are kept, and the ways on: Export CSV
// first, Erase task text only (while a kept run has some), Yes, clear
// history, Keep it. Only Yes clears; Erase task text only keeps every run.

import type { RenderNode } from 'claude-code'
import { formatTokens } from '../roles'
import { BANNER_H, clearBannerSvg } from './history-art'
import { cost, plural } from './kit'
import type { HistoryData, HistoryKit } from './kit'
import { summary } from './stats'
import { cellsOf, linesOf, wrapLines } from '../room/fit'

type ClearButton = [string, string, () => unknown, Parameters<HistoryKit['chip']>[3]]

export type ClearActions = { exportFirst: () => unknown; eraseTasks: () => unknown; yes: () => unknown; keep: () => unknown }

/** What clearing erases: every run kept and every day's totals. */
export function clearWords(d: HistoryData): { erase: string; keep: string } {
  const all = summary(d.allDays)
  const runs = Math.max(all.runs, d.allEntries.length)
  const tokens = Math.max(all.tokens, d.allEntries.reduce((n, run) => n + run.tokensIn + run.tokensOut, 0))
  const spent = Math.max(all.costUsd, d.allEntries.reduce((n, run) => n + run.costUsd, 0))

  return {
    erase: `This erases ${plural(runs, 'run')}, ${cost(spent)} of reported cost and ${formatTokens(tokens)} tokens from your crew stats.`,
    keep: 'Your XP, levels and unlocks are kept.',
  }
}

export function clearScreen(kit: HistoryKit, d: HistoryData, act: ClearActions): RenderNode | undefined {
  const { Box, Text } = kit.el
  const { Svg, K, u, stack } = kit
  const words = clearWords(d)
  const hasTaskText = d.allEntries.some(run => run.description !== '')
  const buttons: ClearButton[] = [
    ['clear-export', 'Export CSV first', act.exportFirst, { icon: 'export' }],
    ...(hasTaskText ? [['erase-tasks', 'Erase task text only', act.eraseTasks, { ghost: true }] as ClearButton] : []),
    ['clear-yes', 'Yes, clear history', act.yes, { danger: true, icon: 'trash' }],
    ['clear-no', 'Keep it', act.keep, { active: true }],
  ]
  const chipsSize = u(wrapLines(buttons.map(b => kit.chipW(b[1], true)), kit.columns) * K.chip)
  const textSize = (s: string) => u(linesOf(cellsOf(s), kit.columns) * K.text)
  const heading = Svg ? u(BANNER_H) : u(1)
  const isBanner = kit.fits(stack(heading, textSize(words.erase), textSize(words.keep), chipsSize))
  if (!isBanner && !kit.fits(stack(textSize(words.erase), textSize(words.keep), chipsSize))) return undefined
  const banner = clearBannerSvg()

  return (
    <Box key="clear" flexDirection="column" gap={1}>
      {isBanner ? (
        Svg ? (
          <Svg key="clear-banner" source={banner.source} width={banner.width} height={banner.height} alt="Clear history?" />
        ) : (
          <Text key="clear-banner" weight="bold" color="#FF9F4A">
            🗑 Clear history?
          </Text>
        )
      ) : null}
      <Text key="clear-erase" size="caption" weight="semibold" color={kit.textColor}>
        {words.erase}
      </Text>
      <Text key="clear-keep" size="caption" weight="semibold" color={Svg ? '#3DDC97' : undefined}>
        {words.keep}
      </Text>
      <Box key="clear-actions" flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">
        {buttons.map(([key, label, run, o]) => kit.chip(key, label, run, o))}
      </Box>
    </Box>
  )
}
