// Helpers that write a value both to state and to the store, shared by the
// crew pane (register.tsx) and the dressing room: styles, XP progress and the
// dressing room's 'seen' items (for NEW badges).

import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Hat, HistoryEntry, Look, RoleStyle } from '../types'
import { DEFAULT_STYLES, roleOf, styleOf } from './roles'
import { ALL_ITEMS } from './wardrobe/index'
import { LEGACY_HAT } from './wardrobe/legacy'
import { award, backfill, compactProgress, emptyProgress, mergeProgress, normalizeProgress, rankFor, tierOf } from './xp'
import type { Progress, ProgressEvent } from './xp'
import { SEALED_KEYS, SEALED_SINCE_KEY, isEnvelope, mergeModded, open, seal, sealingBegun } from './seal'
import type { Modded, SealedKey } from './seal'

type $ = EngineInterface

// Each module that reads a value names its atom itself (the loader lists
// what a module reads from atoms written in that file); same ref, same value.
const styles = atom({ plugin: 'agent-crew', key: 'styles' } as const, DEFAULT_STYLES, { shape: 'styles-1' })

export async function saveStyle($: $, role: string, patch: Partial<RoleStyle>, replace = false): Promise<void> {
  await update($, styles, s => {
    const current = replace ? {} : ((Object.hasOwn(s, role) ? s[role] : undefined) ?? { ...styleOf(roleOf(role, s), s) })
    const merged: Record<string, unknown> = { ...current, ...patch }
    // State and the store hold JSON: a field set to undefined is removed.
    for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key]

    return { ...s, [role]: merged as RoleStyle }
  })
  // Sessions share the store: write this role into what it holds now, so a
  // role another session styled meanwhile is not overwritten with this one's copy.
  const mine = (await read($, styles))[role]
  await sealedUpdate($, 'styles', held => ({ ...(isRecord(held) ? held : {}), [role]: mine }))
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The legacy hat a look stands for: its hat item's old Hat, 'none' for no hat, else `fallback`. */
export function hatFor(look: Look, fallback: Hat): Hat {
  if (look.hat === 'none') return 'none'
  for (const [hat, parts] of Object.entries(LEGACY_HAT) as [Hat, Partial<Look>][]) if (parts.hat === look.hat) return hat

  return fallback
}

/**
 * Changes a value in the store under its version, retrying when another
 * session wrote in between, so neither write drops the other's part.
 */
export async function storeUpdate<T>($: $, key: string, change: (held: unknown) => T): Promise<T> {
  let value = change(undefined)
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const held = await $.store.get(key, { isVersioned: true })
    value = change(held.value)
    const { isSet } = await $.store.set(key, value, { ifVersion: held.version })
    if (isSet) break
  }

  return value
}

// ---------------------------------------------------------------- the seal

// Progress, unlocks, looks and history are kept signed (hooks/seal.ts). A
// value changed outside the mod is still used, but marks the crew "Modded":
// the mark is written into the envelope, so it stays.

const modded = atom({ plugin: 'agent-crew', key: 'modded' } as const, null)

/**
 * Whether the store has been sealed: only the marker, written once every
 * value is signed. Going by "any envelope" would make a session that starts
 * while another is still signing the old values flag them as edited.
 */
async function isSealing($: $): Promise<boolean> {
  return sealingBegun(await $.store.get(SEALED_SINCE_KEY), [])
}

/** Shows a mark in this session (the badge); nothing when it adds nothing. */
async function noteModded($: $, m: Modded | undefined): Promise<void> {
  if (!m) return
  await update($, modded, cur => {
    const next = mergeModded(cur ?? undefined, m)!

    return cur && cur.since === next.since && cur.keys.join() === next.keys.join() ? cur : next
  })
}

/** The session's mark, if it has one. */
async function sessionMark($: $): Promise<Modded | undefined> {
  return (await read($, modded)) ?? undefined
}

/** Whether `have` already holds everything in `want`. */
const covers = (have: Modded | undefined, want: Modded | undefined): boolean =>
  !want || (!!have && have.since <= want.since && want.keys.every(k => have.keys.includes(k)))

