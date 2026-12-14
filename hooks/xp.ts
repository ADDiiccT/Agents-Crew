// XP: each role levels up from its agents' work; all roles' XP adds up to the
// Crew level. Rare and epic wardrobe items unlock per role at a level;
// legendary ones are the milestone items (hooks/unlocks.ts).
// Pure logic, plain JS only (no DOM, no Node APIs).
//
// Progress keeps one Award per finished agent, keyed by the agent's id, so two
// sessions' progress merges as a union and no agent is ever counted twice.

import type { CrewAgent, HistoryEntry } from '../types'
import { DEFAULT_STYLES, parseModel, roleOf } from './roles'
import { earned, milestoneCount, progressText, UNLOCKS } from './unlocks'
import { ALL_ITEMS, ITEM_BY_ID } from './wardrobe/index'
import type { Item, Tier, UnlockId } from './wardrobe/canvas'
import { BASE_LOOK } from './wardrobe/legacy'
import { TIER_BY_ID } from './wardrobe/rarity'

// ---- types ----

/** The XP one finished agent earned, and why (human text like 'completed +40'). */
export type Award = { role: string; xp: number; at: number; why: string[] }

/**
 * XP of old awards folded away to keep the store small (compactProgress): by
 * role, the XP of every award whose `at` is before `before`. No award in
 * `awards` is older than `before`, and an entry that old is never awarded again.
 */
export type Banked = { before: number; xp: Record<string, number> }

export type Progress = {
  /** By agent id. */
  awards: Record<string, Award>
  /** 'role:<role>' and 'model:<family>' firsts already rewarded. */
  firsts: string[]
  /** The last local day ('YYYY-MM-DD') an agent finished on, and how many consecutive days led up to it. */
  streak: { day: string; count: number }
  /** Absent until the first compaction. */
  banked?: Banked
}

export type ProgressEvent =
  | { kind: 'role-level'; role: string; level: number }
  | { kind: 'crew-level'; level: number }
  | { kind: 'tier'; role: string; tier: Tier }

// ---- rules ----

export const XP_RULES = {
  completed: 40,
  /** failed, killed or any other final status */
  unfinished: 10,
  tokensScale: 12,
  tokensUnit: 20_000,
  tokensCap: 60,
  firstRole: 50,
  firstModel: 30,
  streakPerDay: 10,
  streakCap: 50,
} as const

/** Model families whose first agent earns a bonus. */
export const MODEL_FAMILIES: readonly string[] = ['haiku', 'sonnet', 'opus', 'fable']

/** The level each per-role tier unlocks at. */
export const LEVEL_FOR_TIER: Record<'rare' | 'epic', number> = { rare: 5, epic: 10 }

const finishXp = (status: string): number => (status === 'completed' ? XP_RULES.completed : XP_RULES.unfinished)

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** Diminishing XP for tokens used: round(12 · log2(1 + tokens / 20k)), at most 60. */
export function tokenXp(tokens: number): number {
  const t = num(tokens)

  return Math.min(XP_RULES.tokensCap, Math.round(XP_RULES.tokensScale * Math.log2(1 + t / XP_RULES.tokensUnit)))
}

type EntryLike = Pick<HistoryEntry, 'status' | 'tokensIn' | 'tokensOut'>

/** The '+N XP' a finished card shows: finish plus tokens (bonuses come as events). */
export const agentXpPreview = (entry: EntryLike): number =>
  finishXp(entry.status) + tokenXp(num(entry.tokensIn) + num(entry.tokensOut))

// ---- days ----

const pad = (n: number): string => `${n < 10 ? '0' : ''}${n}`

/** A time's local calendar day, 'YYYY-MM-DD'. */
export function dayKey(ms: number): string {
  const d = new Date(ms)

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The local day after a 'YYYY-MM-DD' day. */
function nextDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number]

  return dayKey(new Date(y, m - 1, d + 1, 12).getTime())
}

// ---- progress ----

export const emptyProgress = (): Progress => ({ awards: {}, firsts: [], streak: { day: '', count: 0 } })

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

function cleanAward(v: unknown): Award | undefined {
  if (!isRecord(v)) return undefined
  const { role, xp, at, why } = v
  if (typeof role !== 'string' || !role || role === '__proto__') return undefined
  if (typeof xp !== 'number' || !Number.isFinite(xp) || xp < 0) return undefined

  return {
    role,
    xp: Math.round(xp),
    at: typeof at === 'number' && Number.isFinite(at) ? at : 0,
    why: Array.isArray(why) ? why.filter((w): w is string => typeof w === 'string') : [],
  }
}

