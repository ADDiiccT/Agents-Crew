// Looks: cleaning saved looks, per-agent variety, the dice, and share codes.
// Pure logic, plain JS only (no DOM, no Node APIs).

import type { Look, RoleStyle } from '../types'
import { ALL_ITEMS, ITEM_BY_ID } from './wardrobe/index'
import type { Item, Slot, Theme } from './wardrobe/canvas'
import { SLOTS } from './wardrobe/canvas'
import { BASE_LOOK, lookFromHat } from './wardrobe/legacy'

export const SLOT_LABELS: Record<Slot, string> = {
  body: 'Color',
  eyes: 'Eyes',
  mouth: 'Mouth',
  face: 'Face',
  hat: 'Hat',
  outfit: 'Outfit',
  back: 'Back',
  prop: 'Prop',
  pet: 'Pet',
  background: 'Background',
  effect: 'Effect',
}

export const THEME_LABELS: Record<Theme, string> = {
  basic: 'Basics',
  adventure: 'Adventure',
  fantasy: 'Fantasy',
  scifi: 'Sci-fi',
  cozy: 'Cozy',
  corporate: 'Corporate',
  cyberpunk: 'Cyberpunk',
  medieval: 'Medieval',
  military: 'Military',
  japanese: 'Japanese',
  space: 'Space agency',
}

type Catalog = ReadonlyMap<string, Item>

const catalogOf = (items?: readonly Item[]): Catalog =>
  items ? new Map(items.map(item => [item.id, item])) : ITEM_BY_ID

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The id if it is an item of `slot` (or 'none' where allowed), else the slot's default. */
function cleanId(slot: Slot, value: unknown, byId: Catalog): { id: string; bad: boolean } {
  const fallback = BASE_LOOK[slot]
  if (typeof value !== 'string') return { id: fallback, bad: value !== undefined }
  if (value === fallback) return { id: value, bad: false }
  if (value === 'none') return { id: fallback, bad: fallback !== 'none' }
  const item = byId.get(value)

  return item && item.slot === slot ? { id: value, bad: false } : { id: fallback, bad: true }
}

/** Any input (old saved data, decoded codes) as a valid Look. */
export function normalizeLook(value: unknown, items?: readonly Item[]): Look {
  const byId = catalogOf(items)
  const src = isRecord(value) ? value : {}
  const look = { ...BASE_LOOK }
  for (const slot of SLOTS) look[slot] = cleanId(slot, src[slot], byId).id

  return look
}

/** A role's look: its saved one, else the one its legacy hat stands for. */
export const lookOf = (style: RoleStyle, items?: readonly Item[]): Look =>
  style.look ? normalizeLook(style.look, items) : lookFromHat(style.hat)

/** Items without `unlock` are always available; so are 'none' and the base look's items. */
export function isUnlocked(itemId: string, unlocked: readonly string[], items?: readonly Item[]): boolean {
  if (itemId === 'none' || itemId === BASE_LOOK.body || itemId === BASE_LOOK.eyes) return true
  const item = catalogOf(items).get(itemId)
  if (!item) return false

  return !item.unlock || unlocked.includes(item.unlock)
}

// ---- seeded randomness ----

/** FNV-1a, 32 bit. */
export function hashString(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }

  return h >>> 0
}