/** A sealed key's value from the store; noting a mark when it was changed outside the mod. */
export async function sealedGet($: $, key: SealedKey): Promise<unknown> {
  const opened = open(key, await $.store.get(key), await isSealing($), await $.clock.now())
  await noteModded($, opened.modded)

  return opened.value
}

/**
 * storeUpdate for a sealed key: `change` gets the value inside the envelope
 * and its result is written signed. The mark goes into every value written
 * once this session has seen one, so deleting the edited value doesn't clear it.
 */
export async function sealedUpdate<T>($: $, key: SealedKey, change: (held: unknown) => T, sealingNow?: boolean): Promise<T> {
  const sealing = sealingNow ?? (await isSealing($))
  const now = await $.clock.now()
  let value = change(undefined)
  let mark: Modded | undefined
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const held = await $.store.get(key, { isVersioned: true })
    const opened = open(key, held.value, sealing, now)
    value = change(opened.value)
    mark = mergeModded(opened.modded, await sessionMark($))
    const { isSet } = await $.store.set(key, seal(key, value, mark), { ifVersion: held.version })
    if (isSet) break
  }
  await noteModded($, mark)

  return value
}

/**
 * At session start and every 30 seconds: signs values saved before the seal
 * existed (once, trusted) and checks every sealed value. A value changed
 * outside the mod is signed again with the mark in it, and the mark is copied
 * into every other value, so the badge stays until the whole save is deleted.
 */
export async function checkSeal($: $): Promise<void> {
  const sealing = await isSealing($)
  const now = await $.clock.now()
  const raws = new Map<SealedKey, unknown>()
  for (const key of SEALED_KEYS) {
    const raw = await $.store.get(key)
    raws.set(key, raw)
    if (raw !== undefined) await noteModded($, open(key, raw, sealing, now).modded)
  }
  const mark = await sessionMark($)
  for (const key of SEALED_KEYS) {
    const raw = raws.get(key)
    if (raw === undefined) continue
    const opened = open(key, raw, sealing, now)
    if (!opened.ok || !isEnvelope(raw) || !covers(opened.modded, mark)) await sealedUpdate($, key, held => held, sealing)
  }
  // Only now is everything signed: from here on, an unsigned value is an edit.
  if (!sealing) await $.store.set(SEALED_SINCE_KEY, now, { ifVersion: 0 })
}

// ---------------------------------------------------------------- progression

const progress = atom({ plugin: 'agent-crew', key: 'progress' } as const, emptyProgress(), { shape: 'progress-1' })
const seen = atom({ plugin: 'agent-crew', key: 'seen' } as const, {})

/** Whether two progress values hold the same awards, firsts, streak and bank. */
export function sameProgress(a: Progress, b: Progress): boolean {
  const ka = Object.keys(a.awards)
  if (ka.length !== Object.keys(b.awards).length || !ka.every(id => Object.hasOwn(b.awards, id))) return false
  if (a.firsts.length !== b.firsts.length || !a.firsts.every(f => b.firsts.includes(f))) return false
  if ((a.banked?.before ?? 0) !== (b.banked?.before ?? 0)) return false
  const ba = a.banked?.xp ?? {}
  const bb = b.banked?.xp ?? {}
  const roles = Object.keys(ba)
  if (roles.length !== Object.keys(bb).length || !roles.every(r => Object.hasOwn(bb, r) && bb[r] === ba[r])) return false

  return a.streak.day === b.streak.day && a.streak.count === b.streak.count
}

/**
 * Saves progress merged into what the store holds now, its oldest awards
 * folded into the bank once there are many (one award per agent would
 * otherwise grow the store without end); returns the saved value.
 */
async function saveProgress($: $, mine: Progress, now: number): Promise<Progress> {
  return sealedUpdate($, 'progress', held => compactProgress(mergeProgress(normalizeProgress(held), mine), now))
}

/**
 * Reads progress from the store (another session's included) and turns any
 * history not yet counted into XP, quietly: no toasts for old work. Writes
 * only what changed.
 */
