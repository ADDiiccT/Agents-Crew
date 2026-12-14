import { expect, test } from 'claude-code/testing'

import { earned, milestoneCount, progressText, UNLOCKS } from '../hooks/unlocks'
import { milestoneFraction } from '../hooks/xp'
import type { UnlockId } from '../hooks/wardrobe/canvas'
import type { CrewAgent, HistoryEntry } from '../types'

// The second wave of legendary milestones, each at its boundaries.

let seq = 0
const NOON = new Date(2026, 5, 1, 12, 0).getTime()
const entry = (extra: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id: `m${seq++}`,
  name: 'x',
  role: 'other',
  type: 'custom',
  description: '',
  status: 'completed',
  model: 'claude-haiku-5-5',
  effort: '',
  steps: 1,
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
  startedAt: NOON,
  endedAt: NOON + 5 * 60_000,
  ...extra,
})
const agent = (status: CrewAgent['status'], extra: Partial<CrewAgent> = {}): CrewAgent =>
  ({ id: `a${seq++}`, status, tokensIn: 0, tokensOut: 0, ...extra }) as unknown as CrewAgent
const has = (history: HistoryEntry[], id: UnlockId, crew: CrewAgent[] = [], now?: number): boolean =>
  earned({ history, crew, now }).includes(id)
const ran = (ms: number, extra: Partial<HistoryEntry> = {}) => entry({ startedAt: NOON, endedAt: NOON + ms, ...extra })
/** One agent finished at noon on each of these days of June 2026. */
const onDays = (days: number[]) => days.map(d => entry({ startedAt: new Date(2026, 5, d, 11).getTime(), endedAt: new Date(2026, 5, d, 12).getTime() }))
/** Agents in finishing order, one a minute. */
const inOrder = (statuses: HistoryEntry['status'][]) => statuses.map((status, i) => entry({ status, endedAt: NOON + i * 60_000 }))
const completed = (n: number): HistoryEntry['status'][] => Array.from({ length: n }, () => 'completed')

test('every milestone has a game-like label and a hint; the second wave is there', () => {
  const ids = Object.keys(UNLOCKS) as UnlockId[]
  for (const id of ['streak-7', 'squad-6', 'flawless-20', 'max-effort', 'speedrun', 'all-models', 'heavy-lifter', 'marathon', 'early-bird'] as UnlockId[])
    expect(ids.includes(id)).toBe(true)
  for (const id of ids) {
    expect(UNLOCKS[id].label.length).toBeGreaterThan(0)
    expect(UNLOCKS[id].label.length).toBeLessThanOrEqual(20)
    expect(UNLOCKS[id].hint.length).toBeGreaterThan(0)
  }
  expect(new Set(ids.map(id => UNLOCKS[id].label)).size).toBe(ids.length)
})

test('speedrun: 29.9 s counts, 30 s does not; only completed agents', () => {
  expect(has([ran(29_900)], 'speedrun')).toBe(true)
  expect(has([ran(29_999)], 'speedrun')).toBe(true)
  expect(has([ran(30_000)], 'speedrun')).toBe(false)
  expect(has([ran(5_000, { status: 'failed' })], 'speedrun')).toBe(false)
  expect(has([ran(5_000, { status: 'killed' })], 'speedrun')).toBe(false)
  expect(has([entry({ startedAt: 0, endedAt: 1000 })], 'speedrun')).toBe(false)
  expect(progressText('speedrun', { history: [], crew: [] })).toBe('')
})

test('marathon: over 30 minutes, any status; exactly 30:00 is not over', () => {
  expect(has([ran(30 * 60_000)], 'marathon')).toBe(false)
  expect(has([ran(30 * 60_000 + 1)], 'marathon')).toBe(true)
  expect(has([ran(45 * 60_000, { status: 'failed' })], 'marathon')).toBe(true)
  expect(progressText('marathon', { history: [ran(12 * 60_000 + 30_000)], crew: [] })).toBe('12 / 30 min')
  expect(progressText('marathon', { history: [ran(30 * 60_000)], crew: [] })).toBe('29 / 30 min')
  expect(progressText('marathon', { history: [ran(31 * 60_000)], crew: [] })).toBe('30 / 30 min')
})

test('flawless-20: 19 is not enough, 20 is; a failed or killed one starts over', () => {
  expect(has(inOrder(completed(19)), 'flawless-20')).toBe(false)
  expect(has(inOrder(completed(20)), 'flawless-20')).toBe(true)
  expect(has(inOrder([...completed(10), 'failed', ...completed(10)]), 'flawless-20')).toBe(false)
  expect(has(inOrder([...completed(10), 'killed', ...completed(19)]), 'flawless-20')).toBe(false)
  expect(has(inOrder([...completed(10), 'failed', ...completed(20)]), 'flawless-20')).toBe(true)
  // Earlier 20 in a row still counts after a later failure.
  expect(has(inOrder([...completed(20), 'failed']), 'flawless-20')).toBe(true)
  expect(progressText('flawless-20', { history: inOrder([...completed(5), 'failed', ...completed(12)]), crew: [] })).toBe('12 / 20 in a row')
  expect(progressText('flawless-20', { history: inOrder([...completed(12), 'killed']), crew: [] })).toBe('0 / 20 in a row')
  // Finishing order, not list order (the history is newest first).
  expect(has(inOrder([...completed(10), 'failed', ...completed(10)]).reverse(), 'flawless-20')).toBe(false)
})