/** Any stored value (old, absent or garbled) as valid Progress; anything unreadable is dropped. */
export function normalizeProgress(value: unknown): Progress {
  const out = emptyProgress()
  if (!isRecord(value)) return out
  if (isRecord(value.awards)) {
    for (const [id, raw] of Object.entries(value.awards)) {
      const a = cleanAward(raw)
      if (a && id && id !== '__proto__') out.awards[id] = a
    }
  }
  if (Array.isArray(value.firsts)) {
    out.firsts = [...new Set(value.firsts.filter((f): f is string => typeof f === 'string' && f !== ''))]
  }
  const s = value.streak
  if (isRecord(s) && typeof s.day === 'string' && DAY_RE.test(s.day) && typeof s.count === 'number' && s.count >= 1) {
    out.streak = { day: s.day, count: Math.floor(s.count) }
  }
  const b = value.banked
  if (isRecord(b) && typeof b.before === 'number' && Number.isFinite(b.before) && b.before > 0 && isRecord(b.xp)) {
    const xp: Record<string, number> = {}
    for (const [role, n] of Object.entries(b.xp)) {
      if (role && role !== '__proto__' && typeof n === 'number' && Number.isFinite(n) && n > 0) xp[role] = Math.round(n)
    }
    out.banked = { before: b.before, xp }
    // An award older than the bank is in it already.
    for (const [id, a] of Object.entries(out.awards)) if (a.at < b.before) delete out.awards[id]
  }

  return out
}

// ---- compaction ----

/** Compaction keeps at least this many of the newest awards... */
export const KEEP_AWARDS = 1000
/** ...and starts once there are this many more. */
export const COMPACT_SLACK = 500
/** ...and never folds an award younger than this (an agent a live session may still list). */
export const KEEP_DAYS_MS = 7 * 24 * 60 * 60 * 1000

const bankTotal = (b: Banked): number => Object.values(b.xp).reduce((s, n) => s + n, 0)

/** The bank of the two that covers more: the later cutoff, then the more XP. */
function pickBank(a: Banked | undefined, b: Banked | undefined): Banked | undefined {
  if (!a || !b) return a ?? b
  if (a.before !== b.before) return a.before > b.before ? a : b

  return bankTotal(a) >= bankTotal(b) ? a : b
}

/**
 * Folds the oldest awards into `banked` once there are more than
 * KEEP_AWARDS + COMPACT_SLACK, keeping the newest KEEP_AWARDS and any from the
 * last KEEP_DAYS_MS. Totals and levels are unchanged. Merge-safe: mergeProgress
 * keeps one bank and drops awards older than it, so no agent counts twice.
 */
export function compactProgress(progress: Progress, now: number, keep = KEEP_AWARDS, slack = COMPACT_SLACK): Progress {
  const list = Object.entries(progress.awards)
  if (list.length <= keep + slack || keep < 1) return progress
  const ats = list.map(([, a]) => a.at).sort((x, y) => y - x)
  const before = Math.min(ats[keep - 1]!, now - KEEP_DAYS_MS)
  const old = progress.banked
  if (!(before > (old?.before ?? 0)) || !ats.some(at => at < before)) return progress
  const xp: Record<string, number> = { ...(old?.xp ?? {}) }
  const awards: Record<string, Award> = {}
  for (const [id, a] of list) {
    if (a.at < before) xp[a.role] = (Object.hasOwn(xp, a.role) ? xp[a.role]! : 0) + a.xp
    else awards[id] = a
  }

  return { awards, firsts: [...progress.firsts], streak: { ...progress.streak }, banked: { before, xp } }
}

const roleOfEntry = (e: Pick<HistoryEntry, 'role' | 'type'>): string =>
  (typeof e.role === 'string' && e.role) || roleOf(typeof e.type === 'string' ? e.type : '', DEFAULT_STYLES)

export type AwardOptions = {
  /** Fallback time for entries without a valid endedAt. */
  now?: number
  /** Return no events (for the one-time backfill of old history). */
  quiet?: boolean
}

/**
 * Awards every entry not yet in `progress.awards`, oldest endedAt first (so
 * firsts and streaks land on the right agent). Pure: returns new progress and
 * the level / tier events the batch caused; `quiet` returns no events.
 */
