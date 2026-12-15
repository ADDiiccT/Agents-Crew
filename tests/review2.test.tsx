// Regression tests for the 0.4.0 review: progress compaction (the store must
// not grow one award per agent forever), level-up toasts attributed once when
// two writers race, 'Next:' never naming a milestone already met, and the band
// above the prompt never wearing a mix-in the role hasn't unlocked.
import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

import type { HistoryEntry } from '../types'
import { agentLook } from '../hooks/looks'
import { ITEM_BY_ID } from '../hooks/wardrobe/index'
import { DEFAULT_STYLES } from '../hooks/roles'
import {
  KEEP_AWARDS,
  award,
  compactProgress,
  mergeProgress,
  nextUnlocks,
  normalizeProgress,
  roleLevels,
  roleXp,
  totalXp,
  xpForLevel,
} from '../hooks/xp'
import type { Award, Progress } from '../hooks/xp'
import { held, put, putAsMod } from './sealed'

const DAY = 86_400_000
const ROLES = ['Explore', 'general-purpose', 'Plan', 'reviewer']

/** `n` awards, one a ~30 minutes apart (~50 a day), ids a0..a(n-1), oldest first. */
function many(n: number, t0 = 1_700_000_000_000): Progress {
  const awards: Record<string, Award> = {}
  for (let i = 0; i < n; i++) {
    awards[`agent-${i.toString(16).padStart(12, '0')}`] = {
      role: ROLES[i % ROLES.length]!,
      xp: 60 + (i % 50),
      at: t0 + i * 1_728_000,
      why: ['completed +40', `tokens +${20 + (i % 40)}`],
    }
  }

  return { awards, firsts: ['role:Explore'], streak: { day: '2026-12-14', count: 2 } }
}

const newest = (p: Progress): number => Math.max(...Object.values(p.awards).map(a => a.at))

const entryFor = (id: string, a: Award): HistoryEntry => ({
  id,
  name: 'Scout',
  role: a.role,
  type: a.role,
  description: 'x',
  status: 'completed',
  model: '',
  effort: '',
  steps: 1,
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
  startedAt: a.at - 1000,
  endedAt: a.at,
})

test('20k agents of progress compact to a bounded store value with the same XP and levels', () => {
  const full = many(20_000)
  const now = newest(full) + DAY
  const size = JSON.stringify(full).length
  // ~105 bytes an award: 20k agents is half the whole store's 4 MiB.
  expect(size).toBeGreaterThan(2_000_000)

  const small = compactProgress(full, now)
  expect(Object.keys(small.awards).length).toBe(KEEP_AWARDS)
  expect(JSON.stringify(small).length).toBeLessThan(150_000)
  expect(totalXp(small)).toBe(totalXp(full))
  for (const role of ROLES) expect(roleXp(small, role)).toBe(roleXp(full, role))
  expect(roleLevels(small)).toEqual(roleLevels(full))
  // Read back from the store as is.
  expect(normalizeProgress(JSON.parse(JSON.stringify(small)))).toEqual(small)
  // Under the threshold nothing changes (no write churn).
  expect(compactProgress(small, now)).toBe(small)
})

test('compaction never folds an award from the last 7 days', () => {
  const full = many(3000) // ~60 days at ~50 a day
  const now = newest(full)
  // Pretend all of them ended this week: nothing may fold.
  const recent: Progress = { ...full, awards: Object.fromEntries(Object.entries(full.awards).map(([id, a], i) => [id, { ...a, at: now - i * 60_000 }])) }
  expect(compactProgress(recent, now)).toBe(recent)
})

test('a compacted copy merged with a stale full copy (another session) counts no agent twice', () => {
  const full = many(5000)
  const now = newest(full) + DAY
  const small = compactProgress(full, now)
  // The stale session finished one more agent meanwhile.
  const extra: Award = { role: 'Plan', xp: 77, at: now, why: [] }
  const stale: Progress = { ...full, awards: { ...full.awards, 'agent-late': extra } }
  const want = totalXp(full) + 77
  expect(totalXp(mergeProgress(small, stale))).toBe(want)
  expect(totalXp(mergeProgress(stale, small))).toBe(want)
  // Merging again changes nothing.
  const merged = mergeProgress(small, stale)
  expect(totalXp(mergeProgress(merged, stale))).toBe(want)
  expect(totalXp(mergeProgress(merged, small))).toBe(want)
  // A value with old awards next to the bank reads without them.
  expect(totalXp(normalizeProgress({ ...stale, banked: small.banked }))).toBe(want)
})

