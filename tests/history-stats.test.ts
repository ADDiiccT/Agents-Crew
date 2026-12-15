import { expect, test } from 'claude-code/testing'

import { activity, byModel, emptyDays, failurePatterns, inRange, rollup, runsCsv, summary } from '../hooks/history/stats'
import type { HistoryEntry } from '../types'

const T = (y: number, m: number, d: number, h = 12): number => new Date(y, m - 1, d, h).getTime()

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9

let seq = 0
const run = (over: Partial<HistoryEntry> = {}): HistoryEntry => {
  seq += 1
  const endedAt = over.endedAt ?? T(2026, 12, 15)

  return {
    id: `r${seq}`,
    name: 'Ada',
    role: 'Explore',
    type: 'Explore',
    description: 'look around',
    status: 'completed',
    model: 'claude-sonnet-5-5',
    effort: '',
    steps: 3,
    tokensIn: 1000,
    tokensOut: 200,
    cacheRead: 600,
    cacheWrite: 100,
    project: 'demo',
    costUsd: 0.5,
    startedAt: endedAt - 60_000,
    endedAt,
    ...over,
  }
}

test('rollup counts a run once, even across repeats and merged sessions', () => {
  const a = run()
  const b = run({ status: 'failed', costUsd: 1 })
  const one = rollup(emptyDays(), [a, b])
  const again = rollup(one, [a, b])
  expect(again).toEqual(one)
  expect(one.days).toHaveLength(1)
  expect(one.days[0]!.runs).toBe(2)
  expect(one.days[0]!.failed).toBe(1)
  expect(one.days[0]!.byModel['claude-sonnet-5-5']!.runs).toBe(2)
  expect(near(one.days[0]!.byProject.demo!.costUsd, 1.5)).toBe(true)
  // The input record is not changed.
  expect(emptyDays().days).toHaveLength(0)
})

test('rollup is safe with hostile keys and keeps seen bounded', () => {
  const rec = rollup(emptyDays(), [run({ model: '__proto__', role: 'constructor', project: '' })])
  const d = rec.days[0]!
  expect(Object.keys(d.byModel)).toEqual([])
  expect(Object.keys(d.byRole)).toEqual([])
  expect(Object.keys(d.byProject)).toEqual(['unknown'])
  expect(d.runs).toBe(1)
  const many = rollup(emptyDays(), Array.from({ length: 2100 }, () => run()))
  expect(many.seen).toHaveLength(2000)
})

test('summary math: rates, cost per completed, zero completed', () => {
  const rec = rollup(emptyDays(), [run(), run({ status: 'killed' }), run({ tokensIn: 1000, cacheRead: 200 })])
  const s = summary(rec.days)
  expect(s.runs).toBe(3)
  expect(s.completed).toBe(2)
  expect(s.failed).toBe(1)
  expect(near(s.completionRate, 2 / 3)).toBe(true)
  expect(s.tokensIn).toBe(3000)
  expect(near(s.cacheRate, 1400 / 3000)).toBe(true)
  expect(near(s.costPerCompleted, 0.75)).toBe(true)
  expect(s.avgDurationMs).toBe(60_000)
  const none = summary(rollup(emptyDays(), [run({ status: 'failed' })]).days)
  expect(none.costPerCompleted).toBe(0)
  expect(summary([]).completionRate).toBe(0)
  expect(summary([]).cacheRate).toBe(0)
})

test('inRange keeps today and the days before it', () => {
  const now = T(2026, 12, 15)
  const rec = rollup(emptyDays(), [
    run({ endedAt: T(2026, 12, 15) }),
    run({ endedAt: T(2026, 12, 9) }),
    run({ endedAt: T(2026, 12, 8) }),
    run({ endedAt: T(2026, 11, 16) }),
    run({ endedAt: T(2026, 11, 15) }),
  ])
  expect(inRange(rec.days, '7d', now).map(d => d.day)).toEqual(['2026-12-09', '2026-12-15'])
  expect(inRange(rec.days, '30d', now)).toHaveLength(4)
  expect(inRange(rec.days, 'all', now)).toHaveLength(5)
})