export function award(
  progress: Progress,
  entries: readonly HistoryEntry[],
  opts: AwardOptions = {},
): { progress: Progress; events: ProgressEvent[] } {
  const awards: Record<string, Award> = { ...progress.awards }
  const firsts = new Set(progress.firsts)
  let streak = { ...progress.streak }
  const bankedBefore = progress.banked?.before ?? 0
  const seen = new Set<string>()
  const fresh = entries
    .filter(e => {
      if (!e || typeof e.id !== 'string' || !e.id || e.id === '__proto__') return false
      if (Object.hasOwn(awards, e.id) || seen.has(e.id)) return false
      seen.add(e.id)

      return true
    })
    .map(e => ({ e, at: Number.isFinite(e.endedAt) ? e.endedAt : num(opts.now) }))
    // Older than the bank: counted in it already (its award was folded away).
    .filter(({ at }) => at >= bankedBefore)
    .sort((x, y) => x.at - y.at || (x.e.id < y.e.id ? -1 : x.e.id > y.e.id ? 1 : 0))

  for (const { e, at } of fresh) {
    const role = roleOfEntry(e)
    const why: string[] = []
    const fin = finishXp(e.status)
    why.push(`${e.status === 'completed' ? 'completed' : e.status || 'finished'} +${fin}`)
    let xp = fin
    const tok = tokenXp(num(e.tokensIn) + num(e.tokensOut))
    if (tok > 0) {
      xp += tok
      why.push(`tokens +${tok}`)
    }
    if (!firsts.has(`role:${role}`)) {
      firsts.add(`role:${role}`)
      xp += XP_RULES.firstRole
      why.push(`first ${role} +${XP_RULES.firstRole}`)
    }
    const family = parseModel(typeof e.model === 'string' ? e.model : '')?.family
    if (family && MODEL_FAMILIES.includes(family) && !firsts.has(`model:${family}`)) {
      firsts.add(`model:${family}`)
      xp += XP_RULES.firstModel
      why.push(`first ${family} +${XP_RULES.firstModel}`)
    }
    if (at > 0) {
      const day = dayKey(at)
      if (!streak.day || day > streak.day) {
        const count = streak.day && nextDay(streak.day) === day ? streak.count + 1 : 1
        streak = { day, count }
        if (count >= 2) {
          const bonus = Math.min(XP_RULES.streakCap, XP_RULES.streakPerDay * count)
          xp += bonus
          why.push(`${count}-day streak +${bonus}`)
        }
      }
    }
    awards[e.id] = { role, xp, at, why }
  }

  const next: Progress = { awards, firsts: [...firsts], streak }
  if (progress.banked) next.banked = { before: progress.banked.before, xp: { ...progress.banked.xp } }
  if (opts.quiet || fresh.length === 0) return { progress: next, events: [] }

  return { progress: next, events: diffEvents(progress, next) }
}

/** Converts old history to XP once, with no events (no toasts for the past). */
export const backfill = (progress: Progress, history: readonly HistoryEntry[]): Progress =>
  award(progress, history, { quiet: true }).progress

function diffEvents(before: Progress, after: Progress): ProgressEvent[] {
  const events: ProgressEvent[] = []
  const was = roleLevels(before)
  const now = roleLevels(after)
  for (const [role, level] of Object.entries(now)) {
    const old = was[role] ?? 1
    if (level <= old) continue
    events.push({ kind: 'role-level', role, level })
    for (const tier of ['rare', 'epic'] as const) {
      const need = LEVEL_FOR_TIER[tier]
      if (old < need && level >= need) events.push({ kind: 'tier', role, tier })
    }
  }
  const crewWas = crewLevelInfo(totalXp(before)).level
  const crewNow = crewLevelInfo(totalXp(after)).level
  if (crewNow > crewWas) events.push({ kind: 'crew-level', level: crewNow })

  return events
}

/**
 * Two sessions' progress as one: the union of awards (the same id is the same
 * agent, so either copy), the union of firsts, and the streak with the later
 * day (the higher count on the same day).
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  // One bank (they overlap, so never both), and no award it already holds.
  const bank = pickBank(a.banked, b.banked)
  const awards: Record<string, Award> = {}
  for (const [id, award] of Object.entries({ ...b.awards, ...a.awards })) if (!bank || award.at >= bank.before) awards[id] = award
  const firsts = [...new Set([...a.firsts, ...b.firsts])]
  const sa = a.streak
  const sb = b.streak
  const streak = sa.day > sb.day ? sa : sb.day > sa.day ? sb : sa.count >= sb.count ? sa : sb
  const out: Progress = { awards, firsts, streak: { ...streak } }
  if (bank) out.banked = { before: bank.before, xp: { ...bank.xp } }

  return out
}

// ---- totals ----

/** Each role with any XP (awards and the bank), and its XP. */
export function xpByRole(progress: Progress): Record<string, number> {
  const xp: Record<string, number> = {}
  for (const [role, n] of Object.entries(progress.banked?.xp ?? {})) xp[role] = n
  for (const a of Object.values(progress.awards)) xp[a.role] = (Object.hasOwn(xp, a.role) ? xp[a.role]! : 0) + a.xp

  return xp
}