test('two sessions compacting different award sets never count an agent twice', () => {
  const base = many(4000)
  const now = newest(base) + DAY
  const a = compactProgress({ ...base, awards: { ...base.awards, 'only-a': { role: 'Explore', xp: 50, at: now, why: [] } } }, now)
  const b = compactProgress({ ...base, awards: { ...base.awards, 'only-b': { role: 'Explore', xp: 70, at: now + 1, why: [] } } }, now + 1)
  const merged = mergeProgress(a, b)
  expect(totalXp(merged)).toBeLessThanOrEqual(totalXp(base) + 120)
  expect(Object.hasOwn(merged.awards, 'only-a') && Object.hasOwn(merged.awards, 'only-b')).toBe(true)
})

test('an agent whose award was folded away is not awarded again (backfill or live)', () => {
  const full = many(5000)
  const now = newest(full) + DAY
  const small = compactProgress(full, now)
  const [oldId, oldAward] = Object.entries(full.awards)[0]!
  expect(Object.hasOwn(small.awards, oldId)).toBe(false)
  const again = award(small, [entryFor(oldId, oldAward)], { now })
  expect(totalXp(again.progress)).toBe(totalXp(small))
  expect(again.events).toEqual([])
})

test("'Next' never names a milestone the history already meets (Golden idol at 10 / 10)", () => {
  const explore = (n: number): HistoryEntry[] =>
    Array.from({ length: n }, (_, i) => ({ ...entryFor(`e${i}`, { role: 'Explore', xp: 0, at: 1000 + i, why: [] }), type: 'Explore' }))
  const ctx = (n: number) => ({ progress: { awards: {}, firsts: [], streak: { day: '', count: 0 } }, unlocked: [], history: explore(n), crew: [] })
  const idol = (n: number) => nextUnlocks('Explore', ctx(n), 500).filter(u => ITEM_BY_ID.get(u.itemId)?.unlock === 'explorer-10')
  expect(idol(9).length).toBeGreaterThan(0)
  expect(idol(9)[0]!.text).toContain('9 / 10')
  expect(idol(10)).toEqual([])
  expect(idol(12)).toEqual([])
})

// ---- wired through the mod ----

const paneProps = { title: 'Agent Crew', isFocused: false, bodyColumns: 80, placement: 'dock', scroll: { offset: 0, bodyRows: 1000 }, view: {} } as const
const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const
const turnEnd = (agentId: string) => ({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId }) as never

function info(over: Partial<AgentInfo>): AgentInfo {
  return {
    id: 'a1',
    description: 'job',
    type: 'Explore',
    status: 'running',
    kind: 'local_agent',
    taskStatus: 'running',
    label: 'job',
    startTime: 0,
    cwd: '/',
    tokenCount: 0,
    tokenSamples: [],
    hasRow: true,
    ...over,
  }
}

type World = {
  stored: Record<string, unknown>
  toasts: string[]
  agents: AgentInfo[]
  /** Runs once, just before the next versioned write of `key` lands: another session writing first. */
  race: { key: string; run: () => void } | undefined
  bump: (key: string, value: unknown) => void
}

