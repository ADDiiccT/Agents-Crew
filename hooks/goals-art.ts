// The Goals screen's art: a crew-level emblem with an XP ring, showcase cards
// for the next unlocks, a trophy shelf of milestone medals and small role
// level chips. Same dark pixel locker as ui-art.ts: deep navy, one cyan
// accent, tier colors only where an item's rarity is the point, gold only for
// milestones.
//
// Every export is a pure, deterministic function returning one complete
// '<svg …>' document with explicit width and height, for an `Svg` element.
// Text is escaped; motion is CSS that `prefers-reduced-motion` turns off.
// Item art is itemSvg's pixel art nested inside, crisp.

import { RANKS } from './xp'
import { THEME, TIER_COLORS, escapeXml } from './ui-art'
import type { Tier } from './wardrobe/canvas'

// ---------------------------------------------------------------- helpers

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const REDUCED = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'
const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/

/** Milestone gold: earned trophies and their progress rings. */
export const GOLD = { main: '#F4B23E', glow: '#FFDB8F', deep: '#8A5A12' } as const

const n = (v: number): string => String(Math.round(v * 100) / 100)
const clamp01 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)
const okWidth = (v: unknown, d: number, min = 8): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.round(v) : d
const whole = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
const color = (c: unknown, d: string): string => (typeof c === 'string' && HEX.test(c) ? c : d)
const tierOk = (t: unknown): Tier => (typeof t === 'string' && Object.hasOwn(TIER_COLORS, t) ? (t as Tier) : 'common')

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

/** 1234567 → '1,234,567' (no locale: deterministic everywhere). */
export function groupDigits(v: number): string {
  const s = String(whole(v))
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

/** Roughly how wide `text` draws, in px (system-ui averages). */
function textWidth(text: string, fs: number, opts: { bold?: boolean; caps?: boolean; spacing?: number } = {}): number {
  const per = opts.caps ? 0.68 : opts.bold ? 0.58 : 0.54
  const chars = Array.from(text)
  let w = 0
  for (const ch of chars) w += ch.charCodeAt(0) > 0x2fff ? fs : ch === ' ' ? fs * 0.3 : fs * per
  return w + (opts.spacing ?? 0) * chars.length
}

/** `text`, cut with '…' to fit `maxPx`. */
function fit(text: string, maxPx: number, fs: number, opts: Parameters<typeof textWidth>[2] = {}): string {
  if (textWidth(text, fs, opts) <= maxPx) return text
  const chars = Array.from(text)
  while (chars.length > 1 && textWidth(chars.join('') + '…', fs, opts) > maxPx) chars.pop()
  return chars.join('').trimEnd() + '…'
}

/** A font size from `max` down to `min` that fits `text` in `maxPx`, and the text cut to fit at it. */
function fitSize(text: string, maxPx: number, max: number, min: number, opts: Parameters<typeof textWidth>[2] = { bold: true }): [string, number] {
  let fs = max
  while (fs > min && textWidth(text, fs, opts) > maxPx) fs -= 0.5
  return [fit(text, maxPx, fs, opts), fs]
}

/** `text` word-wrapped into at most `lines` lines of `maxPx`; the last one cut with '…'. */
function wrap(text: string, maxPx: number, fs: number, lines: number): string[] {
  // A parenthetical like '(77 / 100)' stays on one line.
  const words = String(text).match(/\([^()]*\)|[^\s(]+(?:\([^()]*\))?|\(/g) ?? []
  const out: string[] = []
  let cur = ''
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!
    const next = cur ? `${cur} ${word}` : word
    if (textWidth(next, fs) <= maxPx || !cur) {
      cur = next
      continue
    }
    if (out.length === lines - 1) {
      cur = fit(`${cur} ${words.slice(i).join(' ')}`, maxPx, fs)
      out.push(cur)
      return out
    }
    out.push(cur)
    cur = word
  }
  if (cur) out.push(fit(cur, maxPx, fs))
  return out.slice(0, lines)
}

const style = (css: string, animated: boolean): string =>
  `<style>text{font-family:${FONT}}${css}${animated ? REDUCED : ''}</style>`

/** A nested copy of another SVG document, placed at x/y/width/height. */
function nest(svg: string, x: number, y: number, w: number, h: number, extra = '', viewBox?: string): string {
  const open = svg.indexOf('>')
  if (typeof svg !== 'string' || !svg.startsWith('<svg') || open < 0) return ''
  let head = svg.slice(0, open).replace(/\s(?:width|height|x|y)="[^"]*"/g, '')
  if (viewBox) head = head.replace(/\sviewBox="[^"]*"/, ` viewBox="${viewBox}"`)
  head += ` x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${extra}`
  return head + svg.slice(open)
}

/** The cells a lookSvg/itemSvg document paints: [x0, y0, x1, y1] (exclusive ends); the whole canvas if none. */
function pixelBox(svg: string): [number, number, number, number] {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const m of String(svg).matchAll(/M(\d+) (\d+)h(\d+)/g)) {
    const x = Number(m[1])
    const y = Number(m[2])
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x + Number(m[3]))
    y1 = Math.max(y1, y + 1)
  }
  return x0 < x1 ? [x0, y0, x1, y1] : [0, 0, 26, 20]
}

