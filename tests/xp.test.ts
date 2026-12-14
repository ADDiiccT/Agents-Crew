import { expect, test } from 'claude-code/testing'

import type { Item, Slot, Tier, UnlockId } from '../hooks/wardrobe/canvas'
import {
  agentXpPreview,
  award,
  backfill,
  crewLevelInfo,
  crewStep,
  dayKey,
  emptyProgress,
  itemAvailable,
  LEVEL_FOR_TIER,
  levelInfo,
  mergeProgress,
  milestoneFraction,
  nextUnlocks,
  normalizeProgress,
  rankFor,
  requirementText,
  roleLevels,
  roleXp,
  streakInfo,
  tierOf,
  tokenXp,
  totalXp,
  xpForLevel,
} from '../hooks/xp'
import type { Progress, ProgressEvent, XpContext } from '../hooks/xp'
import type { HistoryEntry } from '../types'

// Local-time noon on a day of January 2026 (day 1 = Jan 1).
const DAY = (d: number, hour = 12): number => new Date(2026, 0, d, hour).getTime()

let seq = 0
const entry = (over: Partial<HistoryEntry> = {}): HistoryEntry => {
  seq += 1

  return {
    id: `a${seq}`,
    name: 'Scout',
    role: 'Explore',
    type: 'Explore',
    description: '',
    status: 'completed',
    model: '',
    effort: '',
    steps: 5,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    startedAt: DAY(1) - 1000,
    endedAt: DAY(1),
    ...over,
  }
}

// One award's XP, for an entry on top of progress.
const xpOf = (p: Progress, e: HistoryEntry): number => award(p, [e]).progress.awards[e.id]!.xp

// Progress where firsts for role Explore and every family are already taken and the streak sits on day 1.
const seasoned = (): Progress => ({
  awards: {},
  firsts: ['role:Explore', 'role:Plan', 'model:haiku', 'model:sonnet', 'model:opus', 'model:fable'],
  streak: { day: dayKey(DAY(1)), count: 1 },
})

// ---- rules ----

test('finish: completed +40, failed and killed +10', () => {
  const p = seasoned()
  expect(xpOf(p, entry({ status: 'completed' }))).toBe(40)
  expect(xpOf(p, entry({ status: 'failed' }))).toBe(10)
  expect(xpOf(p, entry({ status: 'killed' }))).toBe(10)
})

test('tokens: diminishing and capped at 60', () => {
  expect(tokenXp(0)).toBe(0)
  expect(tokenXp(20_000)).toBe(12)
  expect(tokenXp(60_000)).toBe(24)
  expect(tokenXp(140_000)).toBe(36)
  expect(tokenXp(10_000_000)).toBe(60)
  expect(tokenXp(-5)).toBe(0)
  expect(tokenXp(Number.NaN)).toBe(0)
  // Diminishing: each extra 20k is worth less.
  expect(tokenXp(40_000) - tokenXp(20_000)).toBeLessThan(tokenXp(20_000))
  for (let t = 0; t < 2_000_000; t += 50_000) expect(tokenXp(t + 50_000)).toBeGreaterThanOrEqual(tokenXp(t))
  // tokensIn + tokensOut together
  expect(xpOf(seasoned(), entry({ tokensIn: 50_000, tokensOut: 10_000 }))).toBe(64)
})

test('agentXpPreview is finish plus tokens only', () => {
  expect(agentXpPreview({ status: 'completed', tokensIn: 40_000, tokensOut: 20_000 })).toBe(64)
  expect(agentXpPreview({ status: 'failed', tokensIn: 0, tokensOut: 0 })).toBe(10)
  expect(agentXpPreview({ status: 'killed', tokensIn: 1e9, tokensOut: 0 })).toBe(70)
})

