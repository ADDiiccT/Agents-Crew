// Unlocks: the milestones that open rare wardrobe items, and how far along each is.
// Every finished agent in the history counts as a run, whatever its final status.

import type { CrewAgent, HistoryEntry } from '../types'
import { DEFAULT_STYLES, parseModel, roleOf } from './roles'
import { ALL_ITEMS } from './wardrobe/index'
import type { Item, UnlockId } from './wardrobe/canvas'

export type UnlockContext = { history: readonly HistoryEntry[]; crew: readonly CrewAgent[]; now?: number }

/** Claude Code's own agent types, each needed once for 'all-roles'. */
export const ALL_ROLES_NEEDED: readonly string[] = ['Explore', 'Plan', 'general-purpose']

export const UNLOCKS: Record<UnlockId, { label: string; hint: string }> = {
  'explorer-10': { label: 'Seasoned explorer', hint: 'Finish 10 Explorer agents' },
  'runs-25': { label: 'Trail regular', hint: 'Finish 25 agents in all' },
  'first-opus': { label: 'Touched by Opus', hint: 'Finish an agent on an Opus model' },
  'runs-100': { label: 'Centurion', hint: 'Finish 100 agents in all' },
  'tokens-1m': { label: 'Token millionaire', hint: 'Use 1,000,000 tokens across all agents' },
  'crew-4': { label: 'Full crew', hint: 'Have 4 agents working at the same time' },
  'night-owl': { label: 'Night owl', hint: 'Finish an agent between midnight and 5 am' },
  'all-roles': { label: 'Whole troupe', hint: 'Finish an Explore, a Plan and a general-purpose agent' },
  'streak-7': { label: 'On fire', hint: 'Finish agents on 7 days in a row' },
  'squad-6': { label: 'Full squad', hint: 'Have 6 agents working at the same time' },
  'flawless-20': { label: 'Flawless', hint: 'Complete 20 agents in a row without a failed or stopped one' },
  'max-effort': { label: 'All out', hint: 'Run an agent at max effort' },
  speedrun: { label: 'Speedrun', hint: 'Complete an agent in under 30 seconds' },
  'all-models': { label: 'Polyglot', hint: 'Finish agents on Haiku, Sonnet and Opus' },
  'heavy-lifter': { label: 'Heavy lifter', hint: 'Have one agent use 1,000,000 tokens' },
  marathon: { label: 'Marathon', hint: 'Have one agent run for over 30 minutes' },
  'early-bird': { label: 'Early bird', hint: 'Finish an agent between 5 and 7 am' },
}

const UNLOCK_IDS = Object.keys(UNLOCKS) as UnlockId[]

/** The model families 'all-models' needs, one finished agent each. */
export const ALL_FAMILIES_NEEDED: readonly string[] = ['haiku', 'sonnet', 'opus']

const STREAK_DAYS = 7
const SQUAD = 6
const FLAWLESS = 20
const SPEEDRUN_MS = 30_000
const MARATHON_MS = 30 * 60_000
const HEAVY_TOKENS = 1_000_000

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

const roleOfEntry = (e: HistoryEntry): string[] => [e.role, roleOf(e.type, DEFAULT_STYLES)]

const explorerRuns = (ctx: UnlockContext): number =>
  ctx.history.filter(e => roleOfEntry(e).includes('Explore')).length

const totalTokens = (ctx: UnlockContext): number =>
  ctx.history.reduce((sum, e) => sum + num(e.tokensIn) + num(e.tokensOut), 0)

const runningNow = (ctx: UnlockContext): number => ctx.crew.filter(a => a.status === 'running').length

const rolesDone = (ctx: UnlockContext): number =>
  ALL_ROLES_NEEDED.filter(role => ctx.history.some(e => roleOfEntry(e).includes(role))).length

const hourOf = (ms: number): number => new Date(ms).getHours()

const isNight = (endedAt: number): boolean => hourOf(endedAt) < 5

const isEarly = (endedAt: number): boolean => hourOf(endedAt) === 5 || hourOf(endedAt) === 6

const finiteEnd = (e: HistoryEntry): boolean => Number.isFinite(e.endedAt) && e.endedAt > 0

/** How long an agent ran, in ms; undefined when its times aren't usable. */
const durationOf = (e: HistoryEntry): number | undefined =>
  finiteEnd(e) && Number.isFinite(e.startedAt) && e.startedAt > 0 && e.endedAt >= e.startedAt ? e.endedAt - e.startedAt : undefined

const longestRun = (ctx: UnlockContext): number => Math.max(0, ...ctx.history.map(e => durationOf(e) ?? 0))

const heaviest = (ctx: UnlockContext): number => Math.max(0, ...ctx.history.map(e => num(e.tokensIn) + num(e.tokensOut)))

const familiesDone = (ctx: UnlockContext): number => {
  const seen = new Set(ctx.history.map(e => parseModel(e.model ?? '')?.family))

  return ALL_FAMILIES_NEEDED.filter(f => seen.has(f)).length
}

const isMax = (effort: unknown): boolean => typeof effort === 'string' && effort.trim().toLowerCase() === 'max'

/** A local day as a whole number (days since the epoch, by the local calendar), so days in a row differ by 1. */
const dayNumber = (ms: number): number => {
  const d = new Date(ms)

  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000)
}

/** Days in a row with a finished agent: the longest ever, and the one still alive (its last day today or yesterday). */
function streaks(ctx: UnlockContext): { best: number; current: number } {
  const days = [...new Set(ctx.history.filter(finiteEnd).map(e => dayNumber(e.endedAt)))].sort((a, b) => a - b)
  let best = 0
  let run = 0
  days.forEach((day, i) => {
    run = i > 0 && day === days[i - 1]! + 1 ? run + 1 : 1
    best = Math.max(best, run)
  })
  const today = dayNumber(ctx.now ?? Date.now())
  const last = days[days.length - 1]
  const current = last !== undefined && today - last <= 1 ? run : 0

  return { best, current }
}