export function roleXp(progress: Progress, role: string): number {
  const banked = progress.banked?.xp
  let sum = banked && Object.hasOwn(banked, role) ? banked[role]! : 0
  for (const a of Object.values(progress.awards)) if (a.role === role) sum += a.xp

  return sum
}

export function totalXp(progress: Progress): number {
  let sum = progress.banked ? bankTotal(progress.banked) : 0
  for (const a of Object.values(progress.awards)) sum += a.xp

  return sum
}

/** Each role with any XP, and its level. */
export function roleLevels(progress: Progress): Record<string, number> {
  const xp = xpByRole(progress)
  const out: Record<string, number> = {}
  for (const [role, sum] of Object.entries(xp)) out[role] = levelInfo(sum).level

  return out
}

// ---- levels ----

export type LevelInfo = { level: number; into: number; needed: number; progress: number }

const MAX_LEVEL = 999

/** Role curve: XP from level n to n+1. ~19 typical agents to level 5, ~76 to level 10. */
export const roleStep = (n: number): number => Math.round(140 * n ** 0.85)

/** Crew curve (the sum of every role's XP): steeper. */
export const crewStep = (n: number): number => Math.round(250 * n ** 1.25)

function infoFor(xp: number, step: (n: number) => number): LevelInfo {
  let left = num(xp)
  let level = 1
  while (level < MAX_LEVEL && left >= step(level)) {
    left -= step(level)
    level += 1
  }
  const needed = step(level)

  return { level, into: left, needed, progress: Math.min(1, left / needed) }
}

/** A role's level from its XP: level 1 at 0 XP; `into` XP of the `needed` for the next level. */
export const levelInfo = (xp: number): LevelInfo => infoFor(xp, roleStep)

/** The Crew level from all roles' XP together. */
export const crewLevelInfo = (total: number): LevelInfo => infoFor(total, crewStep)

/** Total XP a role needs to reach `level`. */
export function xpForLevel(level: number, step: (n: number) => number = roleStep): number {
  let sum = 0
  for (let n = 1; n < level; n++) sum += step(n)

  return sum
}

export const RANKS: readonly { level: number; title: string }[] = [
  { level: 1, title: 'Recruit' },
  { level: 3, title: 'Scout' },
  { level: 5, title: 'Veteran' },
  { level: 8, title: 'Expert' },
  { level: 10, title: 'Elite' },
  { level: 15, title: 'Master' },
  { level: 20, title: 'Legend' },
]

export function rankFor(level: number): string {
  let title = RANKS[0]!.title
  for (const r of RANKS) if (level >= r.level) title = r.title

  return title
}

export type StreakInfo = { count: number; alive: boolean }

/** The current streak: alive if the last finish was today or yesterday (count 0 otherwise). */
export function streakInfo(progress: Progress, now: number = Date.now()): StreakInfo {
  const { day, count } = progress.streak
  if (!day || count < 1) return { count: 0, alive: false }
  const today = dayKey(now)
  const alive = day === today || nextDay(day) === today

  return { count: alive ? count : 0, alive }
}

// ---- tiers and item availability ----

/**
 * What item availability looks at. `items` / `tiers` default to the real
 * wardrobe and TIER_BY_ID; `history` / `crew` only feed milestone progress
 * (legendary hints and nextUnlocks); `label` names a role in text (default:
 * the built-in role's label, else the role key).
 */
export type XpContext = {
  progress: Progress
  unlocked: readonly string[]
  items?: readonly Item[]
  tiers?: Readonly<Record<string, Tier>>
  history?: readonly HistoryEntry[]
  crew?: readonly CrewAgent[]
  label?: (role: string) => string
}

const catalog = (items?: readonly Item[]): ReadonlyMap<string, Item> =>
  items ? new Map(items.map(i => [i.id, i])) : ITEM_BY_ID