test('firsts: once per role, once per model family', () => {
  const p0: Progress = { ...seasoned(), firsts: [] }
  const a = entry({ role: 'Plan', type: 'Plan', model: 'claude-opus-4-1' })
  const b = entry({ role: 'Plan', type: 'Plan', model: 'claude-opus-5-5[1m]', endedAt: DAY(1) + 1 })
  const c = entry({ role: 'Explore', model: 'us.anthropic.claude-opus-4-1-20250805-v1:0', endedAt: DAY(1) + 2 })
  const d = entry({ role: 'Explore', model: 'claude-haiku-5-5', endedAt: DAY(1) + 3 })
  const { progress } = award(p0, [d, c, b, a])
  expect(progress.awards[a.id]!.xp).toBe(40 + 50 + 30)
  expect(progress.awards[a.id]!.why).toContain('first Plan +50')
  expect(progress.awards[a.id]!.why).toContain('first opus +30')
  expect(progress.awards[b.id]!.xp).toBe(40)
  expect(progress.awards[c.id]!.xp).toBe(40 + 50)
  expect(progress.awards[d.id]!.xp).toBe(40 + 30)
  expect([...progress.firsts].sort()).toEqual(['model:haiku', 'model:opus', 'role:Explore', 'role:Plan'])
  // Unknown families earn nothing.
  expect(xpOf(progress, entry({ model: 'gpt-4' }))).toBe(40)
})

test('role falls back to the type when an entry has none', () => {
  const e = entry({ role: '', type: 'code-reviewer' })
  const { progress } = award(seasoned(), [e])
  expect(progress.awards[e.id]!.role).toBe('reviewer')
})

test('streak: consecutive days grow the bonus, capped at 50; a missed day resets it', () => {
  let p: Progress = { ...seasoned(), streak: { day: '', count: 0 } }
  const bonus = (day: number, hour = 9): number => {
    const e = entry({ endedAt: DAY(day, hour) })
    p = award(p, [e]).progress

    return p.awards[e.id]!.xp - 40
  }
  expect(bonus(1)).toBe(0) // day 1: no streak yet
  expect(bonus(1, 15)).toBe(0) // same day again
  expect(bonus(2)).toBe(20)
  expect(bonus(2, 18)).toBe(0) // only the first agent of a day
  expect(bonus(3)).toBe(30)
  expect(bonus(4)).toBe(40)
  expect(bonus(5)).toBe(50)
  expect(bonus(6)).toBe(50) // cap
  expect(p.streak).toEqual({ day: dayKey(DAY(6)), count: 6 })
  expect(bonus(8)).toBe(0) // missed day 7
  expect(p.streak.count).toBe(1)
  expect(bonus(9)).toBe(20)
})

test('streak: crosses month boundaries and ignores late older entries', () => {
  let p: Progress = { ...seasoned(), streak: { day: '2026-01-31', count: 3 } }
  const e = entry({ endedAt: new Date(2026, 1, 1, 10).getTime() })
  p = award(p, [e]).progress
  expect(p.awards[e.id]!.xp).toBe(40 + 40)
  expect(p.streak).toEqual({ day: '2026-02-01', count: 4 })
  const old = entry({ endedAt: DAY(20) })
  p = award(p, [old]).progress
  expect(p.awards[old.id]!.xp).toBe(40)
  expect(p.streak).toEqual({ day: '2026-02-01', count: 4 })
})

test('streakInfo: alive today or yesterday only', () => {
  const p: Progress = { ...emptyProgress(), streak: { day: dayKey(DAY(10)), count: 4 } }
  expect(streakInfo(p, DAY(10, 23))).toEqual({ count: 4, alive: true })
  expect(streakInfo(p, DAY(11, 8))).toEqual({ count: 4, alive: true })
  expect(streakInfo(p, DAY(12, 8))).toEqual({ count: 0, alive: false })
  expect(streakInfo(emptyProgress(), DAY(1))).toEqual({ count: 0, alive: false })
})

// ---- award bookkeeping ----

test('award is idempotent and pure', () => {
  const list = [entry({ tokensIn: 30_000 }), entry({ endedAt: DAY(2) }), entry({ endedAt: DAY(3), status: 'failed' })]
  const p0 = emptyProgress()
  const once = award(p0, list).progress
  const twice = award(once, list)
  expect(twice.progress).toEqual(once)
  expect(twice.events).toEqual([])
  expect(p0).toEqual(emptyProgress())
  // Duplicate ids in one batch count once.
  const dup = award(emptyProgress(), [list[0]!, list[0]!]).progress
  expect(Object.keys(dup.awards)).toHaveLength(1)
  // Deterministic regardless of input order.
  expect(award(emptyProgress(), [...list].reverse()).progress).toEqual(once)
})

