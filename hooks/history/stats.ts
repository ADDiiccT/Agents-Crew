// Pure number-crunching for the History pane: daily rollups of finished runs
// and the views the screens draw from them. No `$`, no atoms: plain JS only.

import type { DayTotals, DaysRecord, HistoryBucket, HistoryEntry, TaskPrivacy } from '../../types'

/** Ids remembered as counted, so a run is never counted twice. */
export const SEEN_CAP = 2000
/** Days of rollups kept (about two years). */
export const DAYS_CAP = 800

export const emptyDays = (): DaysRecord => ({ days: [], seen: [] })

const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
/** A safe record key for a model, role or project; '' is shown as 'unknown'. Null for keys that must not be used. */
export const safeKey = (raw: unknown): string | null => {
  const key = typeof raw === 'string' && raw !== '' ? raw : 'unknown'

  return BAD_KEYS.has(key) ? null : key
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

const pad = (n: number): string => String(n).padStart(2, '0')
/** Local YYYY-MM-DD of a time. */
export const localDay = (t: number): string => {
  const d = new Date(t)

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const emptyBucket = (): HistoryBucket => ({ runs: 0, completed: 0, failed: 0, tokens: 0, cacheRead: 0, costUsd: 0, durationMs: 0 })

const addBucket = (b: HistoryBucket, o: HistoryBucket): void => {
  b.runs += o.runs
  b.completed += o.completed
  b.failed += o.failed
  b.tokens += o.tokens
  b.cacheRead += o.cacheRead
  b.costUsd += o.costUsd
  b.durationMs += o.durationMs
}

const emptyDay = (day: string): DayTotals => ({
  ...emptyBucket(),
  day,
  tokensIn: 0,
  tokensOut: 0,
  cacheWrite: 0,
  byModel: {},
  byRole: {},
  byProject: {},
})

const slot = (rec: Record<string, HistoryBucket>, key: string): HistoryBucket => {
  if (!Object.hasOwn(rec, key)) rec[key] = emptyBucket()

  return rec[key]!
}

const cloneDay = (d: DayTotals): DayTotals => ({
  ...d,
  byModel: Object.fromEntries(Object.entries(d.byModel).map(([k, v]) => [k, { ...v }])),
  byRole: Object.fromEntries(Object.entries(d.byRole).map(([k, v]) => [k, { ...v }])),
  byProject: Object.fromEntries(Object.entries(d.byProject).map(([k, v]) => [k, { ...v }])),
})

/** The rollups with `entries` counted in; runs whose id is already in `seen` are skipped. Returns a new record. */
export function rollup(rec: DaysRecord, entries: readonly HistoryEntry[]): DaysRecord {
  const byDay = new Map<string, DayTotals>(rec.days.map(d => [d.day, cloneDay(d)]))
  const seen = new Set(rec.seen)
  const order = [...rec.seen]
  for (const e of entries) {
    if (!e || typeof e.id !== 'string' || !e.id || seen.has(e.id)) continue
    seen.add(e.id)
    order.push(e.id)
    const at = num(e.endedAt) || num(e.startedAt)
    const day = localDay(at)
    let d = byDay.get(day)
    if (!d) byDay.set(day, (d = emptyDay(day)))
    const tokensIn = num(e.tokensIn)
    const tokensOut = num(e.tokensOut)
    const one: HistoryBucket = {
      runs: 1,
      completed: e.status === 'completed' ? 1 : 0,
      failed: e.status === 'completed' ? 0 : 1,
      tokens: tokensIn + tokensOut,
      cacheRead: num(e.cacheRead),
      costUsd: num(e.costUsd),
      durationMs: Math.max(0, num(e.endedAt) - num(e.startedAt)),
    }
    addBucket(d, one)
    d.tokensIn += tokensIn
    d.tokensOut += tokensOut
    d.cacheWrite += num(e.cacheWrite)
    for (const [into, raw] of [
      [d.byModel, e.model],
      [d.byRole, e.role],
      [d.byProject, e.project],
    ] as const) {
      const key = safeKey(raw)
      if (key !== null) addBucket(slot(into, key), one)
    }
  }
  const days = [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).slice(-DAYS_CAP)

  return { days, seen: order.slice(-SEEN_CAP) }
}

// ---------------------------------------------------------------- ranges

export type Range = '7d' | '30d' | 'all'

/** Local date `n` days before `t`. */
const daysBefore = (t: number, n: number): Date => {
  const d = new Date(t)

  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n)
}

/** The days inside the range ending today (7d / 30d count today as one of them). */
export function inRange(days: readonly DayTotals[], range: Range, now: number): DayTotals[] {
  if (range === 'all') return [...days]
  const from = localDay(daysBefore(now, range === '7d' ? 6 : 29).getTime())

  return days.filter(d => d.day >= from)
}

// ---------------------------------------------------------------- summary

const ratio = (a: number, b: number): number => (b > 0 ? Math.min(1, Math.max(0, a / b)) : 0)

export type Summary = {
  runs: number
  completed: number
  failed: number
  completionRate: number
  tokens: number
  tokensIn: number
  tokensOut: number
  cacheRead: number
  cacheWrite: number
  cacheRate: number
  costUsd: number
  costPerCompleted: number
  avgDurationMs: number
}

export function summary(days: readonly DayTotals[]): Summary {
  const b = emptyBucket()
  let tokensIn = 0
  let tokensOut = 0
  let cacheWrite = 0
  for (const d of days) {
    addBucket(b, d)
    tokensIn += d.tokensIn
    tokensOut += d.tokensOut
    cacheWrite += d.cacheWrite
  }

  return {
    runs: b.runs,
    completed: b.completed,
    failed: b.failed,
    completionRate: ratio(b.completed, b.runs),
    tokens: b.tokens,
    tokensIn,
    tokensOut,
    cacheRead: b.cacheRead,
    cacheWrite,
    cacheRate: ratio(b.cacheRead, tokensIn),
    costUsd: b.costUsd,
    costPerCompleted: b.completed > 0 ? b.costUsd / b.completed : 0,
    avgDurationMs: b.runs > 0 ? b.durationMs / b.runs : 0,
  }
}

// ---------------------------------------------------------------- activity

export type Period = 'day' | 'week' | 'month'
export type ActivityBucket = { key: string; label: string; runs: number; completed: number; failed: number; costUsd: number; tokens: number }

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const ymd = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The bucket key and label a local date falls in. */
function bucketOf(d: Date, period: Period): { key: string; label: string } {
  if (period === 'day') return { key: ymd(d), label: DAY_NAMES[d.getDay()]! }
  if (period === 'month') return { key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, label: MONTH_NAMES[d.getMonth()]! }
  // Weeks start Monday.
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7))

  return { key: ymd(mon), label: `${MONTH_NAMES[mon.getMonth()]} ${mon.getDate()}` }
}