/** Item art cropped to its pixels and scaled (in half steps, crisp) to fit a box centered on (cx, cy). */
function placeArt(thumb: string, cx: number, cy: number, maxW: number, maxH: number, extra = '', maxScale = 6): string {
  if (typeof thumb !== 'string' || !thumb.startsWith('<svg')) return ''
  const [x0, y0, x1, y1] = pixelBox(thumb)
  const bw = x1 - x0 + 2
  const bh = y1 - y0 + 2
  const k = Math.max(0.5, Math.min(maxScale, Math.floor(Math.min(maxW / bw, maxH / bh) * 2) / 2))
  return nest(thumb, Math.round(cx - (bw * k) / 2), Math.round(cy - (bh * k) / 2), bw * k, bh * k, extra, `${x0 - 1} ${y0 - 1} ${bw} ${bh}`)
}

// A pointy-top hexagon around (cx, cy).
function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = []
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2
    pts.push(`${n(cx + r * Math.cos(a))},${n(cy + r * Math.sin(a))}`)
  }
  return pts.join(' ')
}

/** The hexagon's six facets (center to each edge), for a cut-gem bevel. */
function hexFacets(cx: number, cy: number, r: number, shades: readonly string[]): string {
  let out = ''
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 2
    const b = (Math.PI / 3) * (i + 1) - Math.PI / 2
    out += `<polygon points="${n(cx)},${n(cy)} ${n(cx + r * Math.cos(a))},${n(cy + r * Math.sin(a))} ${n(cx + r * Math.cos(b))},${n(cy + r * Math.sin(b))}" fill="${shades[i % shades.length]}"/>`
  }
  return out
}

/** A progress arc on a circle, starting at 12 o'clock, clockwise. '' at 0. */
function arc(cx: number, cy: number, r: number, p: number, attrs: string): string {
  if (p <= 0) return ''
  const c = 2 * Math.PI * r
  if (p >= 1) return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="none" ${attrs}/>`
  return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="none" stroke-dasharray="${n(c * p)} ${n(c)}" transform="rotate(-90 ${n(cx)} ${n(cy)})" ${attrs}/>`
}

/** Where an arc of progress p ends. */
function arcEnd(cx: number, cy: number, r: number, p: number): [number, number] {
  const a = 2 * Math.PI * p - Math.PI / 2
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)]
}

// Small glyphs, drawn in a 12×12 box at (x, y), scaled by s.
const LOCK = (x: number, y: number, s: number, fill: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})"><path d="M3.5 5.5V4a2.5 2.5 0 0 1 5 0v1.5" fill="none" stroke="${fill}" stroke-width="1.5"/>` +
  `<rect x="2" y="5.5" width="8" height="6" rx="1.3" fill="${fill}"/></g>`
const DIAMOND = (cx: number, cy: number, r: number, fill: string, extra = ''): string =>
  `<polygon points="${n(cx)},${n(cy - r)} ${n(cx + r)},${n(cy)} ${n(cx)},${n(cy + r)} ${n(cx - r)},${n(cy)}" fill="${fill}"${extra}/>`
const SPARK = (cx: number, cy: number, r: number, fill: string, extra = ''): string =>
  `<path d="M${n(cx)} ${n(cy - r)}Q${n(cx + r * 0.16)} ${n(cy - r * 0.16)} ${n(cx + r)} ${n(cy)}Q${n(cx + r * 0.16)} ${n(cy + r * 0.16)} ${n(cx)} ${n(cy + r)}Q${n(cx - r * 0.16)} ${n(cy + r * 0.16)} ${n(cx - r)} ${n(cy)}Q${n(cx - r * 0.16)} ${n(cy - r * 0.16)} ${n(cx)} ${n(cy - r)}z" fill="${fill}"${extra}/>`