test('award skips entries without an id', () => {
  const bad = { ...entry(), id: '' }
  expect(award(emptyProgress(), [bad]).progress.awards).toEqual({})
})

test('merge: two sessions union with no double count', () => {
  const shared = entry({ tokensIn: 60_000 })
  const onlyA = entry({ endedAt: DAY(2), role: 'Plan', type: 'Plan' })
  const onlyB = entry({ endedAt: DAY(3), model: 'claude-sonnet-4-5' })
  const base = award(emptyProgress(), [shared]).progress
  const a = award(base, [onlyA]).progress
  const b = award(base, [onlyB]).progress
  const m = mergeProgress(a, b)
  expect(Object.keys(m.awards).sort()).toEqual([shared.id, onlyA.id, onlyB.id].sort())
  expect(totalXp(m)).toBe(totalXp(base) + (totalXp(a) - totalXp(base)) + (totalXp(b) - totalXp(base)))
  expect(m.firsts).toContain('role:Plan')
  expect(m.firsts).toContain('model:sonnet')
  expect(new Set(m.firsts).size).toBe(m.firsts.length)
  expect(m.streak.day).toBe(dayKey(DAY(3)))
  const ba = mergeProgress(b, a)
  expect(ba.awards).toEqual(m.awards)
  expect([...ba.firsts].sort()).toEqual([...m.firsts].sort())
  expect(ba.streak).toEqual(m.streak)
  expect(totalXp(mergeProgress(m, m))).toBe(totalXp(m))
  // Awarding again after the merge adds nothing.
  expect(award(m, [shared, onlyA, onlyB]).progress).toEqual(m)
  // Same day: the higher count.
  const s1: Progress = { ...emptyProgress(), streak: { day: '2026-01-05', count: 2 } }
  const s2: Progress = { ...emptyProgress(), streak: { day: '2026-01-05', count: 5 } }
  expect(mergeProgress(s1, s2).streak.count).toBe(5)
})

test('normalizeProgress tolerates garbage', () => {
  expect(normalizeProgress(undefined)).toEqual(emptyProgress())
  expect(normalizeProgress(null)).toEqual(emptyProgress())
  expect(normalizeProgress('xp')).toEqual(emptyProgress())
  expect(normalizeProgress([1, 2])).toEqual(emptyProgress())
  const p = normalizeProgress({
    awards: {
      good: { role: 'Explore', xp: 64, at: 5, why: ['completed +40', 3] },
      noRole: { xp: 5 },
      negative: { role: 'Plan', xp: -1 },
      nan: { role: 'Plan', xp: Number.NaN },
      str: 'nope',
    },
    firsts: ['role:Explore', 7, '', 'role:Explore'],
    streak: { day: 'yesterday', count: 3 },
  })
  expect(p).toEqual({
    awards: { good: { role: 'Explore', xp: 64, at: 5, why: ['completed +40'] } },
    firsts: ['role:Explore'],
    streak: { day: '', count: 0 },
  })
  const round = award(emptyProgress(), [entry()]).progress
  expect(normalizeProgress(JSON.parse(JSON.stringify(round)))).toEqual(round)
})

// ---- levels ----

test('level curve: level 1 at 0, monotonic, boundaries exact', () => {
  expect(levelInfo(0)).toEqual({ level: 1, into: 0, needed: 140, progress: 0 })
  expect(levelInfo(-50).level).toBe(1)
  expect(levelInfo(139).level).toBe(1)
  expect(levelInfo(140).level).toBe(2)
  expect(levelInfo(140).into).toBe(0)
  const l5 = xpForLevel(5)
  expect(levelInfo(l5 - 1).level).toBe(4)
  expect(levelInfo(l5).level).toBe(5)
  expect(levelInfo(xpForLevel(10)).level).toBe(10)
  let last = 1
  let lastNeed = 0
  for (let xp = 0; xp < 40_000; xp += 37) {
    const info = levelInfo(xp)
    expect(info.level).toBeGreaterThanOrEqual(last)
    expect(info.progress).toBeGreaterThanOrEqual(0)
    expect(info.progress).toBeLessThan(1)
    if (info.level > last) {
      expect(info.needed).toBeGreaterThan(lastNeed)
      lastNeed = info.needed
    }
    last = info.level
  }
  expect(levelInfo(1e12).level).toBeLessThanOrEqual(999)
})