const parseDay = (day: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)

  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** `count` buckets ending with the one holding `now`, oldest first, empty ones included. */
export function activity(days: readonly DayTotals[], period: Period, count: number, now: number): ActivityBucket[] {
  const n = Math.max(0, Math.floor(count))
  const today = new Date(now)
  const out: ActivityBucket[] = []
  for (let i = n - 1; i >= 0; i -= 1) {
    const at =
      period === 'day'
        ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
        : period === 'week'
          ? new Date(today.getFullYear(), today.getMonth(), today.getDate() - i * 7)
          : new Date(today.getFullYear(), today.getMonth() - i, 1)
    out.push({ ...bucketOf(at, period), runs: 0, completed: 0, failed: 0, costUsd: 0, tokens: 0 })
  }
  const byKey = new Map(out.map(b => [b.key, b]))
  for (const d of days) {
    const date = parseDay(d.day)
    const b = date ? byKey.get(bucketOf(date, period).key) : undefined
    if (!b) continue
    b.runs += d.runs
    b.completed += d.completed
    b.failed += d.failed
    b.costUsd += d.costUsd
    b.tokens += d.tokens
  }

  return out
}

// ---------------------------------------------------------------- breakdowns

export type Breakdown = {
  key: string
  runs: number
  completed: number
  failed: number
  completionRate: number
  tokens: number
  cacheRate: number
  costUsd: number
  costPerCompleted: number
  avgDurationMs: number
}

function breakdown(days: readonly DayTotals[], pick: (d: DayTotals) => Record<string, HistoryBucket>): Breakdown[] {
  const sums = new Map<string, HistoryBucket>()
  for (const d of days) {
    const rec = pick(d)
    for (const key of Object.keys(rec)) {
      let b = sums.get(key)
      if (!b) sums.set(key, (b = emptyBucket()))
      addBucket(b, rec[key]!)
    }
  }

  return [...sums.entries()]
    .map(([key, b]) => ({
      key,
      runs: b.runs,
      completed: b.completed,
      failed: b.failed,
      completionRate: ratio(b.completed, b.runs),
      tokens: b.tokens,
      // Buckets keep no input-token split: cache reads over all tokens.
      cacheRate: ratio(b.cacheRead, b.tokens),
      costUsd: b.costUsd,
      costPerCompleted: b.completed > 0 ? b.costUsd / b.completed : 0,
      avgDurationMs: b.runs > 0 ? b.durationMs / b.runs : 0,
    }))
    .sort((a, b) => b.costUsd - a.costUsd || b.runs - a.runs || (a.key < b.key ? -1 : 1))
}