// A trophy cup, for milestones without item art (24×24 box).
const CUP = (x: number, y: number, s: number, fill: string, shade: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">` +
  `<path d="M7 3h10v5a5 5 0 0 1-10 0z" fill="${fill}"/>` +
  `<path d="M7 5H4v1.5A3.5 3.5 0 0 0 7.5 10M17 5h3v1.5A3.5 3.5 0 0 1 16.5 10" fill="none" stroke="${fill}" stroke-width="1.6"/>` +
  `<rect x="11" y="12.5" width="2" height="4" fill="${shade}"/><rect x="8" y="16.5" width="8" height="2.5" rx="1" fill="${fill}"/>` +
  `<rect x="6.5" y="19" width="11" height="2" rx="1" fill="${shade}"/></g>`

// Each document is drawn on its own (an image), so fixed ids are safe and keep output deterministic.
const ID = 'ga'

// ---------------------------------------------------------------- crew emblem

/** How a crew level's crest is colored: the accent, then epic purple from Elite, then gold from Master. */
export function crestTier(level: number): 'accent' | 'epic' | 'legendary' {
  const lv = whole(level)
  return lv >= 15 ? 'legendary' : lv >= 10 ? 'epic' : 'accent'
}

const crestColors = (level: number): { main: string; glow: string } => {
  const t = crestTier(level)
  return t === 'accent' ? { main: THEME.accent, glow: THEME.glow } : TIER_COLORS[t]
}

/** How many rank pips a level shows under its number: one per rank above Recruit (0-6). */
export function rankPips(level: number): number {
  const lv = whole(level)
  return Math.max(0, RANKS.filter(r => lv >= r.level).length - 1)
}

export type EmblemOpts = {
  level: number
  /** 0-1 toward the next level: the ring. */
  progress: number
  /** Default 168. Reads well from about 96 to 240. */
  size?: number
}

type EmblemParts = { defs: string; body: string; css: string }

/** The emblem drawn in a 200×200 box at (x, y) scaled by s, with ids under `id`. */
function emblem(level: number, progress: number, x: number, y: number, s: number, id: string): EmblemParts {
  const lv = whole(level)
  const p = clamp01(progress)
  const { main, glow } = crestColors(lv)
  const deep = mix(main, '#000000', 0.45)
  const light = mix(main, '#FFFFFF', 0.4)
  const cx = 100
  const cy = 100
  const R = 77 // ring radius
  const label = lv > 999 ? '999+' : String(Math.max(1, lv))
  const fs = label.length >= 4 ? 30 : label.length === 3 ? 36 : 46
  const pips = rankPips(lv)

  const defs =
    `<radialGradient id="${id}halo"><stop offset=".45" stop-color="${main}" stop-opacity=".32"/><stop offset="1" stop-color="${main}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id}arc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${glow}"/><stop offset="1" stop-color="${main}"/></linearGradient>` +
    `<radialGradient id="${id}core" cx=".5" cy=".32" r=".75"><stop offset="0" stop-color="#1E2A4A"/><stop offset="1" stop-color="#090E1C"/></radialGradient>` +
    `<linearGradient id="${id}sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<filter id="${id}blur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>` +
    `<filter id="${id}soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>`

  let body = `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">`
  // Halo, breathing.
  body += `<circle class="ga-breathe" cx="${cx}" cy="${cy}" r="99" fill="url(#${id}halo)"/>`
  // Segmented outer ticks: lit up to the progress, dim after.
  const TICKS = 60
  for (let i = 0; i < TICKS; i++) {
    const a = (2 * Math.PI * i) / TICKS - Math.PI / 2
    const major = i % 5 === 0
    const r0 = major ? 88 : 89.5
    const r1 = 93
    const lit = i / TICKS < p
    body +=
      `<line x1="${n(cx + r0 * Math.cos(a))}" y1="${n(cy + r0 * Math.sin(a))}" x2="${n(cx + r1 * Math.cos(a))}" y2="${n(cy + r1 * Math.sin(a))}" ` +
      `stroke="${lit ? glow : THEME.line}" stroke-width="${major ? 1.6 : 1}" stroke-linecap="round"${lit ? '' : ' opacity=".8"'}/>`
  }
  // Ring track.
  body +=
    `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#070B16" stroke-width="11"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${R + 6}" fill="none" stroke="#fff" stroke-opacity=".05"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${R - 6}" fill="none" stroke="#fff" stroke-opacity=".04"/>`
  // Progress arc: a blurred glow under a gradient stroke, a bright head.
  if (p > 0) {
    body +=
      arc(cx, cy, R, p, `stroke="${main}" stroke-width="10" stroke-opacity=".7" filter="url(#${id}blur)"`) +
      arc(cx, cy, R, p, `stroke="url(#${id}arc)" stroke-width="8" stroke-linecap="round"`) +
      arc(cx, cy, R + 2.2, p, `stroke="#fff" stroke-opacity=".28" stroke-width="1.4" stroke-linecap="round"`)
    if (p < 1) {
      const [hx, hy] = arcEnd(cx, cy, R, p)
      body +=
        `<circle cx="${n(hx)}" cy="${n(hy)}" r="7" fill="${glow}" opacity=".7" filter="url(#${id}soft)"/>` +
        `<circle cx="${n(hx)}" cy="${n(hy)}" r="3.2" fill="#fff"/>`
    }
  }
  // A slow glint travelling round the track.
  body += `<g class="ga-orbit"><circle cx="${cx}" cy="${cy - R}" r="2.2" fill="#fff" opacity=".55" filter="url(#${id}soft)"/></g>`
  // Crest: a cut-gem hexagon, a dark core, a top sheen.
  const shades = [light, main, mix(main, '#000000', 0.2), deep, mix(main, '#000000', 0.3), mix(main, '#FFFFFF', 0.15)]
  body +=
    `<polygon points="${hexPoints(cx, cy + 2, 62)}" fill="#000" opacity=".45" filter="url(#${id}soft)"/>` +
    hexFacets(cx, cy, 60, shades) +
    `<polygon points="${hexPoints(cx, cy, 60)}" fill="none" stroke="${glow}" stroke-opacity=".55" stroke-width="1"/>` +
    `<polygon points="${hexPoints(cx, cy, 49)}" fill="url(#${id}core)"/>` +
    `<polygon points="${hexPoints(cx, cy, 49)}" fill="none" stroke="${main}" stroke-opacity=".8" stroke-width="1.2"/>` +
    `<polygon points="${hexPoints(cx, cy, 46.5)}" fill="none" stroke="#fff" stroke-opacity=".06"/>` +
    `<path d="M${n(cx - 42)} ${n(cy - 22)}L${cx} ${n(cy - 46)}L${n(cx + 42)} ${n(cy - 22)}L${n(cx + 42)} ${n(cy - 8)}Q${cx} ${n(cy - 24)} ${n(cx - 42)} ${n(cy - 8)}z" fill="url(#${id}sheen)"/>`
  // Text: LEVEL, the number, rank pips.
  const numY = pips ? cy + fs * 0.36 + 2 : cy + fs * 0.36 + 6
  body +=
    `<text x="${cx}" y="${n(cy - 24)}" font-size="9.5" font-weight="800" letter-spacing="2.4" fill="${glow}" text-anchor="middle" opacity=".9">LEVEL</text>` +
    `<text x="${cx}" y="${n(numY + 1.5)}" font-size="${fs}" font-weight="900" fill="#000" opacity=".5" text-anchor="middle">${escapeXml(label)}</text>` +
    `<text x="${cx}" y="${n(numY)}" font-size="${fs}" font-weight="900" fill="#fff" text-anchor="middle">${escapeXml(label)}</text>`
  if (pips) {
    const gap = 9
    const x0 = cx - ((pips - 1) * gap) / 2
    for (let i = 0; i < pips; i++) body += DIAMOND(x0 + i * gap, cy + 32, 2.8, glow)
  }
  body += '</g>'

  const css =
    `@keyframes ga-br{0%,100%{opacity:.75}50%{opacity:1}}.ga-breathe{animation:ga-br 4.5s ease-in-out infinite}` +
    `@keyframes ga-or{to{transform:rotate(360deg)}}.ga-orbit{transform-origin:${n(x + cx * s)}px ${n(y + cy * s)}px;animation:ga-or 9s linear infinite}`
  return { defs, body, css }
}

/** The crew-level emblem alone: a cut-gem crest with the level, rank pips, and a segmented XP ring. Square. */
export function crewEmblemSvg(o: EmblemOpts): string {
  const S = okWidth(o.size, 168, 32)
  const e = emblem(o.level, o.progress, 0, 0, 1, `${ID}e`)
  return `<svg ${NS} viewBox="0 0 200 200" width="${S}" height="${S}">${style(e.css, true)}<defs>${e.defs}</defs>${e.body}</svg>`
}

// ---------------------------------------------------------------- crew hero

export type CrewHeroOpts = {
  level: number
  /** 0-1 toward the next level. */
  progress: number
  /** XP into this level and XP the level needs (crewLevelInfo's into / needed). */
  into: number
  needed: number
  /** The rank title, e.g. 'Veteran'. Optional. */
  rank?: string
  /** Up to 3 small stats under the text, e.g. { label: 'Milestones', value: '6 / 17' }. */
  stats?: readonly { label: string; value: string }[]
  /** Default 260. Under 440 it stacks (emblem on top); from 440 it lays out side by side. */
  width?: number
}

/** Below this width the hero stacks; from it, the emblem sits left of the text. */
export const CREW_HERO_WIDE = 440

/** How tall crewHeroSvg draws for these options, in px. */
export function crewHeroHeight(o: { width?: number; stats?: readonly unknown[] }): number {
  const W = okWidth(o.width, 260, 200)
  const stats = Array.isArray(o.stats) && o.stats.length > 0
  if (W >= CREW_HERO_WIDE) return 196
  return stats ? 336 : 276
}

/**
 * The Goals screen's hero card: the crew emblem with its XP ring, 'CREW LEVEL N',
 * the rank title, 'X / Y XP' and how much is left, and up to three stats.
 */
export function crewHeroSvg(o: CrewHeroOpts): string {
  const W = okWidth(o.width, 260, 200)
  const H = crewHeroHeight(o)
  const wide = W >= CREW_HERO_WIDE
  const id = `${ID}h`
  const lv = Math.max(1, whole(o.level))
  const p = clamp01(o.progress)
  const into = whole(o.into)
  const needed = whole(o.needed)
  const { main, glow } = crestColors(lv)
  const stats = (Array.isArray(o.stats) ? o.stats : []).slice(0, 3)
  const rank = typeof o.rank === 'string' ? o.rank.trim() : ''
  const xpText = needed ? `${groupDigits(into)} / ${groupDigits(needed)} XP` : `${groupDigits(into)} XP`
  const left = needed > into ? `${groupDigits(needed - into)} XP to level ${lv + 1}` : `Level ${lv + 1} is next`

  const ES = wide ? 164 : 156 // emblem size
  const ex = wide ? 18 : (W - ES) / 2
  const ey = wide ? (H - ES) / 2 : 14
  const e = emblem(lv, p, ex, ey, ES / 200, `${id}e`)

  // Text block.
  const tx = wide ? ex + ES + 22 : W / 2
  const anchor = wide ? 'start' : 'middle'
  const colW = wide ? W - tx - 22 : W - 32
  let ty = wide ? (stats.length ? 52 : 70) : ey + ES + 26
  let text =
    `<text x="${n(tx)}" y="${n(ty)}" font-size="10" font-weight="800" letter-spacing="2.2" fill="${THEME.textDim}" text-anchor="${anchor}">${escapeXml(fit(`CREW LEVEL ${lv}`, colW, 10, { caps: true, spacing: 2.2 }))}</text>`
  ty += wide ? 30 : 27
  const [title, titleFs] = fitSize(rank || `Level ${lv}`, colW, wide ? 28 : 23, 14)
  text += `<text x="${n(tx)}" y="${n(ty)}" font-size="${n(titleFs)}" font-weight="800" fill="#fff" text-anchor="${anchor}">${escapeXml(title)}</text>`
  ty += wide ? 26 : 23
  text += `<text x="${n(tx)}" y="${n(ty)}" font-size="13" font-weight="700" fill="${glow}" text-anchor="${anchor}">${escapeXml(fit(xpText, colW, 13, { bold: true }))}</text>`
  ty += 18
  text += `<text x="${n(tx)}" y="${n(ty)}" font-size="11" fill="${THEME.textDim}" text-anchor="${anchor}">${escapeXml(fit(left, colW, 11))}</text>`

  // Stats: quiet tiles, value over label.
  let statSvg = ''
  if (stats.length) {
    const gap = 8
    const sx0 = wide ? tx : 16
    const sw = ((wide ? colW : W - 32) - gap * (stats.length - 1)) / stats.length
    const sy = wide ? ty + 18 : H - 60
    stats.forEach((st, i) => {
      const x = sx0 + i * (sw + gap)
      const label = String(st?.label ?? '')
      const value = String(st?.value ?? '')
      const [v, vfs] = fitSize(value, sw - 16, 15, 10)
      const [lab, lfs] = fitSize(label.toUpperCase(), sw - 10, 8.5, 7, { caps: true, spacing: 0.8 })
      statSvg +=
        `<rect x="${n(x)}" y="${n(sy)}" width="${n(sw)}" height="44" rx="10" fill="#0A0F1E" fill-opacity=".7"/>` +
        `<rect x="${n(x + 10)}" y="${n(sy)}" width="${n(Math.max(0, sw - 20))}" height="1" fill="#fff" opacity=".06"/>` +
        `<text x="${n(x + sw / 2)}" y="${n(sy + 21)}" font-size="${n(vfs)}" font-weight="800" fill="${THEME.text}" text-anchor="middle">${escapeXml(v)}</text>` +
        `<text x="${n(x + sw / 2)}" y="${n(sy + 35)}" font-size="${n(lfs)}" font-weight="700" letter-spacing=".8" fill="${THEME.textDim}" text-anchor="middle">${escapeXml(lab)}</text>`
    })
  }

  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    style(e.css, true) +
    '<defs>' +
    `<linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#162038"/><stop offset="1" stop-color="#0E1528"/></linearGradient>` +
    `<radialGradient id="${id}spot" cx="${n((ex + ES / 2) / W)}" cy="${n((ey + ES / 2) / H)}" r="${n(wide ? 0.55 : 0.75)}"><stop offset="0" stop-color="${main}" stop-opacity=".16"/><stop offset="1" stop-color="${main}" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="${id}k"><rect width="${W}" height="${H}" rx="16"/></clipPath>` +
    e.defs +
    '</defs>' +
    `<rect width="${W}" height="${H}" rx="16" fill="url(#${id}bg)"/>` +
    `<g clip-path="url(#${id}k)"><rect width="${W}" height="${H}" fill="url(#${id}spot)"/>` +
    // Faint pixel dust in the corners: the locker's texture.
    dust(W, H) +
    '</g>' +
    e.body +
    text +
    statSvg +
    `<rect x="16" y="1" width="${W - 32}" height="1" fill="#fff" opacity=".08"/>` +
    '</svg>'
  )
}