/** An item's tier: legendary if it has a milestone, else TIER_BY_ID, else common. */
export function tierOf(itemId: string, items?: readonly Item[], tiers: Readonly<Record<string, Tier>> = TIER_BY_ID): Tier {
  const item = catalog(items).get(itemId)
  if (item?.unlock) return 'legendary'
  const t = Object.hasOwn(tiers, itemId) ? tiers[itemId] : undefined

  return t === 'rare' || t === 'epic' ? t : 'common'
}

const isBase = (id: string): boolean => id === 'none' || id === BASE_LOOK.body || id === BASE_LOOK.eyes

/** Whether this role may wear the item now. 'none' and the base look always; unknown ids never. */
export function itemAvailable(itemId: string, role: string, ctx: XpContext): boolean {
  if (isBase(itemId)) return true
  const item = catalog(ctx.items).get(itemId)
  if (!item) return false
  if (item.unlock) return ctx.unlocked.includes(item.unlock)
  const tier = tierOf(itemId, ctx.items, ctx.tiers)
  if (tier === 'common' || tier === 'legendary') return true

  return levelInfo(roleXp(ctx.progress, role)).level >= LEVEL_FOR_TIER[tier]
}

const labelOf = (role: string, ctx: XpContext): string =>
  ctx.label?.(role) ?? DEFAULT_STYLES[role]?.label ?? role

const unlockCtx = (ctx: XpContext) => ({ history: ctx.history ?? [], crew: ctx.crew ?? [] })

/**
 * Why a locked item is locked, e.g. 'Reach Explorer level 5 (now 3)' or
 * 'Finish 10 Explorer agents (7 / 10)'; '' when the item is available. The
 * milestone's count is shown only when ctx.history is given.
 */
export function requirementText(itemId: string, role: string, ctx: XpContext): string {
  if (itemAvailable(itemId, role, ctx)) return ''
  const item = catalog(ctx.items).get(itemId)
  if (!item) return ''
  if (item.unlock) {
    const hint = UNLOCKS[item.unlock].hint
    const done = ctx.history ? progressText(item.unlock, unlockCtx(ctx)) : ''

    return done ? `${hint} (${done})` : hint
  }
  const tier = tierOf(itemId, ctx.items, ctx.tiers)
  if (tier !== 'rare' && tier !== 'epic') return ''
  const now = levelInfo(roleXp(ctx.progress, role)).level

  return `Reach ${labelOf(role, ctx)} level ${LEVEL_FOR_TIER[tier]} (now ${now})`
}

/** 0..1: how far along a milestone is (one-shot milestones are 0 until earned). */
export function milestoneFraction(id: UnlockId, ctx: Pick<XpContext, 'history' | 'crew'>): number {
  const count = milestoneCount(id, { history: ctx.history ?? [], crew: ctx.crew ?? [] })

  return count ? Math.min(1, count.have / count.need) : 0
}

export type NextUnlock = { itemId: string; text: string; progress: number }

/**
 * The role's locked items closest to unlocking, most progress first (ties:
 * lower tier first, then wardrobe order). Rare / epic progress is the role's
 * XP toward that level; legendary progress is its milestone's.
 */
export function nextUnlocks(role: string, ctx: XpContext, limit = 3): NextUnlock[] {
  const xp = roleXp(ctx.progress, role)
  const rank: Record<Tier, number> = { common: 0, rare: 1, epic: 2, legendary: 3 }
  const out: (NextUnlock & { order: number; tier: Tier })[] = []
  const items = ctx.items ?? ALL_ITEMS
  // Milestones met but not yet recorded in `unlocked` (the next sync earns
  // them): not a goal to show, even at 10 / 10.
  const met = new Set<string>(earned(unlockCtx(ctx)))
  items.forEach((item, order) => {
    if (itemAvailable(item.id, role, ctx)) return
    if (item.unlock && met.has(item.unlock)) return
    const tier = tierOf(item.id, ctx.items, ctx.tiers)
    const progress = item.unlock
      ? milestoneFraction(item.unlock, ctx)
      : tier === 'rare' || tier === 'epic'
        ? Math.min(1, xp / xpForLevel(LEVEL_FOR_TIER[tier]))
        : 0
    out.push({ itemId: item.id, text: requirementText(item.id, role, ctx), progress, order, tier })
  })
  out.sort((a, b) => b.progress - a.progress || rank[a.tier] - rank[b.tier] || a.order - b.order)

  return out.slice(0, Math.max(0, limit)).map(({ itemId, text, progress }) => ({ itemId, text, progress }))
}