test('activity buckets days, Monday weeks and months, empty ones included', () => {
  const now = T(2026, 12, 15) // a Tuesday
  const rec = rollup(emptyDays(), [run({ endedAt: T(2026, 12, 15) }), run({ endedAt: T(2026, 12, 14) }), run({ endedAt: T(2026, 11, 30) }), run({ endedAt: T(2026, 12, 1) })])
  const days = activity(rec.days, 'day', 3, now)
  expect(days.map(d => d.label)).toEqual(['Sun', 'Mon', 'Tue'])
  expect(days.map(d => d.runs)).toEqual([0, 1, 1])
  const weeks = activity(rec.days, 'week', 3, now)
  expect(weeks.map(w => w.label)).toEqual(['Nov 30', 'Dec 7', 'Dec 14'])
  // Mon Nov 30 holds Nov 30 and Dec 1 across the month boundary.
  expect(weeks.map(w => w.runs)).toEqual([2, 0, 2])
  const months = activity(rec.days, 'month', 3, now)
  expect(months.map(m => m.label)).toEqual(['Oct', 'Nov', 'Dec'])
  expect(months.map(m => m.runs)).toEqual([0, 1, 3])
  expect(near(months[2]!.costUsd, 1.5)).toBe(true)
})

test('byModel sorts by cost, biggest first', () => {
  const rec = rollup(emptyDays(), [
    run({ model: 'cheap', costUsd: 0.1 }),
    run({ model: 'dear', costUsd: 3 }),
    run({ model: 'dear', costUsd: 1, status: 'failed' }),
    run({ model: 'mid', costUsd: 1 }),
  ])
  const list = byModel(rec.days)
  expect(list.map(m => m.key)).toEqual(['dear', 'mid', 'cheap'])
  expect(list[0]).toMatchObject({ runs: 2, completed: 1, failed: 1, costPerCompleted: 4 })
  expect(near(list[0]!.completionRate, 0.5)).toBe(true)
})

test('failurePatterns groups what went wrong', () => {
  const list = [
    run({ status: 'failed', role: 'Plan', endedAt: 5 }),
    run({ status: 'killed', role: 'Plan', endedAt: 9 }),
    run({ status: 'failed', role: 'Explore', endedAt: 7 }),
    run({ role: 'Plan' }),
    run({ role: 'Explore' }),
  ]
  const f = failurePatterns(list)
  expect(f.total).toBe(3)
  expect(f.byStatus).toEqual([
    { status: 'failed', count: 2 },
    { status: 'killed', count: 1 },
  ])
  expect(f.byRole[0]).toMatchObject({ key: 'Plan', failed: 2, runs: 3 })
  expect(near(f.byRole[0]!.rate, 2 / 3)).toBe(true)
  expect(f.recent.map(r => r.endedAt)).toEqual([9, 7, 5])
  expect(failurePatterns([]).total).toBe(0)
})

test('runsCsv quotes per RFC 4180 and neutralizes formulas', () => {
  const csv = runsCsv([run({ description: 'say "hi", then\nleave', name: '=HYPERLINK("x")', project: '@evil', role: '-1+1' })])
  const [header, ...rest] = csv.split('\r\n')
  expect(header).toBe('ended_at,name,role,type,model,effort,status,project,steps,tokens_in,tokens_out,cache_read,cache_write,cost_usd,duration_s,description')
  const body = rest.join('\r\n')
  expect(body).toContain(`"'=HYPERLINK(""x"")"`)
  expect(body).toContain(`'@evil`)
  expect(body).toContain(`'-1+1`)
  expect(body).toContain('"say ""hi"", then\nleave"')
  expect(body).toContain(',0.5000,60,')
  expect(runsCsv([]).trim()).toBe(header)
})