/** mulberry32: a small seeded PRNG giving numbers in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0

  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pick = <T>(list: readonly T[], rng: () => number): T | undefined =>
  list.length === 0 ? undefined : list[Math.min(list.length - 1, Math.floor(rng() * list.length))]

// ---- colors ----

const HEX = /^#[0-9a-fA-F]{6}$/

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h: number
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0)
  else if (max === g) h = (b - r) / d + 2
  else h = (r - g) / d + 4

  return [h / 6, s, l]
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l, l, l]
  const hue = (p: number, q: number, t: number): number => {
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6

    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q

  return [hue(p, q, h + 1 / 3), hue(p, q, h), hue(p, q, h - 1 / 3)]
}

/** A #RRGGBB color with its lightness moved by `delta` (-1..1, absolute); other input as is. */
export function shiftLightness(color: string, delta: number): string {
  if (!HEX.test(color)) return color
  const n = parseInt(color.slice(1), 16)
  const [h, s, l] = rgbToHsl(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
  const rgb = hslToRgb(h, s, Math.max(0, Math.min(1, l + delta)))

  return `#${rgb.map(c => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

// ---- per-agent variety ----

/**
 * The look and accent one agent of a role wears: small, stable touches from
 * its id. `available` (the role's unlocks, see xp.itemAvailable) leaves out
 * mix-ins the role has not unlocked; the worn look itself is kept as saved.
 */
export function agentLook(
  style: RoleStyle,
  agentId: string,
  items?: readonly Item[],
  available?: (itemId: string) => boolean,
): { look: Look; accent: string } {
  const look = lookOf(style, items)
  if (style.variety === false) return { look, accent: style.color }
  const byId = catalogOf(items)
  const rng = mulberry32(hashString(agentId))
  const accent = shiftLightness(style.color, (rng() * 2 - 1) * 0.1)
  const bySlot = new Map<Slot, string[]>()
  for (const id of style.mixins ?? []) {
    const item = byId.get(id)
    if (!item || (available && !available(id))) continue
    const list = bySlot.get(item.slot) ?? []
    if (!list.includes(id)) list.push(id)
    bySlot.set(item.slot, list)
  }
  for (const slot of SLOTS) {
    const mixins = bySlot.get(slot)
    if (!mixins) continue
    const options = [look[slot], ...mixins.filter(id => id !== look[slot])]
    look[slot] = pick(options, rng) ?? look[slot]
  }

  return { look, accent }
}

// ---- the dice ----

const ROLL_THEMES: Theme[] = ['adventure', 'fantasy', 'scifi', 'cozy', 'corporate', 'cyberpunk', 'medieval', 'military', 'japanese', 'space']
const THEMED_SLOTS: readonly Slot[] = ['hat', 'outfit', 'back', 'prop', 'pet', 'background', 'effect']
const FILL_ODDS: Partial<Record<Slot, number>> = {
  hat: 0.9,
  outfit: 0.6,
  prop: 0.6,
  back: 0.35,
  face: 0.3,
  mouth: 0.5,
  pet: 0.25,
  background: 0.3,
  effect: 0.15,
}

export type RandomLookOptions = {
  current: Look
  /** Slots that keep their current item. */
  locks: readonly string[]
  /** Unlock ids earned so far. */
  unlocked: readonly string[]
  /** A theme to stay in, or 'all' / absent for a mostly-themed surprise. */
  theme?: Theme | 'all'
  rng?: () => number
  /** The wardrobe to roll from; ALL_ITEMS when absent. */
  items?: readonly Item[]
  /**
   * Whether the role may wear an item (xp.itemAvailable for that role); when
   * given it replaces the `unlocked` check, so rare and epic items locked by
   * level are never rolled either.
   */
  available?: (itemId: string) => boolean
}

/** The dice: a fresh look, keeping locked slots and using only available items. */
export function randomLook(opts: RandomLookOptions): Look {
  const rng = opts.rng ?? Math.random
  const items = opts.items ?? ALL_ITEMS
  const current = normalizeLook(opts.current, opts.items)
  const available = items.filter(item =>
    opts.available ? opts.available(item.id) : !item.unlock || opts.unlocked.includes(item.unlock),
  )
  let theme: Theme | undefined
  if (opts.theme && opts.theme !== 'all') theme = opts.theme
  else if (rng() < 0.7) theme = pick(ROLL_THEMES, rng)

  const look = { ...current }
  for (const slot of SLOTS) {
    if (opts.locks.includes(slot)) continue
    const ofSlot = available.filter(item => item.slot === slot)
    if (slot === 'body' || slot === 'eyes') {
      const basics = ofSlot.filter(item => item.theme === 'basic')
      look[slot] = pick(basics.length > 0 ? basics : ofSlot, rng)?.id ?? BASE_LOOK[slot]
      continue
    }
    if (rng() >= (FILL_ODDS[slot] ?? 0)) {
      look[slot] = 'none'
      continue
    }
    const themed = theme && THEMED_SLOTS.includes(slot) ? ofSlot.filter(item => item.theme === theme) : []
    look[slot] = pick(themed.length > 0 ? themed : ofSlot, rng)?.id ?? 'none'
  }

  return look
}

// ---- share codes ----

const CODE_KEYS: Record<Slot, string> = {
  body: 'b',
  eyes: 'e',
  mouth: 'm',
  face: 'f',
  hat: 'h',
  outfit: 'o',
  back: 'k',
  prop: 'p',
  pet: 't',
  background: 'g',
  effect: 'x',
}
const PREFIX = 'CREW1-'
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function utf8Encode(text: string): number[] {
  const out: number[] = []
  for (let i = 0; i < text.length; i++) {
    let cp = text.charCodeAt(i)
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
      const lo = text.charCodeAt(i + 1)
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00)
        i++
      }
    }
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd // a lone surrogate
    if (cp < 0x80) out.push(cp)
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63))
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63))
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63))
  }

  return out
}

/** Strict UTF-8 decode; undefined for malformed bytes. */
function utf8Decode(bytes: readonly number[]): string | undefined {
  let out = ''
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i]!
    let cp: number
    let n: number
    if (b < 0x80) [cp, n] = [b, 0]
    else if (b >= 0xc2 && b < 0xe0) [cp, n] = [b & 31, 1]
    else if (b >= 0xe0 && b < 0xf0) [cp, n] = [b & 15, 2]
    else if (b >= 0xf0 && b < 0xf5) [cp, n] = [b & 7, 3]
    else return undefined
    for (let k = 1; k <= n; k++) {
      const c = bytes[i + k]
      if (c === undefined || (c & 0xc0) !== 0x80) return undefined
      cp = (cp << 6) | (c & 63)
    }
    if ((n === 2 && cp < 0x800) || (n === 3 && (cp < 0x10000 || cp > 0x10ffff))) return undefined
    if (cp >= 0xd800 && cp <= 0xdfff) return undefined
    if (cp >= 0x10000) {
      const v = cp - 0x10000
      out += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 1023))
    } else out += String.fromCharCode(cp)
    i += n + 1
  }

  return out
}

function base64urlEncode(bytes: readonly number[]): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!
    const b = bytes[i + 1]
    const c = bytes[i + 2]
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0)
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]!
    if (b !== undefined) out += B64[(n >> 6) & 63]!
    if (c !== undefined) out += B64[n & 63]!
  }

  return out
}

/** Accepts base64url or standard base64, padded or not; undefined for anything else. */
function base64urlDecode(text: string): number[] | undefined {
  const clean = text.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  if (clean.length % 4 === 1) return undefined
  const out: number[] = []
  let buf = 0
  let bits = 0
  for (const ch of clean) {
    const v = B64.indexOf(ch)
    if (v < 0) return undefined
    buf = ((buf << 6) | v) & 0xffffff
    bits += 6
    if (bits >= 8) {
      bits -= 8
      out.push((buf >> bits) & 255)
    }
  }

  return out
}

/**
 * The first `max` characters (code points, so emoji stay whole) of trimmed text,
 * with control and format characters (terminal escapes, line breaks, bidi
 * overrides) taken out, since a pasted code is untrusted. The joiner U+200D is
 * kept so emoji sequences stay whole.
 */
const clipText = (text: string, max: number): string =>
  Array.from(text.replace(/[\p{Cc}\p{Zl}\p{Zp}]|(?!\u200D)\p{Cf}/gu, '').trim())
    .slice(0, max)
    .join('')

/** A real code is a few hundred characters; anything far longer is not one (and isn't worth scanning). */
const MAX_CODE_LENGTH = 4096

/** A look as a short code to paste: 'CREW1-' and base64url of a compact JSON. */
export function encodeLook(look: Look, extra?: { color?: string; label?: string }): string {
  const data: Record<string, string> = {}
  for (const slot of SLOTS) {
    const id = look[slot]
    if (id && id !== 'none') data[CODE_KEYS[slot]] = id
  }
  if (extra?.color) data.c = extra.color
  if (extra?.label) data.l = extra.label

  return PREFIX + base64urlEncode(utf8Encode(JSON.stringify(data)))
}

export type DecodedLook =
  | { ok: true; look: Look; color?: string; label?: string; dropped: number }
  | { ok: false; error: string }

const NOT_A_CODE = "That doesn't look like an Agent Crew code"

/** A pasted code back as a look; tolerant of whitespace, quotes and the prefix's case or absence. */
export function decodeLook(code: string, items?: readonly Item[]): DecodedLook {
  if (typeof code !== 'string' || code.length > MAX_CODE_LENGTH) return { ok: false, error: NOT_A_CODE }
  const body = code
    .trim()
    .replace(/^[\s"'`“”‘’]+|[\s"'`“”‘’]+$/g, '')
    // A code copied from a wrapped line holds line breaks (and maybe spaces).
    .replace(/\s+/g, '')
    .replace(/^crew1-/i, '')
  if (body === '') return { ok: false, error: NOT_A_CODE }
  const bytes = base64urlDecode(body)
  const text = bytes && utf8Decode(bytes)
  if (text === undefined) return { ok: false, error: NOT_A_CODE }
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: NOT_A_CODE }
  }
  if (!isRecord(data) || !SLOTS.some(slot => CODE_KEYS[slot] in data)) return { ok: false, error: NOT_A_CODE }

  const byId = catalogOf(items)
  const look = { ...BASE_LOOK }
  let dropped = 0
  for (const slot of SLOTS) {
    const raw = data[CODE_KEYS[slot]]
    if (raw === undefined) continue
    const { id, bad } = cleanId(slot, raw, byId)
    look[slot] = id
    if (bad) dropped++
  }
  const result: DecodedLook = { ok: true, look, dropped }
  if (typeof data.c === 'string' && HEX.test(data.c)) result.color = data.c.toUpperCase()
  if (typeof data.l === 'string') {
    const label = clipText(data.l, 24)
    if (label) result.label = label
  }

  return result
}

/** A preset's name: trimmed, 1-24 characters, else undefined. */
export function presetName(raw: string): string | undefined {
  if (typeof raw !== 'string') return undefined
  const name = raw.trim()
  const length = Array.from(name).length

  return length >= 1 && length <= 24 ? name : undefined
}
