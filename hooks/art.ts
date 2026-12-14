// The layered pixel-art Claude critter, drawn as one SVG string.
//
// A character is a Look: one wardrobe item per slot (hooks/wardrobe). Items are
// painted on the 26×20 canvas in DRAW_ORDER; each slot becomes one <g> with
// one <path> per color (same-color horizontal runs merged), so even a fully
// dressed critter is a few dozen elements. Animation is plain CSS inside the
// SVG, so cards bob, blink and flicker with no redraws from the mod, and
// `prefers-reduced-motion` turns all of it off.

import type { Hat, Look } from '../types'
import { BODY, DRAW_ORDER, H, ITEM_BY_ID, W } from './wardrobe'
import type { Item, Px, Slot } from './wardrobe'
import { BASE_LOOK, lookFromHat } from './wardrobe/legacy'

export type Mood = 'working' | 'waiting' | 'done' | 'failed'

export type LookOpts = {
  /** The role's accent color ('#RRGGBB'); fills `$accent` and its shades. */
  accent?: string
  /** No animation at all (small thumbnails). */
  still?: boolean
  /** Skip the background (compact rows). */
  bare?: boolean
}

const DEFAULT_ACCENT = '#6B7280'
const CLAY = { body: '#D97757', shade: '#B85F42' }
const EYE = '#2B1D17'

// Fallback eyes (the basic dot eyes), for an eye id that isn't an eye style.
const DOT_EYES: NonNullable<Item['moods']> = {
  open: [{ x: 8, row: 11, palette: { E: EYE }, lines: ['..E....E..', '..E....E..'] }],
  happy: [{ x: 8, row: 11, palette: { E: EYE }, lines: ['..E....E..', '.E.E..E.E.'] }],
  flat: [{ x: 8, row: 12, palette: { E: EYE }, lines: ['.EE....EE.'] }],
}

// Slots drawn in the figure group (they bob together). Background, pet and
// effect stay outside it.
const FIGURE = new Set<Slot>(['back', 'body', 'outfit', 'eyes', 'mouth', 'face', 'hat', 'prop'])
const ANIMS = new Set(['flicker', 'sway', 'hop', 'twinkle', 'float', 'pulse', 'spin'])

// ---------------------------------------------------------------- colors

const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/

function rgb(hex: string): [number, number, number] {
  const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, c => c + c) : hex
  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

/** `hex` mixed toward `to` by `t` (0-1). */
function mix(hex: string, to: string, t: number): string {
  const a = rgb(hex)
  const b = rgb(to)
  return '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()
}

type Tokens = Record<string, string>

function tokensFor(look: Look, accent: string | undefined): Tokens {
  const tint = itemIn(look, 'body')?.tint
  const body = tint && HEX.test(tint.body) ? tint.body : CLAY.body
  const shade = tint && HEX.test(tint.shade) ? tint.shade : CLAY.shade
  const sheen = tint?.sheen && HEX.test(tint.sheen) ? tint.sheen : undefined
  let a = accent && HEX.test(accent) ? accent : DEFAULT_ACCENT
  // An accent the same as the body (a clay accent on a clay critter) would make
  // capes, hoods and scarves vanish into it: deepen it instead.
  const [r1, g1, b1] = rgb(a)
  const [r2, g2, b2] = rgb(body)
  if (Math.hypot(r1 - r2, g1 - g2, b1 - b2) < 48) a = mix(a, '#000000', 0.35)
  const tokens: Tokens = { $body: body, $bodyDark: shade, $accent: a, $accentDark: mix(a, '#000000', 0.3), $accentLight: mix(a, '#FFFFFF', 0.35) }
  if (sheen) Object.assign(tokens, { $sheen: sheen, $sheenSoft: mix(body, sheen, 0.4) })
  return tokens
}

// A body color with a `sheen`: soft wisps of it mixed into the body, and a few
// bright glints that twinkle (staggered). Painted with the body, so eyes,
// outfits and hats cover them like any body pixel.
const SHEEN_SOFT: Px = {
  x: 8,
  row: 9,
  palette: { s: '$sheenSoft' },
  lines: ['sss', 's', 's', '', '', '........sss', '.......ss'],
}
const SHEEN_GLINT: Px = {
  x: 8,
  row: 10,
  palette: { g: '$sheen' },
  lines: ['.g', '', '.........g', '', '..........g', '', '..g'],
}