test('crew curve is steeper than the role curve', () => {
  expect(crewLevelInfo(0).level).toBe(1)
  expect(crewLevelInfo(250).level).toBe(2)
  for (const lv of [3, 5, 10, 20]) expect(xpForLevel(lv, crewStep)).toBeGreaterThan(xpForLevel(lv))
  expect(crewLevelInfo(xpForLevel(7, crewStep)).level).toBe(7)
  expect(crewLevelInfo(xpForLevel(7, crewStep) - 1).level).toBe(6)
  for (const xp of [1000, 5000, 20_000, 100_000]) expect(crewLevelInfo(xp).level).toBeLessThan(levelInfo(xp).level)
})

test('ranks by level', () => {
  expect(rankFor(1)).toBe('Recruit')
  expect(rankFor(2)).toBe('Recruit')
  expect(rankFor(3)).toBe('Scout')
  expect(rankFor(5)).toBe('Veteran')
  expect(rankFor(9)).toBe('Expert')
  expect(rankFor(10)).toBe('Elite')
  expect(rankFor(15)).toBe('Master')
  expect(rankFor(40)).toBe('Legend')
})

test('roleXp, totalXp and roleLevels', () => {
  const p: Progress = {
    ...emptyProgress(),
    awards: {
      a: { role: 'Explore', xp: 1000, at: 0, why: [] },
      b: { role: 'Explore', xp: 300, at: 0, why: [] },
      c: { role: 'Plan', xp: 50, at: 0, why: [] },
    },
  }
  expect(roleXp(p, 'Explore')).toBe(1300)
  expect(roleXp(p, 'nobody')).toBe(0)
  expect(totalXp(p)).toBe(1350)
  expect(roleLevels(p)).toEqual({ Explore: 5, Plan: 1 })
})

// ---- events ----

const typical = (over: Partial<HistoryEntry> = {}): HistoryEntry =>
  entry({ tokensIn: 45_000, tokensOut: 15_000, model: 'claude-sonnet-4-5', ...over })

test('tier events fire exactly when crossing levels 5 and 10', () => {
  let p = emptyProgress()
  const all: ProgressEvent[] = []
  const tierAt: Record<string, number> = {}
  for (let i = 0; i < 120; i++) {
    const r = award(p, [typical({ endedAt: DAY(1) + i })])
    p = r.progress
    for (const ev of r.events) {
      all.push(ev)
      if (ev.kind === 'tier') tierAt[ev.tier] = levelInfo(roleXp(p, 'Explore')).level
    }
  }
  const tiers = all.filter(e => e.kind === 'tier')
  expect(tiers).toEqual([
    { kind: 'tier', role: 'Explore', tier: 'rare' },
    { kind: 'tier', role: 'Explore', tier: 'epic' },
  ])
  expect(tierAt.rare).toBe(LEVEL_FOR_TIER.rare)
  expect(tierAt.epic).toBe(LEVEL_FOR_TIER.epic)
  const levels = all.filter(e => e.kind === 'role-level').map(e => (e.kind === 'role-level' ? e.level : 0))
  expect(levels).toEqual(levels.map((_, i) => i + 2))
  expect(all.some(e => e.kind === 'crew-level')).toBe(true)
})

test('one batch crossing both tiers fires both, and quiet/backfill fire none', () => {
  const list = Array.from({ length: 90 }, (_, i) => typical({ endedAt: DAY(1) + i }))
  const loud = award(emptyProgress(), list)
  expect(loud.events.filter(e => e.kind === 'tier')).toHaveLength(2)
  expect(loud.events.filter(e => e.kind === 'role-level')).toHaveLength(1)
  expect(loud.events.filter(e => e.kind === 'crew-level')).toHaveLength(1)
  const quiet = award(emptyProgress(), list, { quiet: true })
  expect(quiet.events).toEqual([])
  expect(quiet.progress).toEqual(loud.progress)
  expect(backfill(emptyProgress(), list)).toEqual(loud.progress)
})