/** A deterministic scatter of tiny square "pixels" (no randomness: a fixed lattice walk). */
function dust(W: number, H: number): string {
  let out = ''
  for (let i = 0; i < 14; i++) {
    const x = (i * 97 + 23) % W
    const y = (i * 53 + 11) % H
    const s = i % 3 === 0 ? 2 : 1.5
    out += `<rect x="${n(x)}" y="${n(y)}" width="${s}" height="${s}" fill="#fff" opacity="${i % 4 === 0 ? '.10' : '.05'}"/>`
  }
  return out
}

// ---------------------------------------------------------------- next-unlock card

/** How tall unlockCardSvg draws, in px, at any width. */
export const UNLOCK_CARD_HEIGHT = 212

export type UnlockCardOpts = {
  /** itemSvg(itemId, …) output. */
  itemThumb: string
  tier: Tier
  name: string
  /** E.g. 'Reach Explorer level 5 (now 3)'; wraps to two lines. */
  requirement: string
  /** 0-1. */
  progress: number
  /** Default 184; at least 136. */
  width?: number
  /** The closest goal: a 'NEXT UP' tag and a brighter frame. */
  highlight?: boolean
}

/** A showcase card for one locked item: its art in a tier-lit display, name, tier, requirement and progress. */
export function unlockCardSvg(o: UnlockCardOpts): string {
  const W = okWidth(o.width, 184, 136)
  const H = UNLOCK_CARD_HEIGHT
  const tier = tierOk(o.tier)
  const t = TIER_COLORS[tier]
  const p = clamp01(o.progress)
  const hi = !!o.highlight
  const id = `${ID}u`
  const fancy = tier === 'epic' || tier === 'legendary'
  const pad = 12
  const art = { x: 8, y: 8, w: W - 16, h: 104 }
  const acx = W / 2
  const acy = art.y + art.h / 2 + 2

  let rays = ''
  if (tier !== 'common') {
    const count = 12
    for (let i = 0; i < count; i++) {
      const a = (360 / count) * i
      rays += `<polygon points="${n(acx)},${n(acy)} ${n(acx - 7)},${n(acy - 90)} ${n(acx + 7)},${n(acy - 90)}" transform="rotate(${a} ${n(acx)} ${n(acy)})"/>`
    }
    rays = `<g class="${tier === 'legendary' ? 'ga-spin' : ''}" fill="${t.glow}" opacity="${tier === 'legendary' ? '.12' : '.07'}">${rays}</g>`
  }

  const shine = fancy
    ? `<g clip-path="url(#${id}ak)"><rect class="ga-shine" x="${n(art.x - 70)}" y="${art.y}" width="44" height="${art.h}" fill="url(#${id}sh)" transform="skewX(-18)"/></g>`
    : ''

  const [name, nameFs] = fitSize(String(o.name ?? ''), W - pad * 2, 15, 11.5)
  const req = wrap(String(o.requirement ?? ''), W - pad * 2, 11, 2)
  const pct = `${Math.round(p * 100)}%`
  const barY = H - 18
  const barX = pad
  const barW = W - pad * 2 - 40
  const fw = p <= 0 ? 0 : Math.max(6, barW * p)

  const tag = hi
    ? `<rect x="${art.x + 8}" y="${art.y + 8}" width="58" height="17" rx="8.5" fill="${t.main}"/>` +
      `<text x="${art.x + 37}" y="${art.y + 19.8}" font-size="8.5" font-weight="900" letter-spacing="1.1" fill="#0B1020" text-anchor="middle">NEXT UP</text>`
    : ''

  const css =
    (fancy ? `@keyframes ga-sh{0%{transform:skewX(-18deg) translateX(0)}60%,100%{transform:skewX(-18deg) translateX(${n(W + 120)}px)}}.ga-shine{animation:ga-sh 4.2s ease-in-out 1.2s infinite}` : '') +
    (tier === 'legendary' ? `@keyframes ga-sp{to{transform:rotate(360deg)}}.ga-spin{transform-origin:${n(acx)}px ${n(acy)}px;animation:ga-sp 40s linear infinite}` : '') +
    (hi ? `@keyframes ga-pu{0%,100%{opacity:.55}50%{opacity:1}}.ga-pulse{animation:ga-pu 2.8s ease-in-out infinite}` : '')
  const animated = css !== ''

  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    style(css, animated) +
    '<defs>' +
    `<linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#172039"/><stop offset="1" stop-color="#0F1629"/></linearGradient>` +
    `<radialGradient id="${id}glow" cx=".5" cy=".78" r=".7"><stop offset="0" stop-color="${t.main}" stop-opacity="${tier === 'common' ? '.16' : '.42'}"/><stop offset=".7" stop-color="${t.main}" stop-opacity=".04"/><stop offset="1" stop-color="${t.main}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id}well" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A0F1F"/><stop offset="1" stop-color="#121A30"/></linearGradient>` +
    `<linearGradient id="${id}sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="${id}bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(t.main, '#000000', 0.2)}"/><stop offset="1" stop-color="${t.glow}"/></linearGradient>` +
    `<filter id="${id}b" x="-20%" y="-200%" width="140%" height="500%"><feGaussianBlur stdDeviation="3"/></filter>` +
    `<filter id="${id}fb" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3.5"/></filter>` +
    `<clipPath id="${id}ak"><rect x="${art.x}" y="${art.y}" width="${art.w}" height="${art.h}" rx="10"/></clipPath>` +
    '</defs>' +
    // Card
    (hi ? `<rect class="ga-pulse" x="2" y="2" width="${W - 4}" height="${H - 4}" rx="14" fill="none" stroke="${t.main}" stroke-width="3" filter="url(#${id}fb)"/>` : '') +
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="14" fill="url(#${id}bg)"/>` +
    `<rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="13.5" fill="none" stroke="${hi ? t.main : THEME.line}" stroke-opacity="${hi ? '.85' : '.55'}"/>` +
    // Display well: tier light from below, rays, the item, a floor.
    `<rect x="${art.x}" y="${art.y}" width="${art.w}" height="${art.h}" rx="10" fill="url(#${id}well)"/>` +
    `<g clip-path="url(#${id}ak)">` +
    rays +
    `<rect x="${art.x}" y="${art.y}" width="${art.w}" height="${art.h}" fill="url(#${id}glow)"/>` +
    `<ellipse cx="${n(acx)}" cy="${art.y + art.h - 10}" rx="${n(Math.min(56, art.w * 0.36))}" ry="6" fill="#000" opacity=".4"/>` +
    `<ellipse cx="${n(acx)}" cy="${art.y + art.h - 10}" rx="${n(Math.min(56, art.w * 0.36))}" ry="6" fill="none" stroke="${t.glow}" stroke-opacity=".25"/>` +
    '</g>' +
    placeArt(o.itemThumb, acx, acy - 2, Math.min(art.w - 24, 120), art.h - 20, ' opacity=".96"') +
    shine +
    `<rect x="${art.x + 10}" y="${art.y}" width="${art.w - 20}" height="1" fill="#fff" opacity=".08"/>` +
    tag +
    `<circle cx="${art.x + art.w - 16}" cy="${art.y + 16}" r="9" fill="#0B1020" fill-opacity=".75"/>` +
    LOCK(art.x + art.w - 21.4, art.y + 10.6, 0.9, t.glow) +
    // Text
    `<text x="${pad}" y="${art.y + art.h + 22}" font-size="${n(nameFs)}" font-weight="800" fill="#fff">${escapeXml(name)}</text>` +
    DIAMOND(pad + 3.5, art.y + art.h + 34.5, 3.5, t.main) +
    `<text x="${pad + 11}" y="${art.y + art.h + 38}" font-size="9" font-weight="800" letter-spacing="1.4" fill="${t.glow}">${escapeXml(t.label.toUpperCase())}</text>` +
    req.map((line, i) => `<text x="${pad}" y="${art.y + art.h + 55 + i * 14}" font-size="11" fill="${THEME.textDim}">${escapeXml(line)}</text>`).join('') +
    // Progress
    `<rect x="${barX}" y="${barY}" width="${n(barW)}" height="6" rx="3" fill="#070B16"/>` +
    (fw > 0
      ? `<rect x="${barX}" y="${barY}" width="${n(fw)}" height="6" rx="3" fill="${t.main}" opacity=".6" filter="url(#${id}b)"/>` +
        `<rect x="${barX}" y="${barY}" width="${n(fw)}" height="6" rx="3" fill="url(#${id}bar)"/>` +
        `<rect x="${barX + 2}" y="${barY + 0.8}" width="${n(Math.max(0, fw - 4))}" height="1.4" rx=".7" fill="#fff" opacity=".35"/>`
      : '') +
    `<text x="${W - pad}" y="${barY + 6.5}" font-size="12" font-weight="800" fill="${p > 0 ? t.glow : THEME.textDim}" text-anchor="end">${pct}</text>` +
    '</svg>'
  )
}

// ---------------------------------------------------------------- trophies

/** A trophy cell's size at width 84 (the default); other widths scale both. */
export const TROPHY = { width: 84, height: 112 } as const

/** How tall trophySvg draws at `width`. */
export const trophyHeight = (width?: number): number => Math.round((okWidth(width, TROPHY.width, 48) * TROPHY.height) / TROPHY.width)

export type TrophyOpts = {
  earned: boolean
  /** 0-1 toward earning it (ignored once earned). */
  progress?: number
  /** itemSvg of an item the milestone unlocks; a trophy cup when absent. */
  itemThumb?: string
  /** The milestone's name, e.g. 'Centurion'. */
  label: string
  /** A short line under the name, e.g. '41 / 100'; 'Earned' when earned and absent. */
  detail?: string
  /** Default 84 (height 112); at least 48. */
  width?: number
}

/**
 * One milestone medal on the trophy shelf. Earned: a gold coin with the item in
 * full color, a shine and sparkles. Not yet: a dark coin with the item as a
 * silhouette and a gold progress ring.
 */
export function trophySvg(o: TrophyOpts): string {
  const S = okWidth(o.width, TROPHY.width, 48)
  const VW = TROPHY.width
  const VH = TROPHY.height
  const id = `${ID}t`
  const earned = !!o.earned
  const p = earned ? 1 : clamp01(o.progress)
  const cx = VW / 2
  const cy = 42
  const R = 30
  let thumb = typeof o.itemThumb === 'string' && o.itemThumb.startsWith('<svg') ? o.itemThumb : ''
  // A whole-canvas scene has no outline worth a silhouette: show the cup instead until earned.
  if (thumb && !earned) {
    const [x0, y0, x1, y1] = pixelBox(thumb)
    if (x1 - x0 >= 24 && y1 - y0 >= 18) thumb = ''
  }
  const [label, lfs] = fitSize(String(o.label ?? ''), VW - 4, 11, 8)
  const detail = typeof o.detail === 'string' && o.detail ? o.detail : earned ? 'Earned' : p > 0 ? `${Math.round(p * 100)}%` : 'Locked'

  let medal = ''
  if (earned) {
    // Coin rim: notched gold.
    let notches = ''
    for (let i = 0; i < 36; i++) {
      const a = (2 * Math.PI * i) / 36
      notches += `<circle cx="${n(cx + (R + 1) * Math.cos(a))}" cy="${n(cy + (R + 1) * Math.sin(a))}" r="1.5" fill="${GOLD.deep}"/>`
    }
    medal =
      `<circle class="ga-breathe" cx="${cx}" cy="${cy}" r="${R + 9}" fill="url(#${id}halo)"/>` +
      notches +
      `<circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#${id}rim)"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${R - 4.5}" fill="url(#${id}face)"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${R - 4.5}" fill="none" stroke="#2A1A06" stroke-width="1.4"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${R - 6.5}" fill="none" stroke="${GOLD.glow}" stroke-opacity=".35" stroke-width=".8"/>` +
      `<g clip-path="url(#${id}c)">` +
      (thumb ? placeArt(thumb, cx, cy + 1, 46, 42, '', 3) : CUP(cx - 15, cy - 15, 1.25, GOLD.glow, GOLD.main)) +
      `<rect class="ga-coin" x="${cx - R - 30}" y="${cy - R}" width="16" height="${R * 2}" fill="#fff" opacity=".35" transform="rotate(20 ${cx} ${cy})"/>` +
      '</g>' +
      SPARK(cx + R - 3, cy - R + 5, 5, '#fff', ' class="ga-tw"') +
      SPARK(cx - R + 4, cy + R - 9, 3, GOLD.glow, ' class="ga-tw2"')
  } else {
    medal =
      `<circle cx="${cx}" cy="${cy}" r="${R + 3}" fill="none" stroke="#070B16" stroke-width="4"/>` +
      arc(cx, cy, R + 3, p, `stroke="${GOLD.main}" stroke-width="3" stroke-linecap="round" stroke-opacity=".9"`) +
      `<circle cx="${cx}" cy="${cy}" r="${R - 1}" fill="url(#${id}dark)"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${R - 1}" fill="none" stroke="${THEME.line}" stroke-width="1"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${R - 5}" fill="none" stroke="#fff" stroke-opacity=".04" stroke-dasharray="2 3"/>` +
      `<g clip-path="url(#${id}c)" filter="url(#${id}sil)" opacity=".95">` +
      (thumb ? placeArt(thumb, cx, cy + 1, 46, 42, '', 3) : CUP(cx - 15, cy - 15, 1.25, '#fff', '#fff')) +
      '</g>' +
      `<circle cx="${cx}" cy="${cy + R - 3}" r="7.5" fill="#0B1020" stroke="${THEME.line}"/>` +
      LOCK(cx - 4.8, cy + R - 8, 0.8, THEME.textDim)
  }

  const css = earned
    ? `@keyframes ga-br{0%,100%{opacity:.7}50%{opacity:1}}.ga-breathe{animation:ga-br 3.8s ease-in-out infinite}` +
      `@keyframes ga-co{0%{transform:translateX(0)}55%,100%{transform:translateX(${R * 2 + 60}px)}}.ga-coin{animation:ga-co 5s ease-in-out 1.5s infinite}` +
      `@keyframes ga-tw{0%,100%{opacity:.15}50%{opacity:1}}.ga-tw{animation:ga-tw 2.6s ease-in-out infinite}.ga-tw2{animation:ga-tw 3.4s ease-in-out .9s infinite}`
    : ''

  return (
    `<svg ${NS} viewBox="0 0 ${VW} ${VH}" width="${S}" height="${trophyHeight(S)}">` +
    style(css, earned) +
    '<defs>' +
    `<clipPath id="${id}c"><circle cx="${cx}" cy="${cy}" r="${R - 4.5}"/></clipPath>` +
    (earned
      ? `<radialGradient id="${id}halo"><stop offset=".55" stop-color="${GOLD.main}" stop-opacity=".38"/><stop offset="1" stop-color="${GOLD.main}" stop-opacity="0"/></radialGradient>` +
        `<linearGradient id="${id}rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE7A6"/><stop offset=".5" stop-color="${GOLD.main}"/><stop offset="1" stop-color="${GOLD.deep}"/></linearGradient>` +
        `<radialGradient id="${id}face" cx=".5" cy=".42" r=".7"><stop offset="0" stop-color="#6B4512"/><stop offset=".75" stop-color="#3A250A"/><stop offset="1" stop-color="#2A1A06"/></radialGradient>`
      : `<radialGradient id="${id}dark" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#18213A"/><stop offset="1" stop-color="#0B1120"/></radialGradient>` +
        // Every painted pixel becomes one flat dark slate: a silhouette.
        `<filter id="${id}sil" x="0" y="0" width="100%" height="100%"><feColorMatrix type="matrix" values="0 0 0 0 .24  0 0 0 0 .3  0 0 0 0 .43  0 0 0 1 0"/></filter>`) +
    '</defs>' +
    // Plinth
    `<ellipse cx="${cx}" cy="${cy + R + 8}" rx="${R - 4}" ry="3.5" fill="#000" opacity=".45"/>` +
    medal +
    `<text x="${cx}" y="${VH - 22}" font-size="${n(lfs)}" font-weight="800" fill="${earned ? '#fff' : THEME.text}" text-anchor="middle"${earned ? '' : ' opacity=".8"'}>${escapeXml(label)}</text>` +
    `<text x="${cx}" y="${VH - 8}" font-size="9.5" font-weight="${earned ? 800 : 600}" fill="${earned ? GOLD.glow : THEME.textDim}" text-anchor="middle"${earned ? ' letter-spacing=".8"' : ''}>${escapeXml(fit(earned && !o.detail ? detail.toUpperCase() : detail, VW - 6, 9.5))}</text>` +
    '</svg>'
  )
}