// A versioned in-memory store (as in review.test.tsx); spawns get ids s1, s2, …
function engine(on: On, entries: Record<string, unknown> = {}): World {
  const versions: Record<string, number> = {}
  const w: World = {
    stored: { ...entries },
    toasts: [],
    agents: [],
    race: undefined,
    bump: (key, value) => {
      putAsMod(w.stored, key, value)
      versions[key] = (versions[key] ?? 0) + 1
    },
  }
  for (const key of Object.keys(w.stored)) versions[key] = 1
  let spawned = 0
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) => (e.isVersioned ? ({ value: held(w.stored, e.key), version: versions[e.key] ?? 0 }) as never : { value: held(w.stored, e.key) }))
  on('store.set', (_, e) => {
    if (w.race && w.race.key === e.key && e.ifVersion !== undefined) {
      const { run } = w.race
      w.race = undefined
      run()
    }
    const version = versions[e.key] ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
    put(w.stored, e.key, e.value)
    versions[e.key] = version + 1

    return { value: { isSet: true, version: version + 1 } }
  })
  on('store.keys', () => ({ value: Object.keys(w.stored) }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', ($, e, next) => {
    w.toasts.push((e as { text: string }).text)

    return next(e)
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', (_, e) => {
    spawned += 1
    const id = `s${spawned}`
    const ev = e as unknown as { subagentType: string; description: string }
    w.agents.push(info({ id, type: ev.subagentType, description: ev.description, label: ev.description }))

    return { model: 'claude-haiku-5-5', agentId: id }
  })
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: w.agents }))

  return w
}

async function spawn($: any, w: World, type = 'Explore'): Promise<string> {
  await $.agent.spawn({ prompt: 'x', description: `job ${w.agents.length + 1}`, subagentType: type } as never)
  const id = w.agents[w.agents.length - 1]!.id
  await $.turn.complete(turnEnd(id))

  return id
}

const FIRSTS = ['role:Explore', 'role:Plan', 'role:general-purpose', 'model:haiku', 'model:sonnet', 'model:opus']

test('a level another session crossed while this one was saving is not toasted here too', async ($, on) => {
  const seed: Progress = { awards: { seed: { role: 'Explore', xp: xpForLevel(2) - 10, at: 1, why: [] } }, firsts: FIRSTS, streak: { day: '', count: 0 } }
  const w = engine(on, { progress: seed })
  await $.session.start(start)
  const id = await spawn($, w)

  // Between this session's read and its write, another session saves an
  // Explore agent that takes the role to level 2 (and toasts it there).
  w.race = {
    key: 'progress',
    run: () => w.bump('progress', { ...seed, awards: { ...seed.awards, elsewhere: { role: 'Explore', xp: 30, at: 5000, why: [] } } }),
  }
  w.agents = w.agents.map(a => (a.id === id ? { ...a, status: 'completed', taskStatus: 'completed' } : a)) as AgentInfo[]
  await $.turn.complete(turnEnd(id))

  expect(w.race).toBeUndefined()
  expect(w.toasts.filter(t => t.startsWith('⬆️'))).toEqual([])
  const stored = normalizeProgress(w.stored.progress)
  expect(Object.keys(stored.awards).sort()).toEqual(['elsewhere', 'seed', id].sort())
})

test('the band above the prompt never wears a mix-in the role has not unlocked', async ($, on) => {
  const helmet = ITEM_BY_ID.get('fantasy-knight-helmet')!
  const explore = { ...DEFAULT_STYLES.Explore!, mixins: [helmet.id] }
  const w = engine(on, { styles: { Explore: explore } })
  await $.session.start(start)
  const ids: string[] = []
  for (let i = 0; i < 6; i++) ids.push(await spawn($, w))
  // Unfiltered, at least one of these agents would pick the (epic, level 10) helmet.
  expect(ids.some(id => agentLook(explore, id).look.hat === helmet.id)).toBe(true)

  const band = await $.ui.mount({ plugin: 'agent-crew', component: 'AbovePrompt', surface: 'desktop', props: {} as never })
  const texts = (await (band as unknown as { findAll: (q: { type: string }) => Promise<{ text: string }[]> }).findAll({ type: 'Text' })).map(t => t.text)
  expect(texts.some(t => /job|Scout|%/.test(t))).toBe(true)
  expect(texts.some(t => t.includes(helmet.emoji))).toBe(false)
  await band.unmount()

  // The card pane and the band agree.
  const pane = await $.ui.mount({ plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew', surface: 'terminal', props: paneProps })
  const paneTexts = (await (pane as unknown as { findAll: (q: { type: string }) => Promise<{ text: string }[]> }).findAll({ type: 'Text' })).map(t => t.text)
  expect(paneTexts.some(t => t.includes(helmet.emoji))).toBe(false)
  await pane.unmount()
})