// ---- tuning ----

// n typical Explore agents (~60k tokens), spread `perDay` a day.
const simulate = (n: number, perDay: number): Progress =>
  backfill(
    emptyProgress(),
    Array.from({ length: n }, (_, i) => typical({ endedAt: DAY(1 + Math.floor(i / perDay), 9) + i * 60_000 })),
  )

test('tuning: ~20 typical agents reach level 5, ~75 reach level 10', () => {
  expect(agentXpPreview(typical())).toBe(64)
  const lv20 = levelInfo(roleXp(simulate(20, 5), 'Explore')).level
  expect(lv20).toBeGreaterThanOrEqual(4)
  expect(lv20).toBeLessThanOrEqual(6)
  const lv15 = levelInfo(roleXp(simulate(15, 5), 'Explore')).level
  expect(lv15).toBeLessThan(5)
  const lv75 = levelInfo(roleXp(simulate(75, 8), 'Explore')).level
  expect(lv75).toBeGreaterThanOrEqual(9)
  expect(lv75).toBeLessThanOrEqual(11)
  const lv60 = levelInfo(roleXp(simulate(60, 8), 'Explore')).level
  expect(lv60).toBeLessThan(10)
  // The crew level moves, but slower.
  const crew = crewLevelInfo(totalXp(simulate(75, 8))).level
  expect(crew).toBeGreaterThan(3)
  expect(crew).toBeLessThan(lv75)
})

// ---- items ----

const item = (id: string, slot: Slot, unlock?: UnlockId): Item => ({
  id,
  slot,
  theme: 'basic',
  label: id,
  emoji: '*',
  layers: [],
  ...(unlock ? { unlock } : {}),
})
const ITEMS: Item[] = [
  item('basic-clay', 'body'),
  item('basic-eyes-dot', 'eyes'),
  item('t-common', 'hat'),
  item('t-rare', 'hat'),
  item('t-epic', 'hat'),
  item('t-legend', 'hat', 'explorer-10'),
  item('t-legend-opus', 'prop', 'first-opus'),
]
const TIERS: Record<string, Tier> = { 't-rare': 'rare', 't-epic': 'epic', 't-legend': 'common', 'basic-clay': 'epic' }

const withXp = (role: string, xp: number): Progress => ({
  ...emptyProgress(),
  awards: { x: { role, xp, at: 0, why: [] } },
})
const ctx = (progress: Progress, over: Partial<XpContext> = {}): XpContext => ({
  progress,
  unlocked: [],
  items: ITEMS,
  tiers: TIERS,
  ...over,
})

test('tierOf: legendary from the milestone, else the table, else common', () => {
  expect(tierOf('t-common', ITEMS, TIERS)).toBe('common')
  expect(tierOf('t-rare', ITEMS, TIERS)).toBe('rare')
  expect(tierOf('t-epic', ITEMS, TIERS)).toBe('epic')
  expect(tierOf('t-legend', ITEMS, TIERS)).toBe('legendary')
  expect(tierOf('missing', ITEMS, TIERS)).toBe('common')
  expect(tierOf('constructor', ITEMS, TIERS)).toBe('common')
})

test('itemAvailable for each tier', () => {
  const l1 = ctx(emptyProgress())
  const l5 = ctx(withXp('Explore', xpForLevel(5)))
  const l10 = ctx(withXp('Explore', xpForLevel(10)))
  expect(itemAvailable('none', 'Explore', l1)).toBe(true)
  expect(itemAvailable('basic-clay', 'Explore', l1)).toBe(true) // the base look, whatever its tier
  expect(itemAvailable('nope', 'Explore', l1)).toBe(false)
  expect(itemAvailable('t-common', 'Explore', l1)).toBe(true)
  expect(itemAvailable('t-rare', 'Explore', l1)).toBe(false)
  expect(itemAvailable('t-rare', 'Explore', l5)).toBe(true)
  expect(itemAvailable('t-rare', 'Plan', l5)).toBe(false) // per role
  expect(itemAvailable('t-epic', 'Explore', l5)).toBe(false)
  expect(itemAvailable('t-epic', 'Explore', l10)).toBe(true)
  expect(itemAvailable('t-legend', 'Explore', l10)).toBe(false)
  expect(itemAvailable('t-legend', 'Plan', ctx(emptyProgress(), { unlocked: ['explorer-10'] }))).toBe(true)
})