export const byModel = (days: readonly DayTotals[]): Breakdown[] => breakdown(days, d => d.byModel)
export const byRole = (days: readonly DayTotals[]): Breakdown[] => breakdown(days, d => d.byRole)
export const byProject = (days: readonly DayTotals[]): Breakdown[] => breakdown(days, d => d.byProject)

// ---------------------------------------------------------------- failures

export type FailureRate = { key: string; failed: number; runs: number; rate: number }
export type FailurePatterns = {
  total: number
  byStatus: { status: string; count: number }[]
  byRole: FailureRate[]
  byModel: FailureRate[]
  recent: HistoryEntry[]
}

function failureRates(entries: readonly HistoryEntry[], pick: (e: HistoryEntry) => string): FailureRate[] {
  const m = new Map<string, { failed: number; runs: number }>()
  for (const e of entries) {
    const key = safeKey(pick(e))
    if (key === null) continue
    const c = m.get(key) ?? { failed: 0, runs: 0 }
    c.runs += 1
    if (e.status !== 'completed') c.failed += 1
    m.set(key, c)
  }

  return [...m.entries()]
    .filter(([, c]) => c.failed > 0)
    .map(([key, c]) => ({ key, failed: c.failed, runs: c.runs, rate: c.failed / c.runs }))
    .sort((a, b) => b.failed - a.failed || b.rate - a.rate || (a.key < b.key ? -1 : 1))
}

/** What went wrong in the runs kept: counts by status, role and model, and the latest few. */
export function failurePatterns(entries: readonly HistoryEntry[]): FailurePatterns {
  const bad = entries.filter(e => e.status !== 'completed')
  const status = new Map<string, number>()
  for (const e of bad) status.set(e.status, (status.get(e.status) ?? 0) + 1)

  return {
    total: bad.length,
    byStatus: [...status.entries()].map(([s, count]) => ({ status: s, count })).sort((a, b) => b.count - a.count || (a.status < b.status ? -1 : 1)),
    byRole: failureRates(entries, e => e.role),
    byModel: failureRates(entries, e => e.model),
    recent: [...bad].sort((a, b) => b.endedAt - a.endedAt).slice(0, 5),
  }
}

// ---------------------------------------------------------------- task text

/** The task-text levels, in the order the chip steps through them. */
export const TASK_PRIVACY: readonly TaskPrivacy[] = ['off', 'short', 'hidden']
/** Characters a short task keeps. */
export const SHORT_TASK = 40
/** A saved level, or 'off' for anything else. */
export const cleanPrivacy = (raw: unknown): TaskPrivacy => (raw === 'short' || raw === 'hidden' ? raw : 'off')

/** A run's task text at a level: whole, its first 40 characters and '…', or ''. Applying it twice changes nothing more. */
export function taskText(description: unknown, level: TaskPrivacy): string {
  const text = typeof description === 'string' ? description : ''
  if (level === 'hidden') return ''
  if (level === 'off') return text
  const chars = Array.from(text.trim())

  return chars.length <= SHORT_TASK ? chars.join('') : `${chars.slice(0, SHORT_TASK).join('').trimEnd()}…`
}

// ---------------------------------------------------------------- CSV

export const CSV_HEADER = [
  'ended_at',
  'name',
  'role',
  'type',
  'model',
  'effort',
  'status',
  'project',
  'steps',
  'tokens_in',
  'tokens_out',
  'cache_read',
  'cache_write',
  'cost_usd',
  'duration_s',
  'description',
] as const

/** One text cell: formula starts neutralized, then quoted when RFC 4180 needs it. */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`

  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const numCell = (n: unknown): string => (typeof n === 'number' && Number.isFinite(n) ? String(n) : '0')

/** The runs as CSV (CRLF lines): a header, then one row per run; the task text at `level`. */
export function runsCsv(entries: readonly HistoryEntry[], level: TaskPrivacy = 'off'): string {
  const rows = entries.map(e => {
    const ended = Number.isFinite(e.endedAt) && e.endedAt > 0 ? new Date(e.endedAt).toISOString() : ''
    const secs = Math.max(0, Math.round(((e.endedAt || 0) - (e.startedAt || 0)) / 100) / 10)

    return [
      csvCell(ended),
      csvCell(e.name),
      csvCell(e.role),
      csvCell(e.type),
      csvCell(e.model),
      csvCell(e.effort),
      csvCell(e.status),
      csvCell(e.project),
      numCell(e.steps),
      numCell(e.tokensIn),
      numCell(e.tokensOut),
      numCell(e.cacheRead),
      numCell(e.cacheWrite),
      (Number.isFinite(e.costUsd) ? e.costUsd : 0).toFixed(4),
      String(secs),
      csvCell(taskText(e.description, level)),
    ].join(',')
  })

  return [CSV_HEADER.join(','), ...rows].join('\r\n') + '\r\n'
}
