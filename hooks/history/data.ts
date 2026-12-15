// The History pane's saved data: daily rollups kept beside the runs list,
// the clear, the task-text setting and the CSV export. The pure maths is in
// ./stats.ts.

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { DayTotals, DaysRecord, HistoryBucket, HistoryEntry, TaskPrivacy } from '../../types'
import { sealedGet, sealedUpdate } from '../state'
import { SEEN_CAP, cleanPrivacy, emptyDays, rollup, runsCsv, safeKey } from './stats'

type $ = EngineInterface

/** Runs kept in the crew history (and so in the CSV). */
export const HISTORY_KEEP = 500

// Each file declares its own copy of an atom (same key, default and shape).
const history = atom({ plugin: 'agent-crew', key: 'history' } as const, [], { shape: 'history-2' })
const historyDays = atom({ plugin: 'agent-crew', key: 'historyDays' } as const, { days: [], seen: [] }, { shape: 'historyDays-1' })
const taskPrivacy = atom({ plugin: 'agent-crew', key: 'taskPrivacy' } as const, 'off')

/** The store key of the task-text setting (plain, not sealed: it earns nothing). */
export const PRIVACY_KEY = 'taskPrivacy'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const num0 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const DAY = /^\d{4}-\d{2}-\d{2}$/

function cleanBucket(raw: unknown): HistoryBucket {
  const r = isObj(raw) ? raw : {}

  return {
    runs: num0(r.runs),
    completed: num0(r.completed),
    failed: num0(r.failed),
    tokens: num0(r.tokens),
    cacheRead: num0(r.cacheRead),
    costUsd: num0(r.costUsd),
    durationMs: num0(r.durationMs),
  }
}

function cleanSlices(raw: unknown): Record<string, HistoryBucket> {
  const out: Record<string, HistoryBucket> = {}
  if (!isObj(raw)) return out
  for (const [k, v] of Object.entries(raw)) if (safeKey(k) === k && isObj(v)) out[k] = cleanBucket(v)

  return out
}

/** Saved rollups as a valid record: malformed days and ids are dropped, repeats merged away. */
export function cleanDays(raw: unknown): DaysRecord {
  if (!isObj(raw)) return emptyDays()
  const byDay = new Map<string, DayTotals>()
  if (Array.isArray(raw.days)) {
    for (const d of raw.days) {
      if (!isObj(d) || typeof d.day !== 'string' || !DAY.test(d.day) || byDay.has(d.day)) continue
      byDay.set(d.day, {
        ...cleanBucket(d),
        day: d.day,
        tokensIn: num0(d.tokensIn),
        tokensOut: num0(d.tokensOut),
        cacheWrite: num0(d.cacheWrite),
        byModel: cleanSlices(d.byModel),
        byRole: cleanSlices(d.byRole),
        byProject: cleanSlices(d.byProject),
      })
    }
  }
  const seen = Array.isArray(raw.seen) ? [...new Set(raw.seen.filter((s): s is string => typeof s === 'string' && s !== ''))] : []

  return { days: [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)), seen: seen.slice(-SEEN_CAP) }
}

/** Counts finished runs into the saved daily rollups (each run once, across sessions) and the atom. */
export async function recordDays($: $, entries: readonly HistoryEntry[]): Promise<DaysRecord> {
  const saved = await sealedUpdate($, 'days', held => rollup(cleanDays(held), entries))
  await update($, historyDays, () => saved)

  return saved
}

/** At startup: loads the saved rollups; with none yet, counts the runs already in the history. */
export async function loadDays($: $, runs: readonly HistoryEntry[]): Promise<DaysRecord> {
  const stored = cleanDays(await sealedGet($, 'days').catch(() => undefined))
  if (stored.days.length > 0 || stored.seen.length > 0) {
    await update($, historyDays, () => stored)

    return stored
  }
  if (runs.length === 0) {
    await update($, historyDays, () => stored)

    return stored
  }

  return recordDays($, runs)
}

/** Empties the runs and the totals. XP, unlocks and looks are not touched. */
export async function clearStats($: $): Promise<void> {
  await update($, history, () => [])
  await sealedUpdate($, 'history', () => [])
  await update($, historyDays, () => emptyDays())
  await sealedUpdate($, 'days', () => emptyDays())
}

// ---------------------------------------------------------------- task text

/**
 * The task-text setting as saved now (another session may have changed it),
 * kept in step in this session; this session's when the store has none.
 */
export async function privacyNow($: $): Promise<TaskPrivacy> {
  const saved = await $.store.get(PRIVACY_KEY).catch(() => undefined)
  if (saved === undefined) return cleanPrivacy(await read($, taskPrivacy))
  const level = cleanPrivacy(saved)
  if ((await read($, taskPrivacy)) !== level) await update($, taskPrivacy, () => level)

  return level
}

/** Saves the task-text setting; it applies to runs that end from now on, and to what the pane and CSV show. */
export async function setPrivacy($: $, level: TaskPrivacy): Promise<void> {
  await update($, taskPrivacy, () => level)
  await $.store.set(PRIVACY_KEY, level)
}

/** Removes the task text from every kept run (runs, totals and XP stay); returns how many runs had some. */
export async function eraseTaskText($: $): Promise<number> {
  const strip = <T>(list: readonly T[]): { list: T[]; count: number } => {
    let count = 0
    const out = list.map(h => {
      if (!isObj(h) || typeof h.description !== 'string' || h.description === '') return h
      count += 1

      return { ...h, description: '' }
    })

    return { list: out, count }
  }
  let count = 0
  // Signed again by the mod, so the seal stays whole (no Modded mark).
  await sealedUpdate($, 'history', held => {
    const done = strip(Array.isArray(held) ? held : [])
    count = done.count

    return done.list
  })
  let shown = 0
  await update($, history, list => {
    const done = strip(list)
    shown = done.count

    return done.count > 0 ? done.list : list
  })

  return Math.max(count, shown)
}

/** The project folder's name ('' when unknown). */
export async function projectName($: $): Promise<string> {
  try {
    const root = String(await $.session.root())

    return root.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? ''
  } catch {
    return ''
  }
}

/** Writes the kept runs to `<project>/.claude/crew-history-YYYY-MM-DD.csv` and returns its path. */
export async function exportCsv($: $): Promise<string> {
  const root = String(await $.session.root()).replace(/[\\/]+$/, '')
  const d = new Date(await $.clock.now())
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const path = `${root}/.claude/crew-history-${day}.csv`
  // $.fs.write creates the directory as needed.
  await $.fs.write(path, runsCsv(await read($, history), cleanPrivacy(await read($, taskPrivacy))))

  return path
}