// ---------------------------------------------------------------- pixels

type Grid = (string | undefined)[]

/** Paint layers onto a fresh canvas grid; later layers cover earlier ones. Off-canvas pixels are clipped. */
function raster(layers: readonly Px[], tokens: Tokens): Grid {
  const grid: Grid = new Array(W * H)
  for (const layer of layers) {
    const x0 = layer.x ?? 0
    layer.lines.forEach((line, dy) => {
      const y = layer.row + dy
      if (y < 0 || y >= H) return
      for (let i = 0; i < line.length; i++) {
        const ch = line[i]!
        if (ch === '.') continue
        const x = x0 + i
        if (x < 0 || x >= W) continue
        const raw = layer.palette[ch]
        const fill = raw === undefined ? undefined : raw.startsWith('$') ? tokens[raw] : HEX.test(raw) ? raw : undefined
        if (fill) grid[y * W + x] = fill
      }
    })
  }
  return grid
}

// One <path> per color: each horizontal run of same-colored pixels is one
// rectangle in it. `split` > 1 deals the runs of each color into that many
// paths (so twinkling items can blink in a staggered way).
function paths(grid: Grid, split = 1): string {
  const runs = new Map<string, string[][]>()
  for (let y = 0; y < H; y++) {
    let x = 0
    while (x < W) {
      const fill = grid[y * W + x]
      let end = x + 1
      while (end < W && grid[y * W + end] === fill) end += 1
      if (fill) {
        const buckets = runs.get(fill) ?? Array.from({ length: split }, () => [])
        const total = buckets.reduce((n, b) => n + b.length, 0)
        buckets[total % split]!.push(`M${x} ${y}h${end - x}v1h${x - end}z`)
        runs.set(fill, buckets)
      }
      x = end
    }
  }
  let out = ''
  for (const [fill, buckets] of runs) for (const d of buckets) if (d.length) out += `<path fill="${fill}" d="${d.join('')}"/>`
  return out
}

function group(inner: string, cls: string): string {
  if (!inner) return ''
  return cls ? `<g class="${cls}">${inner}</g>` : `<g>${inner}</g>`
}

// ---------------------------------------------------------------- style

const STYLE =
  '<style>' +
  '@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-0.6px)}}' +
  '@keyframes blink{0%,90%,100%{opacity:1}93%,96%{opacity:0}}' +
  '@keyframes drip{0%{transform:translateY(0);opacity:1}100%{transform:translateY(2px);opacity:0}}' +
  '@keyframes pop{0%{transform:scale(0.6)}60%{transform:scale(1.15)}100%{transform:scale(1)}}' +
  '@keyframes flk{0%,100%{opacity:1}30%{opacity:.6}50%{opacity:.9}75%{opacity:.65}}' +
  '@keyframes sway{0%,100%{transform:translateX(-.4px) rotate(-3deg)}50%{transform:translateX(.4px) rotate(3deg)}}' +
  '@keyframes hop{0%,76%,92%,100%{transform:translateY(0)}84%{transform:translateY(-1px)}}' +
  '@keyframes twk{0%,100%{opacity:1}50%{opacity:.25}}' +
  '@keyframes flt{0%,100%{transform:translateY(0)}50%{transform:translateY(-1px)}}' +
  '@keyframes pls{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.8;transform:scale(1.05)}}' +
  '@keyframes spin{to{transform:rotate(360deg)}}' +
  '@keyframes cel{0%{opacity:0;transform:scale(.4)}40%{opacity:1;transform:scale(1.3)}100%{opacity:0;transform:scale(.6)}}' +
  '.bob{animation:bob 1.1s ease-in-out infinite}' +
  '.eye{animation:blink 3.6s infinite}' +
  '.drip{animation:drip 1.6s ease-in infinite}' +
  '.pop,.a,.cel{transform-box:fill-box;transform-origin:center}' +
  '.pop{animation:pop .5s ease-out 1}' +
  '.a-flicker{animation:flk 1.3s ease-in-out infinite}' +
  '.a-sway{animation:sway 2.4s ease-in-out infinite}' +
  '.a-hop{animation:hop 2.5s ease-out infinite}' +
  '.a-twinkle>*{animation:twk 1.8s ease-in-out infinite}' +
  '.a-twinkle>:nth-child(2n){animation-delay:-.6s}' +
  '.a-twinkle>:nth-child(3n){animation-delay:-1.2s}' +
  '.a-float{animation:flt 3s ease-in-out infinite}' +
  '.a-pulse{animation:pls 2s ease-in-out infinite}' +
  '.a-spin{animation:spin 6s linear infinite}' +
  '.cel{opacity:0;animation:cel 1s ease-out 1 both}' +
  '.c1{animation-delay:.15s}.c2{animation-delay:.3s}' +
  '@media (prefers-reduced-motion:reduce){*{animation:none!important}}' +
  '</style>'