/** Completed agents in a row, oldest first; a failed or killed one starts over. The longest run, and the latest. */
function flawless(ctx: UnlockContext): { best: number; current: number } {
  const ordered = [...ctx.history].sort((a, b) => num(a.endedAt) - num(b.endedAt))
  let best = 0
  let current = 0
  for (const e of ordered) {
    if (e.status === 'completed') current++
    else if (e.status === 'failed' || e.status === 'killed') current = 0
    best = Math.max(best, current)
  }

  return { best, current }
}

function satisfied(id: UnlockId, ctx: UnlockContext): boolean {
  switch (id) {
    case 'explorer-10':
      return explorerRuns(ctx) >= 10
    case 'runs-25':
      return ctx.history.length >= 25
    case 'runs-100':
      return ctx.history.length >= 100
    case 'first-opus':
      return ctx.history.some(e => parseModel(e.model ?? '')?.family === 'opus')
    case 'tokens-1m':
      return totalTokens(ctx) >= 1_000_000
    case 'crew-4':
      return runningNow(ctx) >= 4
    case 'night-owl':
      return ctx.history.some(e => finiteEnd(e) && isNight(e.endedAt))
    case 'all-roles':
      return rolesDone(ctx) === ALL_ROLES_NEEDED.length
    case 'streak-7':
      return streaks(ctx).best >= STREAK_DAYS
    case 'squad-6':
      return runningNow(ctx) >= SQUAD
    case 'flawless-20':
      return flawless(ctx).best >= FLAWLESS
    case 'max-effort':
      return ctx.history.some(e => isMax(e.effort)) || ctx.crew.some(a => isMax(a.effort))
    case 'speedrun':
      return ctx.history.some(e => {
        const ms = durationOf(e)

        return e.status === 'completed' && ms !== undefined && ms < SPEEDRUN_MS
      })
    case 'all-models':
      return familiesDone(ctx) === ALL_FAMILIES_NEEDED.length
    case 'heavy-lifter':
      return heaviest(ctx) >= HEAVY_TOKENS
    case 'marathon':
      return longestRun(ctx) > MARATHON_MS
    case 'early-bird':
      return ctx.history.some(e => finiteEnd(e) && isEarly(e.endedAt))
  }
}

/** Every unlock the context satisfies. */
export const earned = (ctx: UnlockContext): UnlockId[] => UNLOCK_IDS.filter(id => satisfied(id, ctx))

/** Unlocks the context satisfies that aren't in `already`. */
export const newlyEarned = (ctx: UnlockContext, already: readonly string[]): UnlockId[] =>
  earned(ctx).filter(id => !already.includes(id))

const short = (n: number): string => {
  if (n >= 1_000_000) return `${Number((n / 1_000_000).toFixed(1))}M`
  if (n >= 1000) return `${Math.floor(n / 1000)}k`

  return `${n}`
}

/** A countable milestone's count so far and goal; undefined for one-shot ones. */
export function milestoneCount(id: UnlockId, ctx: UnlockContext): { have: number; need: number } | undefined {
  switch (id) {
    case 'explorer-10':
      return { have: explorerRuns(ctx), need: 10 }
    case 'runs-25':
      return { have: ctx.history.length, need: 25 }
    case 'runs-100':
      return { have: ctx.history.length, need: 100 }
    case 'tokens-1m':
      return { have: totalTokens(ctx), need: 1_000_000 }
    case 'crew-4':
      return { have: runningNow(ctx), need: 4 }
    case 'all-roles':
      return { have: rolesDone(ctx), need: ALL_ROLES_NEEDED.length }
    case 'streak-7':
      return { have: satisfied(id, ctx) ? STREAK_DAYS : streaks(ctx).current, need: STREAK_DAYS }
    case 'squad-6':
      return { have: runningNow(ctx), need: SQUAD }
    case 'flawless-20':
      return { have: satisfied(id, ctx) ? FLAWLESS : flawless(ctx).current, need: FLAWLESS }
    case 'all-models':
      return { have: familiesDone(ctx), need: ALL_FAMILIES_NEEDED.length }
    case 'heavy-lifter':
      return { have: heaviest(ctx), need: HEAVY_TOKENS }
    case 'marathon': {
      // In whole minutes; exactly 30:00 isn't "over", so it stays at 29 until earned.
      const minutes = Math.floor(longestRun(ctx) / 60_000)

      return { have: satisfied(id, ctx) ? 30 : Math.min(29, minutes), need: 30 }
    }
    default:
      return undefined
  }
}

/** How far along a locked milestone is, like '7 / 10', '412k / 1M' or '4 / 7 days'; '' for one-shot ones. */
export function progressText(id: UnlockId, ctx: UnlockContext): string {
  const count = milestoneCount(id, ctx)
  if (!count) return ''
  const have = Math.min(count.need, count.have)
  switch (id) {
    case 'tokens-1m':
    case 'heavy-lifter':
      return `${short(have)} / 1M`
    case 'streak-7':
      return `${have} / ${count.need} days`
    case 'flawless-20':
      return `${have} / ${count.need} in a row`
    case 'all-models':
      return `${have} / ${count.need} models`
    case 'marathon':
      return `${have} / ${count.need} min`
    default:
      return `${have} / ${count.need}`
  }
}

/** The wardrobe items a milestone unlocks. */
export const itemsUnlockedBy = (id: UnlockId, items: readonly Item[] = ALL_ITEMS): Item[] =>
  items.filter(item => item.unlock === id)