test('early-bird: 4:59 and 7:00 do not count, 5:00 and 6:59 do', () => {
  const at = (h: number, m: number) => entry({ startedAt: new Date(2026, 5, 2, h, m).getTime() - 60_000, endedAt: new Date(2026, 5, 2, h, m).getTime() })
  expect(has([at(4, 59)], 'early-bird')).toBe(false)
  expect(has([at(5, 0)], 'early-bird')).toBe(true)
  expect(has([at(6, 59)], 'early-bird')).toBe(true)
  expect(has([at(7, 0)], 'early-bird')).toBe(false)
  expect(progressText('early-bird', { history: [], crew: [] })).toBe('')
})

test('heavy-lifter: one agent with exactly 1,000,000 tokens, not the sum of several', () => {
  expect(has([entry({ tokensIn: 600_000, tokensOut: 399_999 })], 'heavy-lifter')).toBe(false)
  expect(has([entry({ tokensIn: 600_000, tokensOut: 400_000 })], 'heavy-lifter')).toBe(true)
  expect(has([entry({ tokensIn: 500_000 }), entry({ tokensIn: 500_000 })], 'heavy-lifter')).toBe(false)
  expect(progressText('heavy-lifter', { history: [entry({ tokensIn: 612_345 }), entry({ tokensIn: 100_000 })], crew: [] })).toBe('612k / 1M')
  expect(progressText('heavy-lifter', { history: [entry({ tokensIn: 2_000_000 })], crew: [] })).toBe('1M / 1M')
})

test('squad-6: six running at once, five is not enough', () => {
  const five = [...Array.from({ length: 5 }, () => agent('running')), agent('waiting'), agent('completed')]
  expect(has([], 'squad-6', five)).toBe(false)
  expect(has([], 'squad-6', [...five, agent('running')])).toBe(true)
  expect(progressText('squad-6', { history: [], crew: five })).toBe('5 / 6')
})

test('streak-7: seven local days in a row; a gap breaks it', () => {
  const now = new Date(2026, 5, 20, 12).getTime()
  expect(has(onDays([1, 2, 3, 4, 5, 6, 7]), 'streak-7', [], now)).toBe(true)
  expect(has(onDays([1, 2, 3, 4, 5, 6]), 'streak-7', [], now)).toBe(false)
  expect(has(onDays([1, 2, 3, 5, 6, 7, 8]), 'streak-7', [], now)).toBe(false)
  expect(has([...onDays([1, 2, 3, 4, 5, 6, 7]), ...onDays([3, 4])], 'streak-7', [], now)).toBe(true)
  // Across a month end.
  const mayToJune = [28, 29, 30, 31].map(d => entry({ endedAt: new Date(2026, 4, d, 12).getTime() }))
  expect(has([...mayToJune, ...onDays([1, 2, 3])], 'streak-7', [], now)).toBe(true)
  // Progress is the streak still alive: its last day today or yesterday.
  const today = new Date(2026, 5, 7, 18).getTime()
  expect(progressText('streak-7', { history: onDays([1, 4, 5, 6, 7]), crew: [], now: today })).toBe('4 / 7 days')
  expect(progressText('streak-7', { history: onDays([3, 4, 5, 6]), crew: [], now: today })).toBe('4 / 7 days')
  expect(progressText('streak-7', { history: onDays([3, 4, 5]), crew: [], now: today })).toBe('0 / 7 days')
})

test('max-effort: max counts, high and xhigh do not; a working agent counts too', () => {
  expect(has([entry({ effort: 'high' }), entry({ effort: 'xhigh' })], 'max-effort')).toBe(false)
  expect(has([entry({ effort: 'max' })], 'max-effort')).toBe(true)
  expect(has([entry({ effort: '' })], 'max-effort')).toBe(false)
  expect(has([], 'max-effort', [agent('running', { effort: 'max' })])).toBe(true)
  expect(has([], 'max-effort', [agent('running', { effort: 'high' })])).toBe(false)
  expect(progressText('max-effort', { history: [], crew: [] })).toBe('')
})

test('all-models: Haiku, Sonnet and Opus each finished; two of three is not enough', () => {
  const two = [entry({ model: 'claude-haiku-4-5-20251001' }), entry({ model: 'us.anthropic.claude-sonnet-4-5-v1:0' })]
  expect(has(two, 'all-models')).toBe(false)
  expect(progressText('all-models', { history: two, crew: [] })).toBe('2 / 3 models')
  expect(has([...two, entry({ model: 'claude-opus-5-5[1m]' })], 'all-models')).toBe(true)
  expect(has([...two, entry({ model: 'something-else' })], 'all-models')).toBe(false)
})

test('milestoneFraction follows the counts, and one-shots stay 0', () => {
  expect(milestoneFraction('squad-6', { crew: [agent('running'), agent('running'), agent('running')] })).toBe(0.5)
  expect(milestoneFraction('heavy-lifter', { history: [entry({ tokensIn: 250_000 })] })).toBe(0.25)
  expect(milestoneFraction('flawless-20', { history: inOrder(completed(5)) })).toBe(0.25)
  expect(milestoneFraction('speedrun', { history: [ran(1000)] })).toBe(0)
  for (const id of ['max-effort', 'speedrun', 'early-bird', 'first-opus', 'night-owl'] as UnlockId[])
    expect(milestoneCount(id, { history: [], crew: [] })).toBe(undefined)
})

test('an empty history earns nothing', () => {
  expect(earned({ history: [], crew: [] })).toEqual([])
})