test('requirementText names the level or the milestone', () => {
  const c = ctx(withXp('Explore', xpForLevel(3)))
  expect(requirementText('t-rare', 'Explore', c)).toBe('Reach Explorer level 5 (now 3)')
  expect(requirementText('t-epic', 'Explore', c)).toBe('Reach Explorer level 10 (now 3)')
  expect(requirementText('t-rare', 'my-agent', ctx(emptyProgress()))).toBe('Reach my-agent level 5 (now 1)')
  expect(requirementText('t-rare', 'Explore', { ...c, label: r => `<${r}>` })).toBe('Reach <Explore> level 5 (now 3)')
  expect(requirementText('t-legend', 'Explore', c)).toBe('Finish 10 Explorer agents')
  const history = Array.from({ length: 7 }, () => entry())
  expect(requirementText('t-legend', 'Explore', { ...c, history })).toBe('Finish 10 Explorer agents (7 / 10)')
  expect(requirementText('t-legend-opus', 'Explore', { ...c, history })).toBe('Finish an agent on an Opus model')
  expect(requirementText('t-common', 'Explore', c)).toBe('')
  expect(requirementText('t-rare', 'Explore', ctx(withXp('Explore', xpForLevel(5))))).toBe('')
  expect(requirementText('nope', 'Explore', c)).toBe('')
})

test('milestoneFraction', () => {
  const history = Array.from({ length: 4 }, () => entry({ tokensIn: 100_000 }))
  expect(milestoneFraction('explorer-10', { history })).toBe(0.4)
  expect(milestoneFraction('runs-25', { history })).toBe(4 / 25)
  expect(milestoneFraction('tokens-1m', { history })).toBe(0.4)
  expect(milestoneFraction('all-roles', { history })).toBe(1 / 3)
  expect(milestoneFraction('first-opus', { history })).toBe(0)
  expect(milestoneFraction('runs-25', {})).toBe(0)
})

test('nextUnlocks: closest first, limited, available items left out', () => {
  // Explore halfway to level 5; 8 of 10 explorer runs.
  const history = Array.from({ length: 8 }, () => entry())
  const c = ctx(withXp('Explore', xpForLevel(5) / 2), { history })
  const next = nextUnlocks('Explore', c, 10)
  expect(next.map(n => n.itemId)).toEqual(['t-legend', 't-rare', 't-epic', 't-legend-opus'])
  expect(next[0]!.progress).toBe(0.8)
  expect(next[1]!.progress).toBe(0.5)
  expect(next[1]!.text).toBe('Reach Explorer level 5 (now 3)')
  expect(next[3]!.progress).toBe(0)
  for (const n of next) {
    expect(n.progress).toBeGreaterThanOrEqual(0)
    expect(n.progress).toBeLessThanOrEqual(1)
  }
  expect(nextUnlocks('Explore', c)).toHaveLength(3)
  expect(nextUnlocks('Explore', c, 1).map(n => n.itemId)).toEqual(['t-legend'])
  // Once rare is open it drops out; ties keep wardrobe order.
  const l5 = nextUnlocks('Explore', ctx(withXp('Explore', xpForLevel(5)), { unlocked: ['explorer-10'] }), 10)
  expect(l5.map(n => n.itemId)).toEqual(['t-epic', 't-legend-opus'])
  // Tie on progress: the lower tier first.
  const fresh = nextUnlocks('Plan', ctx(emptyProgress()), 10)
  expect(fresh.map(n => n.itemId)).toEqual(['t-rare', 't-epic', 't-legend', 't-legend-opus'])
})

test('real wardrobe: milestone items are legendary', () => {
  expect(tierOf('none')).toBe('common')
  const p = emptyProgress()
  expect(itemAvailable('none', 'Explore', { progress: p, unlocked: [] })).toBe(true)
  expect(nextUnlocks('Explore', { progress: p, unlocked: [] }, 50).length).toBeGreaterThanOrEqual(8)
})