/** How many trophies of `trophyWidth` fit one row of `width` with `gap` between them (at least 1). */
export function trophiesPerRow(width: number, trophyWidth: number = TROPHY.width, gap = 8): number {
  const w = okWidth(width, 0, 1)
  const tw = okWidth(trophyWidth, TROPHY.width, 48)
  return Math.max(1, Math.floor((w + gap) / (tw + gap)))
}

// ---------------------------------------------------------------- role chip

/** How tall roleLevelSvg draws, in px, at any width. */
export const ROLE_CHIP_HEIGHT = 40

/** A small 'XP by role' chip: a mini level hex in the role's color, the role's name and a thin bar. */
export function roleLevelSvg(o: { level: number; label: string; progress: number; color?: string; width?: number }): string {
  const W = okWidth(o.width, 124, 80)
  const H = ROLE_CHIP_HEIGHT
  const c = color(o.color, THEME.accent)
  const light = mix(c, '#FFFFFF', 0.4)
  const lv = Math.max(1, whole(o.level))
  const num = lv > 999 ? '999+' : String(lv)
  const p = clamp01(o.progress)
  const cx = 20
  const cy = 20
  const fs = num.length >= 3 ? 9 : 11.5
  const tx = 40
  const tw = W - tx - 10
  const fw = p <= 0 ? 0 : Math.max(3, tw * p)
  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    style('', false) +
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="10" fill="${THEME.panel}"/>` +
    hexFacets(cx, cy, 15, [light, c, mix(c, '#000000', 0.2), mix(c, '#000000', 0.4), mix(c, '#000000', 0.3), mix(c, '#FFFFFF', 0.15)]) +
    `<polygon points="${hexPoints(cx, cy, 11.5)}" fill="#0B1020"/>` +
    `<polygon points="${hexPoints(cx, cy, 11.5)}" fill="none" stroke="${c}" stroke-opacity=".7"/>` +
    `<text x="${cx}" y="${n(cy + fs * 0.36)}" font-size="${fs}" font-weight="900" fill="#fff" text-anchor="middle">${escapeXml(num)}</text>` +
    `<text x="${tx}" y="18" font-size="11.5" font-weight="700" fill="${THEME.text}">${escapeXml(fit(String(o.label ?? ''), tw, 11.5, { bold: true }))}</text>` +
    `<rect x="${tx}" y="25" width="${n(tw)}" height="4" rx="2" fill="#070B16"/>` +
    (fw > 0 ? `<rect x="${tx}" y="25" width="${n(fw)}" height="4" rx="2" fill="${c}"/>` : '') +
    '</svg>'
  )
}

// ---------------------------------------------------------------- page dots

/** How tall pageDotsSvg draws. */
export const PAGE_DOTS_HEIGHT = 10

/** A row of page dots (the active one a wide pill), for a paged trophy shelf. '' for one page or fewer. */
export function pageDotsSvg(o: { pages: number; page: number; color?: string }): string {
  const pages = Math.min(24, whole(o.pages))
  if (pages <= 1) return ''
  const page = Math.min(pages - 1, whole(o.page))
  const c = color(o.color, THEME.accent)
  const gap = 6
  let x = 1
  let body = ''
  for (let i = 0; i < pages; i++) {
    const w = i === page ? 16 : 6
    body += `<rect x="${x}" y="2" width="${w}" height="6" rx="3" fill="${i === page ? c : THEME.line}"/>`
    x += w + gap
  }
  const W = x - gap + 1
  return `<svg ${NS} viewBox="0 0 ${W} ${PAGE_DOTS_HEIGHT}" width="${W}" height="${PAGE_DOTS_HEIGHT}">${body}</svg>`
}