// A celebratory burst around the critter when it finishes: plays once. Small
// four-point stars (and a dot or two) in warm golds that read on light and dark
// backdrops, placed in the open sky left and above the head, clear of hats,
// props and the badge corner.
const SPARKLE: [number, number, 'star' | 'dot', string][] = [
  [3, 4, 'star', ''],
  [19, 1, 'star', ' c1'],
  [1, 9, 'dot', ' c2'],
  [7, 1, 'dot', ' c1'],
]
const SPARKLE_SVG = SPARKLE.map(([x, y, kind, c]) =>
  kind === 'star'
    ? `<g class="cel${c}"><path fill="#F2A93B" d="M${x - 1} ${y}h3v1h-3zM${x} ${y - 1}h1v1h-1zM${x} ${y + 1}h1v1h-1z"/>` +
      `<path fill="#FFE58A" d="M${x} ${y}h1v1h-1z"/></g>`
    : `<path class="cel${c}" fill="#F2A93B" d="M${x} ${y}h1v1h-1z"/>`,
).join('')

function badge(mood: Mood, still: boolean): string {
  if (mood === 'done') {
    return (
      (still ? '' : SPARKLE_SVG) +
      `<g${still ? '' : ' class="pop"'} shape-rendering="auto"><circle cx="22.5" cy="3.5" r="2" fill="#2E9E5B" stroke="#fff" stroke-width=".4"/>` +
      '<path d="M21.5 3.5l.7.7 1.4-1.4" stroke="#fff" stroke-width="0.5" fill="none" stroke-linecap="round"/></g>'
    )
  }
  if (mood === 'failed') {
    return `<path${still ? '' : ' class="drip"'} shape-rendering="auto" d="M22.5 2q1 1.4 0 2.2q-1-.8 0-2.2z" fill="#5DADE2" stroke="#fff" stroke-width=".3" paint-order="stroke"/>`
  }
  if (mood === 'waiting') return '<text x="21" y="5" font-size="3" font-family="monospace" font-weight="bold" fill="#8A8F98" stroke="#fff" stroke-width=".4" paint-order="stroke">z</text>'
  return ''
}

// ---------------------------------------------------------------- building

/** The item worn in `slot`, if the id names an item of that slot. */
function itemIn(look: Look, slot: Slot): Item | undefined {
  const id = look[slot]
  if (!id || id === 'none') return undefined
  const item = ITEM_BY_ID.get(id)
  return item && item.slot === slot ? item : undefined
}

type Build = { look: Look; mood: Mood; size: number; accent?: string; still: boolean; bare: boolean; faint?: boolean }