export async function loadProgress($: $, history: readonly HistoryEntry[]): Promise<void> {
  const stored = normalizeProgress(await sealedGet($, 'progress'))
  const local = await read($, progress)
  const filled = backfill(mergeProgress(local, stored), history)
  const saved = sameProgress(filled, stored) ? filled : await saveProgress($, filled, await $.clock.now())
  if (!sameProgress(saved, local)) await update($, progress, cur => mergeProgress(cur, saved))
}

/**
 * Awards XP for agents that just finished; returns the level-up events (none
 * for agents counted before). The events are worked out against the store's
 * value inside its versioned write, so when two syncs or two sessions award at
 * once, the one write that crosses a level reports it and the other does not.
 */
export async function awardFinished($: $, entries: readonly HistoryEntry[], now: number): Promise<ProgressEvent[]> {
  const local = await read($, progress)
  if (entries.every(e => Object.hasOwn(local.awards, e.id))) return []
  const base = mergeProgress(local, normalizeProgress(await sealedGet($, 'progress')))
  if (sameProgress(award(base, entries, { now }).progress, base)) return []
  let events: ProgressEvent[] = []
  const saved = await sealedUpdate($, 'progress', held => {
    const result = award(mergeProgress(local, normalizeProgress(held)), entries, { now })
    events = result.events

    return compactProgress(result.progress, now)
  })
  await update($, progress, cur => mergeProgress(cur, saved))

  return events
}

const TIER_WORD: Record<'rare' | 'epic', string> = { rare: 'rare', epic: 'epic' }

/** The items a tier opens, by label (the wardrobe order). */
export const tierItems = (tier: 'rare' | 'epic'): string[] =>
  ALL_ITEMS.filter(item => !item.unlock && tierOf(item.id) === tier).map(item => item.label)

const listOf = (names: string[], max = 3): string =>
  names.length <= max ? names.join(', ') : `${names.slice(0, max).join(', ')} and ${names.length - max} more`

/** Toast lines for a batch of level-up events: one per role (with what it unlocked), one for the crew. */
export function progressToasts(events: readonly ProgressEvent[], label: (role: string) => string): string[] {
  const out: string[] = []
  for (const e of events) {
    if (e.kind !== 'role-level') continue
    let text = `⬆️ ${label(e.role)} reached level ${e.level} — ${rankFor(e.level)}`
    for (const t of events) {
      if (t.kind !== 'tier' || t.role !== e.role || t.tier === 'common' || t.tier === 'legendary') continue
      const names = tierItems(t.tier)
      text += ` · Unlocked ${names.length} ${TIER_WORD[t.tier]} item${names.length === 1 ? '' : 's'}: ${listOf(names)}`
    }
    out.push(text)
  }
  for (const e of events) if (e.kind === 'crew-level') out.push(`🏆 Crew level ${e.level}!`)

  return out
}

/** Reads the 'seen' map saved by any session into state. */
export async function loadSeen($: $): Promise<void> {
  const held = await $.store.get('seen')
  if (!isRecord(held)) return
  const clean = cleanSeen(held)
  if (Object.keys(clean).length === 0) return
  await update($, seen, s => {
    const merged = mergeSeen(s, clean)

    return JSON.stringify(merged) === JSON.stringify(s) ? s : merged
  })
}

function cleanSeen(raw: Record<string, unknown>): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const [key, ids] of Object.entries(raw)) {
    if (key !== '__proto__' && Array.isArray(ids)) out[key] = ids.filter((id): id is string => typeof id === 'string')
  }

  return out
}

function mergeSeen(a: Record<string, string[]>, b: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = { ...a }
  for (const [key, ids] of Object.entries(b)) out[key] = [...new Set([...(out[key] ?? []), ...ids])]

  return out
}

/** Marks item ids as seen on one role's slot tab, in state and the store; nothing when none are new. */
export async function markSeen($: $, key: string, ids: readonly string[]): Promise<void> {
  const have = (await read($, seen))[key] ?? []
  const fresh = ids.filter(id => !have.includes(id))
  if (fresh.length === 0) return
  const saved = await storeUpdate($, 'seen', held => mergeSeen(isRecord(held) ? cleanSeen(held) : {}, { [key]: [...have, ...fresh] }))
  await update($, seen, s => mergeSeen(s, saved))
}