function build({ look, mood, size, accent, still, bare, faint }: Build): string {
  const tokens = tokensFor(look, accent)
  let background = ''
  let pet = ''
  let figure = ''
  let effect = ''

  for (const slot of DRAW_ORDER) {
    if (slot === 'background' && bare) continue
    let part = ''
    if (slot === 'body') {
      part = group(paths(raster([BODY], tokens)), '')
      if (tokens.$sheen) {
        part += group(paths(raster([SHEEN_SOFT], tokens)), '')
        part += group(paths(raster([SHEEN_GLINT], tokens), 3), still ? '' : 'a a-twinkle')
      }
    } else if (slot === 'eyes') {
      const moods = itemIn(look, 'eyes')?.moods ?? DOT_EYES
      const layers = mood === 'done' ? moods.happy : mood === 'failed' ? moods.flat : moods.open
      part = group(paths(raster(layers, tokens)), mood === 'working' && !still ? 'eye' : '')
    } else {
      const item = itemIn(look, slot)
      if (!item || !item.layers.length) continue
      const anim = !still && item.anim && ANIMS.has(item.anim) ? item.anim : undefined
      part = group(paths(raster(item.layers, tokens), anim === 'twinkle' ? 3 : 1), anim ? `a a-${anim}` : '')
    }
    if (slot === 'background') background = part
    else if (slot === 'pet') pet = part
    else if (slot === 'effect') effect = part
    else if (FIGURE.has(slot)) figure += part
  }

  const figureAttrs = faint
    ? ' opacity="0.35"'
    : mood === 'working' && !still
      ? ' class="bob"'
      : mood === 'waiting'
        ? ' opacity="0.65"'
        : ''

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ` +
    `width="${W * size}" height="${H * size}" shape-rendering="crispEdges">` +
    (still ? '' : STYLE) +
    background +
    pet +
    `<g${figureAttrs}>${figure}</g>` +
    effect +
    (faint ? '' : badge(mood, still)) +
    '</svg>'
  )
}

// Built strings, by everything they depend on. Bounded: cleared past MAX.
const drawn = new Map<string, string>()
const MAX = 400

function cached(key: string, make: () => string): string {
  const hit = drawn.get(key)
  if (hit !== undefined) return hit
  const svg = make()
  if (drawn.size >= MAX) drawn.clear()
  drawn.set(key, svg)
  return svg
}

/** How many built SVGs are cached (for tests). */
export const cacheSize = (): number => drawn.size

const okSize = (size: number | undefined): number => (typeof size === 'number' && size > 0 && Number.isFinite(size) ? size : 4)

const lookKey = (look: Look): string => DRAW_ORDER.map(slot => look[slot] ?? 'none').join('|')

/** The whole character as one SVG document, `size` px per canvas cell (the canvas is 26×20). */
export function lookSvg(look: Look, mood: Mood, size = 4, opts: LookOpts = {}): string {
  const s = okSize(size)
  const still = !!opts.still
  const bare = !!opts.bare
  const key = `L|${lookKey(look)}|${mood}|${s}|${opts.accent ?? ''}|${still ? 1 : 0}${bare ? 1 : 0}`
  return cached(key, () => build({ look, mood, size: s, accent: opts.accent, still, bare }))
}

/** A still thumbnail of one item for a dressing-room tile: worn by a plain critter. */
export function itemSvg(itemId: string, size = 4, opts: { accent?: string } = {}): string {
  const s = okSize(size)
  const key = `I|${itemId}|${s}|${opts.accent ?? ''}`
  return cached(key, () => {
    const item = ITEM_BY_ID.get(itemId)
    const look: Look = item ? { ...BASE_LOOK, [item.slot]: item.id } : BASE_LOOK
    return build({ look, mood: 'working', size: s, accent: opts.accent, still: true, bare: false, faint: item?.slot === 'background' })
  })
}

const FALLBACK_EMOJI = '🟧'

/** One emoji for the terminal: the hat's, else the prop's, else the outfit's. */
export function lookEmoji(look: Look): string {
  return itemIn(look, 'hat')?.emoji ?? itemIn(look, 'prop')?.emoji ?? itemIn(look, 'outfit')?.emoji ?? FALLBACK_EMOJI
}

// ---------------------------------------------------------------- legacy hats

export const HAT_OPTIONS: { value: Hat; label: string; emoji: string }[] = [
  { value: 'pith', label: 'Explorer pith hat + binoculars', emoji: '🧭' },
  { value: 'hardhat', label: 'Architect hard hat + blueprint', emoji: '🏗️' },
  { value: 'cap', label: 'Trail cap + backpack', emoji: '🎒' },
  { value: 'wig', label: "Judge's wig", emoji: '⚖️' },
  { value: 'deerstalker', label: 'Detective deerstalker + magnifier', emoji: '🔍' },
  { value: 'party', label: 'Party hat', emoji: '🎉' },
  { value: 'wizard', label: 'Wizard hat', emoji: '🧙' },
  { value: 'crown', label: 'Crown', emoji: '👑' },
  { value: 'none', label: 'No hat', emoji: FALLBACK_EMOJI },
]

export const hatEmoji = (hat: Hat): string => HAT_OPTIONS.find(option => option.value === hat)?.emoji ?? FALLBACK_EMOJI

/** The legacy critter for a hat: its look from `lookFromHat`, no accent. */
export function critterSvg(hat: Hat, mood: Mood, size = 4): string {
  return lookSvg(lookFromHat(hat), mood, size)
}
