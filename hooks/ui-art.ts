// The dressing room's game-UI art: a hero showcase, framed item tiles, XP
// bars, level badges, tab icons and the item detail strip. "Dark game locker":
// deep navy panels, a spotlight stage, rarity-colored frames, restrained glow.
//
// Every export is a pure function returning one complete '<svg …>' document
// for an `Svg` element (desktop, VS Code and mobile draw them; the terminal
// uses plain text instead). Text is escaped; animation is CSS that
// `prefers-reduced-motion` turns off. The character itself is lookSvg's pixel
// art nested inside, crisp; everything around it is smooth vector.

import type { Look } from '../types'
import { lookSvg } from './art'
import type { Mood } from './art'
import type { Slot, Tier } from './wardrobe/canvas'

// ---------------------------------------------------------------- palette

/** The locker's colors. Put the SVGs on `bg` (or `panel`) Boxes so their edges vanish. */
export const THEME = {
  /** The page behind everything. */
  bg: '#0B1020',
  /** Cards, the tab bar, the grid's well. */
  panel: '#121A2B',
  /** A raised or hovered panel; the selected tab. */
  panelHi: '#1B2540',
  /** Hairlines and borders. */
  line: '#283552',
  text: '#E8EDF7',
  textDim: '#8792AB',
  /** Selection, XP and the active tab. */
  accent: '#4CC9FF',
  /** A brighter accent for highlights and glows. */
  glow: '#9BE3FF',
} as const

export const TIER_COLORS: Record<Tier, { main: string; glow: string; label: string }> = {
  common: { main: '#8C96A8', glow: '#C3CAD6', label: 'Common' },
  rare: { main: '#3D8BFF', glow: '#8DBBFF', label: 'Rare' },
  epic: { main: '#A35CFF', glow: '#CFA6FF', label: 'Epic' },
  legendary: { main: '#F4B23E', glow: '#FFDB8F', label: 'Legendary' },
}

export const TIER_LABELS: Record<Tier, string> = {
  common: 'Common',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
}

// ---------------------------------------------------------------- helpers

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const REDUCED = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'
const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/

/** Text made safe for SVG content and attribute values. */
export function escapeXml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const n = (v: number): string => String(Math.round(v * 100) / 100)
const clamp01 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)
const okWidth = (v: unknown, d: number, min = 8): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.round(v) : d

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

const color = (c: unknown, d: string): string => (typeof c === 'string' && HEX.test(c) ? c : d)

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
function fitSize(text: string, maxPx: number, max: number, min: number, bold = true): [string, number] {
  let fs = max
  while (fs > min && textWidth(text, fs, { bold }) > maxPx) fs -= 1
  return [fit(text, maxPx, fs, { bold }), fs]
}

const style = (css: string, animated: boolean): string =>
  `<style>text{font-family:${FONT}}${css}${animated ? REDUCED : ''}</style>`

/** A nested copy of another SVG document, placed at x/y/width/height. */
function nest(svg: string, x: number, y: number, w: number, h: number, extra = '', viewBox?: string): string {
  const attrs = ` x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${extra}`
  const open = svg.indexOf('>')
  if (!svg.startsWith('<svg') || open < 0) return ''
  let head = svg.slice(0, open).replace(/\s(?:width|height|x|y)="[^"]*"/g, '')
  if (viewBox) head = head.replace(/\sviewBox="[^"]*"/, ` viewBox="${viewBox}"`)
  head += attrs
  return head + svg.slice(open)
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

// Small glyphs, drawn in a 12×12 box at (x, y), scaled by s.
const LOCK = (x: number, y: number, s: number, fill: string): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})"><path d="M3.5 5.5V4a2.5 2.5 0 0 1 5 0v1.5" fill="none" stroke="${fill}" stroke-width="1.5"/>` +
  `<rect x="2" y="5.5" width="8" height="6" rx="1.3" fill="${fill}"/></g>`
const CHECK = (x: number, y: number, s: number, stroke: string): string =>
  `<path transform="translate(${n(x)} ${n(y)}) scale(${n(s)})" d="M2.5 6.3l2.4 2.4 4.6-5" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
const FLAME = (x: number, y: number, s: number): string =>
  `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})"><path d="M6 .5C6.6 3 9.8 4.4 9.8 7.6A3.8 3.8 0 0 1 2.2 7.6C2.2 5.8 3.3 4.9 3.9 4.1c.2 1 .7 1.6 1.4 1.9C5.1 4.2 5.4 2 6 .5z" fill="#FF7A3D"/>` +
  `<path d="M6 6c.4 1.1 1.8 1.6 1.8 3a1.8 1.8 0 0 1-3.6 0c0-.9.6-1.4 1-1.8.1.4.3.6.6.7C5.7 7.3 5.8 6.6 6 6z" fill="#FFD36B"/></g>`

// ---------------------------------------------------------------- xp bar

// Each document is drawn on its own (an image), so fixed ids are safe and keep output deterministic.
const nextId = (p: string): string => `k${p}`

type BarSpec = { x: number; y: number; w: number; h: number; progress: number; color: string; animated: boolean; id: string }

/** The bar's defs (gradients, clip, glow) and body. */
function bar({ x, y, w, h, progress, color: c, animated, id }: BarSpec): { defs: string; body: string; css: string } {
  const p = clamp01(progress)
  const r = h / 2
  const fw = p <= 0 ? 0 : Math.max(h, w * p)
  const light = mix(c, '#FFFFFF', 0.45)
  const deep = mix(c, '#000000', 0.25)
  const defs =
    `<linearGradient id="${id}f" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${deep}"/><stop offset="1" stop-color="${light}"/></linearGradient>` +
    `<linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<filter id="${id}g" x="-10%" y="-150%" width="120%" height="400%"><feGaussianBlur stdDeviation="${n(Math.max(2, h * 0.45))}"/></filter>` +
    `<clipPath id="${id}c"><rect x="${n(x)}" y="${n(y)}" width="${n(fw)}" height="${n(h)}" rx="${n(r)}"/></clipPath>`
  let body =
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="#070B16" stroke="${THEME.line}" stroke-width="1"/>`
  // Quarter ticks, faint.
  for (const t of [0.25, 0.5, 0.75]) body += `<rect x="${n(x + w * t)}" y="${n(y + 2)}" width="1" height="${n(h - 4)}" fill="#fff" opacity=".06"/>`
  if (fw > 0) {
    body +=
      `<rect x="${n(x)}" y="${n(y)}" width="${n(fw)}" height="${n(h)}" rx="${n(r)}" fill="${c}" opacity=".55" filter="url(#${id}g)"/>` +
      `<rect x="${n(x)}" y="${n(y)}" width="${n(fw)}" height="${n(h)}" rx="${n(r)}" fill="url(#${id}f)"/>` +
      `<rect x="${n(x + r * 0.6)}" y="${n(y + 1)}" width="${n(Math.max(0, fw - r * 1.2))}" height="${n(Math.max(1, h * 0.3))}" rx="${n(h * 0.15)}" fill="#fff" opacity=".28"/>`
    if (animated) body += `<g clip-path="url(#${id}c)"><rect class="k-shine" x="${n(x - 48)}" y="${n(y)}" width="40" height="${n(h)}" fill="url(#${id}s)"/></g>`
  }
  const css = animated
    ? `@keyframes k-sw{0%{transform:translateX(0)}55%,100%{transform:translateX(${n(w + 56)}px)}}` +
      `.k-shine{animation:k-sw 3.6s ease-in-out 1s infinite}`
    : ''
  return { defs, body, css }
}

/**
 * How tall xpBarSvg draws, in px: give it to the Svg's `height`, so a surface
 * that draws Svgs as images keeps the row's height while a new one loads.
 */
export function xpBarHeight(o: { label?: string; height?: number }): number {
  return (o.label ? 18 : 4) + okWidth(o.height, 10, 4) + 4
}

/** A standalone glowing XP bar, `height` px thick (default 10) with an optional label above. */
export function xpBarSvg(o: { progress: number; label?: string; width?: number; height?: number; color?: string }): string {
  const W = okWidth(o.width, 240, 24)
  const h = okWidth(o.height, 10, 4)
  const c = color(o.color, THEME.accent)
  const top = o.label ? 18 : 4
  const H = xpBarHeight(o)
  const id = nextId('x')
  const b = bar({ x: 1, y: top, w: W - 2, h, progress: o.progress, color: c, animated: true, id })
  const pct = `${Math.round(clamp01(o.progress) * 100)}%`
  const label = o.label
    ? `<text x="1" y="12" font-size="11" font-weight="600" fill="${THEME.text}">${escapeXml(fit(o.label, W - 44, 11))}</text>` +
      `<text x="${W - 1}" y="12" font-size="10" font-weight="600" fill="${THEME.textDim}" text-anchor="end">${pct}</text>`
    : ''
  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    style(b.css, true) +
    `<defs>${b.defs}</defs>${label}${b.body}</svg>`
  )
}

// ---------------------------------------------------------------- level badge

function badge(cx: number, cy: number, r: number, level: number, id: string): { defs: string; body: string } {
  const lv = Math.max(0, Math.floor(Number.isFinite(level) ? level : 0))
  const label = String(lv)
  const fs = r * (label.length >= 3 ? 0.62 : label.length === 2 ? 0.8 : 0.9)
  const defs =
    `<linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22325A"/><stop offset="1" stop-color="#0E1528"/></linearGradient>` +
    `<linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${THEME.glow}"/><stop offset="1" stop-color="${mix(THEME.accent, '#000000', 0.25)}"/></linearGradient>`
  const body =
    `<polygon points="${hexPoints(cx, cy, r)}" fill="url(#${id}r)"/>` +
    `<polygon points="${hexPoints(cx, cy, r * 0.84)}" fill="url(#${id}b)"/>` +
    `<polygon points="${hexPoints(cx, cy, r * 0.84)}" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="1"/>` +
    `<text x="${n(cx)}" y="${n(cy + fs * 0.36)}" font-size="${n(fs)}" font-weight="800" fill="#fff" text-anchor="middle">${label}</text>`
  return { defs, body }
}

/** A small hexagonal level badge (default 28 px). */
export function levelBadgeSvg(level: number, size = 28): string {
  const S = okWidth(size, 28, 8)
  const id = nextId('b')
  const b = badge(14, 14, 13.4, level, id)
  return `<svg ${NS} viewBox="0 0 28 28" width="${S}" height="${S}">${style('', false)}<defs>${b.defs}</defs>${b.body}</svg>`
}

// ---------------------------------------------------------------- hero

export type HeroOpts = {
  look: Look
  mood: Mood
  /** The role's accent color: the floor glow and the role line. */
  accent: string
  name: string
  roleLabel: string
  rank: string
  level: number
  /** 0-1 toward the next level. */
  xpProgress: number
  /** E.g. '340 / 500 XP'. */
  xpText: string
  /** Default 560 (height 220). Reads well from about 440 to 720. */
  width?: number
  /** Trying on a locked item: a 'PREVIEW' ribbon. */
  locked?: boolean
  /** Days in a row; a chip when 2 or more. */
  streak?: number
}

/** The look's background scene alone (lookSvg with and without it), or '' when it has none. */
function backgroundOf(look: Look, mood: Mood, accent: string): string {
  if (!look.background || look.background === 'none') return ''
  const full = lookSvg(look, mood, 1, { accent })
  const bare = lookSvg(look, mood, 1, { accent, bare: true })
  const styleEnd = bare.indexOf('</style>')
  const at = styleEnd >= 0 ? styleEnd + 8 : bare.indexOf('>') + 1
  const len = full.length - bare.length
  if (len <= 0 || at <= 0) return ''
  if (full.slice(0, at) !== bare.slice(0, at) || full.slice(at + len) !== bare.slice(at)) return ''
  return full.slice(at, at + len)
}

/** How tall heroSvg draws, in px, at any width. */
export const HERO_HEIGHT = 220

/** The showcase banner: the character on a spotlit stage with name, role, rank, level and XP. */
export function heroSvg(o: HeroOpts): string {
  const W = okWidth(o.width, 560, 320)
  const H = HERO_HEIGHT
  const cx = W / 2
  const accent = color(o.accent, THEME.accent)
  const accentText = mix(accent, '#FFFFFF', 0.35)
  const id = nextId('h')
  const s = W < 500 ? 6 : 7
  const fy = 156 // floor: the pedestal's top face
  const cw = 26 * s
  const ch = 20 * s
  const cy0 = fy - 19 * s // feet (canvas row 18) land on the pedestal
  const pr = Math.min(96, cw * 0.5) // pedestal radius

  // The character: the look's own background scene (vignetted into the stage), then the figure.
  const scene = backgroundOf(o.look, o.mood, accent)
  const figure = lookSvg(o.look, o.mood, 1, { accent, bare: true })
  // The look's background becomes the stage's ambience: stretched, blurred and dimmed behind everything.
  const sceneSvg = scene
    ? `<g opacity=".5" filter="url(#${id}env)">${nest(`<svg ${NS} viewBox="1 1 24 17" preserveAspectRatio="xMidYMid slice">${scene}</svg>`, -24, -24, W + 48, H + 48)}</g>` +
      `<rect width="${W}" height="${H}" fill="#0B1020" opacity=".35"/>`
    : ''

  // Left column: level badge + rank, then name + role.
  const colW = cx - cw / 2 - 24 - 6
  const [name, nameFs] = fitSize(o.name, colW - 10, 24, 15)
  const role = fit(o.roleLabel.toUpperCase(), colW - 10, 10.5, { caps: true, spacing: 1.4 })
  const [rankTitle, rankFs] = fitSize(o.rank, colW - 54, 15, 12)
  const lv = Math.max(0, Math.floor(Number.isFinite(o.level) ? o.level : 0))
  const b = badge(46, 48, 22, lv, id)

  const xpb = bar({ x: 24, y: 193, w: W - 48, h: 8, progress: o.xpProgress, color: THEME.accent, animated: true, id: id + 'x' })

  const streak = typeof o.streak === 'number' && o.streak >= 2 ? Math.floor(o.streak) : 0
  let streakSvg = ''
  if (streak) {
    const label = `${streak}-day streak`
    const tw = textWidth(label, 11, { bold: true })
    const cwid = tw + 34
    const x0 = W - 24 - cwid
    streakSvg =
      `<rect x="${n(x0)}" y="128" width="${n(cwid)}" height="22" rx="11" fill="#2A1610" stroke="#FF7A3D" stroke-opacity=".55"/>` +
      FLAME(x0 + 8, 133, 1) +
      `<text x="${n(x0 + 24)}" y="143" font-size="11" font-weight="700" fill="#FFC9A8">${escapeXml(label)}</text>`
  }

  const ribbon = o.locked
    ? `<g clip-path="url(#${id}k)"><g transform="translate(${W - 46} 46) rotate(45)">` +
      `<rect x="-80" y="-11" width="160" height="22" fill="${TIER_COLORS.legendary.main}"/>` +
      `<rect x="-80" y="-11" width="160" height="1" fill="#fff" opacity=".35"/>` +
      LOCK(-41, -6, 0.95, '#2A1C05') +
      `<text x="6" y="4" font-size="10" font-weight="800" letter-spacing="1.6" fill="#2A1C05" text-anchor="middle">PREVIEW</text></g></g>`
    : ''

  const css =
    xpb.css +
    `@keyframes k-sp{0%,100%{opacity:.8}50%{opacity:1}}` +
    `.k-spot{animation:k-sp 5s ease-in-out infinite}`

  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    style(css, true) +
    '<defs>' +
    `<linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16203A"/><stop offset=".72" stop-color="#0D1426"/><stop offset="1" stop-color="#090E1B"/></linearGradient>` +
    `<radialGradient id="${id}vg" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>` +
    `<linearGradient id="${id}cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E6F4FF" stop-opacity=".26"/><stop offset="1" stop-color="${accentText}" stop-opacity=".04"/></linearGradient>` +
    `<radialGradient id="${id}src" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="${id}floor"><stop offset="0" stop-color="${accent}" stop-opacity=".42"/><stop offset=".6" stop-color="${accent}" stop-opacity=".1"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>` +
    `<linearGradient id="${id}top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E3B5C"/><stop offset="1" stop-color="#1A2440"/></linearGradient>` +
    `<linearGradient id="${id}side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141C31"/><stop offset="1" stop-color="#0A0F1D"/></linearGradient>` +
    (scene ? `<filter id="${id}env" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation="14"/></filter>` : '') +
    `<linearGradient id="${id}hz" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".09"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<filter id="${id}blur" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="7"/></filter>` +
    `<clipPath id="${id}k"><rect width="${W}" height="${H}" rx="16"/></clipPath>` +
    b.defs +
    xpb.defs +
    '</defs>' +
    // Stage
    `<rect width="${W}" height="${H}" rx="16" fill="url(#${id}bg)"/>` +
    `<g clip-path="url(#${id}k)">` +
    sceneSvg +
    `<ellipse cx="${n(cx)}" cy="${n(fy + 6)}" rx="${n(Math.min(W * 0.42, 230))}" ry="34" fill="url(#${id}floor)"/>` +
    `<rect x="0" y="${fy + 6}" width="${W}" height="1" fill="url(#${id}hz)"/>` +
    `<polygon class="k-spot" points="${n(cx - 26)},0 ${n(cx + 26)},0 ${n(cx + pr + 22)},${fy} ${n(cx - pr - 22)},${fy}" fill="url(#${id}cone)" filter="url(#${id}blur)"/>` +
    `<ellipse cx="${n(cx)}" cy="0" rx="54" ry="10" fill="url(#${id}src)"/>` +
    `<rect width="${W}" height="${H}" fill="url(#${id}vg)"/>` +
    '</g>' +
    // Pedestal
    `<ellipse cx="${n(cx)}" cy="${fy + 9}" rx="${n(pr)}" ry="13" fill="url(#${id}side)"/>` +
    `<rect x="${n(cx - pr)}" y="${fy}" width="${n(pr * 2)}" height="9" fill="url(#${id}side)"/>` +
    `<ellipse cx="${n(cx)}" cy="${fy}" rx="${n(pr)}" ry="13" fill="url(#${id}top)"/>` +
    `<ellipse cx="${n(cx)}" cy="${fy}" rx="${n(pr - 0.5)}" ry="12.5" fill="none" stroke="${accentText}" stroke-opacity=".7" stroke-width="1.2"/>` +
    `<ellipse cx="${n(cx)}" cy="${fy + 9}" rx="${n(pr)}" ry="13" fill="none" stroke="${accent}" stroke-opacity=".25"/>` +
    `<ellipse cx="${n(cx)}" cy="${fy + 1}" rx="${n(cw * 0.26)}" ry="5" fill="#000" opacity=".45"/>` +
    // Character
    nest(figure, cx - cw / 2, cy0, cw, ch) +
    // Left column
    b.body +
    `<text x="78" y="41" font-size="9.5" font-weight="700" letter-spacing="1.6" fill="${THEME.textDim}">LEVEL ${lv}</text>` +
    `<text x="78" y="60" font-size="${rankFs}" font-weight="700" fill="${THEME.text}">${escapeXml(rankTitle)}</text>` +
    `<rect x="24" y="${n(124 - nameFs * 0.78)}" width="3" height="${n(nameFs * 0.78 + 24)}" rx="1.5" fill="${accent}"/>` +
    `<text x="36" y="124" font-size="${nameFs}" font-weight="800" fill="#fff">${escapeXml(name)}</text>` +
    `<text x="36" y="143" font-size="10.5" font-weight="700" letter-spacing="1.4" fill="${accentText}">${escapeXml(role)}</text>` +
    streakSvg +
    // XP
    `<text x="24" y="185" font-size="9.5" font-weight="700" letter-spacing="1.6" fill="${THEME.textDim}">EXPERIENCE</text>` +
    `<text x="${W - 24}" y="185" font-size="11" font-weight="700" fill="${THEME.text}" text-anchor="end">${escapeXml(fit(o.xpText, W / 2 - 40, 11, { bold: true }))}</text>` +
    xpb.body +
    ribbon +
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="15.5" fill="none" stroke="${THEME.line}"/>` +
    `<rect x="16" y="1" width="${W - 32}" height="1" fill="#fff" opacity=".07"/>` +
    '</svg>'
  )
}

// ---------------------------------------------------------------- tile

/** The cells a lookSvg/itemSvg document paints: [x0, y0, x1, y1] (exclusive ends); the whole canvas if none. */
function pixelBox(svg: string): [number, number, number, number] {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const m of svg.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
    const x = Number(m[1])
    const y = Number(m[2])
    x0 = Math.min(x0, x)
    y0 = Math.min(y0, y)
    x1 = Math.max(x1, x + Number(m[3]))
    y1 = Math.max(y1, y + 1)
  }
  return x0 < x1 ? [x0, y0, x1, y1] : [0, 0, 26, 20]
}

export type TileState = 'available' | 'worn' | 'locked' | 'new'

/** A framed item tile (default 88 px square): tier frame, thumbnail, state badge, selection ring. */
export function tileSvg(o: { itemThumb: string; tier: Tier; state: TileState; selected?: boolean; width?: number }): string {
  const S = okWidth(o.width, 88, 16)
  const tier = TIER_COLORS[o.tier] ? o.tier : 'common'
  const t = TIER_COLORS[tier]
  const id = nextId('t')
  const hi = tier !== 'common'
  const worn = o.state === 'worn'
  const frame = worn ? t.glow : t.main
  let out =
    `<svg ${NS} viewBox="0 0 88 88" width="${S}" height="${S}">` +
    style('', false) +
    '<defs>' +
    `<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1A2338"/><stop offset="1" stop-color="#111829"/></linearGradient>` +
    `<radialGradient id="${id}r" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="${t.main}" stop-opacity="${hi ? '.38' : '.14'}"/><stop offset="1" stop-color="${t.main}" stop-opacity="0"/></radialGradient>` +
    (hi ? `<filter id="${id}g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>` : '') +
    `<clipPath id="${id}c"><rect x="5" y="5" width="78" height="78" rx="9"/></clipPath>` +
    '</defs>'
  if (o.selected) {
    out +=
      `<rect x="1" y="1" width="86" height="86" rx="13" fill="none" stroke="${THEME.accent}" stroke-opacity=".35" stroke-width="2"/>` +
      `<rect x="2.5" y="2.5" width="83" height="83" rx="11.5" fill="none" stroke="${THEME.glow}" stroke-width="1.5"/>`
  }
  out +=
    `<rect x="5" y="5" width="78" height="78" rx="9" fill="url(#${id}f)"/>` +
    `<rect x="5" y="5" width="78" height="78" rx="9" fill="url(#${id}r)"/>`
  // Thumbnail, cropped to its drawn pixels and scaled up; dimmed a little when locked.
  const [x0, y0, x1, y1] = pixelBox(o.itemThumb)
  const bw = x1 - x0 + 2
  const bh = y1 - y0 + 2
  const k = Math.min(5, Math.floor(Math.min(64 / bw, 56 / bh) * 2) / 2)
  const tx = Math.round(44 - (bw * k) / 2)
  const ty = Math.round(42 - (bh * k) / 2)
  out += nest(o.itemThumb, tx, ty, bw * k, bh * k, o.state === 'locked' ? ' opacity=".72"' : '', `${x0 - 1} ${y0 - 1} ${bw} ${bh}`)
  // Rarity strip along the bottom edge.
  out += `<g clip-path="url(#${id}c)"><rect x="5" y="79" width="78" height="4" fill="${t.main}"/><rect x="5" y="78" width="78" height="1" fill="${t.glow}" opacity=".5"/></g>`
  // Frame: hairline for common, glowing for higher tiers, bright when worn.
  if (hi) out += `<rect x="5.5" y="5.5" width="77" height="77" rx="8.5" fill="none" stroke="${t.main}" stroke-width="2" opacity=".7" filter="url(#${id}g)"/>`
  out += `<rect x="5.5" y="5.5" width="77" height="77" rx="8.5" fill="none" stroke="${frame}" stroke-width="${worn ? 2 : hi ? 1.4 : 1}" stroke-opacity="${worn || hi ? 1 : 0.7}"/>`
  out += `<rect x="12" y="6.5" width="64" height="1" rx=".5" fill="#fff" opacity=".1"/>`
  // State badge.
  if (worn) {
    out += `<circle cx="72" cy="16" r="8" fill="#22B35E" stroke="#0B1020" stroke-width="2"/>` + CHECK(66, 10, 1, '#fff')
  } else if (o.state === 'locked') {
    out += `<circle cx="72" cy="16" r="8" fill="#0B1020" stroke="${t.main}" stroke-width="1.2"/>` + LOCK(66.6, 10.2, 0.9, t.glow)
  } else if (o.state === 'new') {
    out +=
      `<rect x="9" y="9" width="28" height="14" rx="4" fill="#FF4F6E"/>` +
      `<text x="23" y="19.4" font-size="8.5" font-weight="800" letter-spacing=".6" fill="#fff" text-anchor="middle">NEW</text>`
  }
  return out + '</svg>'
}

// ---------------------------------------------------------------- detail strip

/** How tall detailStripSvg draws, in px, at any width. */
export const DETAIL_HEIGHT = 64

/** The strip under the hero for the selected item: gem, name, tier and slot, status, how to unlock. */
export function detailStripSvg(o: {
  name: string
  tier: Tier
  slotLabel: string
  /** 'Equipped' | 'Available' | 'Locked' */
  status: string
  requirement?: string
  /** 0-1 toward the requirement. */
  progress?: number
  width?: number
}): string {
  const W = okWidth(o.width, 560, 280)
  const H = DETAIL_HEIGHT
  const tier = TIER_COLORS[o.tier] ? o.tier : 'common'
  const t = TIER_COLORS[tier]
  const id = nextId('d')
  const status = String(o.status)
  const key = status.toLowerCase()
  const pill =
    key === 'equipped'
      ? { fill: '#123323', stroke: '#2FBF6E', text: '#8EF0B6' }
      : key === 'locked'
        ? { fill: '#2A2110', stroke: TIER_COLORS.legendary.main, text: TIER_COLORS.legendary.glow }
        : { fill: '#0F2638', stroke: THEME.accent, text: THEME.glow }

  const hasReq = !!o.requirement || typeof o.progress === 'number'
  // The requirement gets the right ~55%: it is the line a player reads to plan an unlock.
  const xR = Math.max(W * 0.44, 230)
  const pillLabel = status.toUpperCase()
  const glyph = key === 'locked' || key === 'equipped'
  const pw = textWidth(pillLabel, 9.5, { caps: true, spacing: 1.2 }) + (glyph ? 34 : 22)
  const px = W - 16 - pw
  const py = hasReq ? 12 : (H - 22) / 2

  const leftW = (hasReq ? xR : px) - 58 - 12
  const [name, nameFs] = fitSize(o.name, leftW, 16, 12)
  const tierLabel = t.label.toUpperCase()
  const tierW = textWidth(tierLabel, 9.5, { caps: true, spacing: 1.3 })
  const slot = fit(` · ${o.slotLabel.toUpperCase()}`, Math.max(0, leftW - tierW), 9.5, { caps: true, spacing: 1.3 })

  // Gem: a faceted diamond in the tier color.
  const gx = 32
  const gy = 32
  const gem =
    `<circle cx="${gx}" cy="${gy}" r="17" fill="${t.main}" opacity=".12"/>` +
    `<polygon points="${gx},${gy - 12} ${gx + 10},${gy} ${gx},${gy + 12} ${gx - 10},${gy}" fill="${t.main}"/>` +
    `<polygon points="${gx},${gy - 12} ${gx + 10},${gy} ${gx},${gy}" fill="${t.glow}"/>` +
    `<polygon points="${gx},${gy} ${gx - 10},${gy} ${gx},${gy + 12}" fill="${mix(t.main, '#000000', 0.3)}"/>` +
    `<polygon points="${gx},${gy - 12} ${gx + 10},${gy} ${gx},${gy + 12} ${gx - 10},${gy}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".8"/>`

  let pillSvg =
    `<rect x="${n(px)}" y="${n(py)}" width="${n(pw)}" height="22" rx="11" fill="${pill.fill}" stroke="${pill.stroke}" stroke-opacity=".8"/>`
  if (key === 'locked') pillSvg += LOCK(px + 9, py + 5, 1, pill.text)
  else if (key === 'equipped') pillSvg += CHECK(px + 8, py + 5, 1, pill.text)
  pillSvg += `<text x="${n(px + (glyph ? 25 : 11))}" y="${n(py + 14.8)}" font-size="9.5" font-weight="800" letter-spacing="1.2" fill="${pill.text}">${escapeXml(pillLabel)}</text>`

  let req = ''
  let reqDefs = ''
  let css = ''
  if (hasReq) {
    const [reqText, reqFs] = fitSize(o.requirement ?? '', px - xR - 12, 12, 10)
    req += `<text x="${n(xR)}" y="27.5" font-size="${reqFs}" font-weight="600" fill="${THEME.text}">${escapeXml(reqText)}</text>`
    if (typeof o.progress === 'number') {
      const b = bar({ x: xR, y: 41, w: W - 16 - 40 - xR, h: 6, progress: o.progress, color: t.main, animated: false, id: id + 'p' })
      reqDefs = b.defs
      css = b.css
      req +=
        b.body +
        `<text x="${W - 16}" y="47.5" font-size="11" font-weight="700" fill="${THEME.text}" text-anchor="end">${Math.round(clamp01(o.progress) * 100)}%</text>`
    }
  }

  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    style(css, false) +
    '<defs>' +
    `<linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${mix(THEME.panel, t.main, 0.14)}"/><stop offset=".45" stop-color="${THEME.panel}"/><stop offset="1" stop-color="${THEME.panel}"/></linearGradient>` +
    `<clipPath id="${id}c"><rect width="${W}" height="${H}" rx="12"/></clipPath>` +
    reqDefs +
    '</defs>' +
    `<rect width="${W}" height="${H}" rx="12" fill="url(#${id}bg)"/>` +
    `<g clip-path="url(#${id}c)"><rect width="3" height="${H}" fill="${t.main}"/></g>` +
    `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="11.5" fill="none" stroke="${THEME.line}"/>` +
    gem +
    `<text x="58" y="29" font-size="${nameFs}" font-weight="700" fill="${THEME.text}">${escapeXml(name)}</text>` +
    `<text x="58" y="47" font-size="9.5" font-weight="800" letter-spacing="1.3" fill="${t.glow}">${escapeXml(tierLabel)}` +
    `<tspan font-weight="700" fill="${THEME.textDim}">${escapeXml(slot)}</tspan></text>` +
    req +
    pillSvg +
    '</svg>'
  )
}

// ---------------------------------------------------------------- tab icons

export type TabId = Slot | 'role' | 'goals' | 'presets'

// 16×16 pixel icons: '#' the main color, '+' a softer second tone.
const ICONS: Record<TabId, string[]> = {
  hat: [
    '.....######.....',
    '.....######.....',
    '.....######.....',
    '.....######.....',
    '.....######.....',
    '.....++++++.....',
    '.....######.....',
    '.##############.',
    '..############..',
  ],
  outfit: [
    '....###..###....',
    '..#####++#####..',
    '.##############.',
    '.##############.',
    '.##.########.##.',
    '....########....',
    '....###++###....',
    '....########....',
    '....###++###....',
    '....########....',
    '....########....',
  ],
  back: [
    '......####......',
    '.....##..##.....',
    '...##########...',
    '..############..',
    '..############..',
    '..++++++++++++..',
    '..#####++#####..',
    '..#####++#####..',
    '..############..',
    '..##+######+##..',
    '..##++++++++##..',
    '...##########...',
  ],
  prop: [
    '.............##.',
    '............###.',
    '...........###..',
    '..........###...',
    '.........###....',
    '........###.....',
    '..+....###......',
    '..++..###.......',
    '...++###........',
    '....+##+........',
    '...##+.++.......',
    '..##.....+......',
    '.##.............',
  ],
  face: [
    '.#####....#####.',
    '#+++++#..#+++++#',
    '#+++++####+++++#',
    '#+++++#..#+++++#',
    '.#####....#####.',
  ],
  eyes: [
    '.....######.....',
    '...##......##...',
    '..#....##....#..',
    '.#....####....#.',
    '.#....####....#.',
    '..#....##....#..',
    '...##......##...',
    '.....######.....',
  ],
  mouth: [
    '...###....###...',
    '..#####..#####..',
    '.##############.',
    '#++++++++++++++#',
    '.##############.',
    '..############..',
    '....########....',
  ],
  body: [
    '.......##.......',
    '......####......',
    '.....######.....',
    '....########....',
    '...##########...',
    '...#+########...',
    '..#+##########..',
    '..#+##########..',
    '..############..',
    '...##########...',
    '....########....',
    '......####......',
  ],
  pet: [
    '....###..###....',
    '....###..###....',
    '....###..###....',
    '.###........###.',
    '.###........###.',
    '.###.######.###.',
    '....########....',
    '...##########...',
    '...##########...',
    '...##########...',
    '....###..###....',
  ],
  background: [
    '.##############.',
    '.#............#.',
    '.#.........++.#.',
    '.#....#....++.#.',
    '.#...###......#.',
    '.#..#####..#..#.',
    '.#.##########.#.',
    '.##############.',
  ],
  effect: [
    '.......#........',
    '.......#.....+..',
    '.......#........',
    '......###.......',
    '.....#####......',
    '..###########...',
    '.....#####......',
    '......###.......',
    '.......#........',
    '.......#.....#..',
    '.......#....###.',
    '.............#..',
  ],
  role: [
    '......####......',
    '.....######.....',
    '.....######.....',
    '.....######.....',
    '......####......',
    '................',
    '....########....',
    '...##########...',
    '..############..',
    '..############..',
    '..############..',
  ],
  goals: [
    '.##############.',
    '.#.#+########.#.',
    '.#.#+########.#.',
    '..#.+#######.#..',
    '....########....',
    '.....######.....',
    '......####......',
    '.......##.......',
    '.......##.......',
    '.....######.....',
    '....########....',
  ],
  presets: [
    '....########....',
    '....########....',
    '....###++###....',
    '....##++++##....',
    '....###++###....',
    '....########....',
    '....########....',
    '....########....',
    '....########....',
    '....###..###....',
    '....##....##....',
    '....#......#....',
  ],
}

/** Each icon's paths, as runs per tone; built once. */
const ICON_PATHS = new Map<string, { main: string; soft: string }>()

function iconPaths(id: string, rows: string[]): { main: string; soft: string } {
  const hit = ICON_PATHS.get(id)
  if (hit) return hit
  // Centered on the 16×16 grid, whatever rows and columns the drawing leaves blank.
  const used = rows.map((line, y) => ({ line, y, a: line.search(/[#+]/), b: Math.max(line.lastIndexOf('#'), line.lastIndexOf('+')) })).filter(r => r.a >= 0)
  const top = Math.min(...used.map(r => r.y))
  const bottom = Math.max(...used.map(r => r.y))
  const left = Math.min(...used.map(r => r.a))
  const right = Math.max(...used.map(r => r.b))
  const dy = Math.floor((16 - (bottom - top + 1)) / 2) - top
  const dx = Math.floor((16 - (right - left + 1)) / 2) - left
  const d: Record<string, string> = { '#': '', '+': '' }
  rows.forEach((line, row) => {
    const y = row + dy
    let x = 0
    while (x < line.length) {
      const ch = line[x]!
      let end = x + 1
      while (end < line.length && line[end] === ch) end += 1
      if (ch in d) d[ch] += `M${x + dx} ${y}h${end - x}v1h${x - end}z`
      x = end
    }
  })
  const built = { main: d['#']!, soft: d['+']! }
  ICON_PATHS.set(id, built)
  return built
}

/** A 16×16-grid pixel icon for a dressing-room tab (default 16 px); bright accent when active, dim otherwise. */
export function tabIconSvg(tab: TabId, active: boolean, size = 16): string {
  const S = okWidth(size, 16, 8)
  const p = iconPaths(`tab:${tab}`, ICONS[tab] ?? ICONS.hat)
  const main = active ? THEME.glow : THEME.textDim
  const soft = active ? mix(THEME.accent, THEME.bg, 0.4) : mix(THEME.textDim, THEME.bg, 0.55)
  return (
    `<svg ${NS} viewBox="0 0 16 16" width="${S}" height="${S}" shape-rendering="crispEdges">` +
    (p.main ? `<path fill="${main}" d="${p.main}"/>` : '') +
    (p.soft ? `<path fill="${soft}" d="${p.soft}"/>` : '') +
    '</svg>'
  )
}

// ---------------------------------------------------------------- save box and color swatches

export type RailIcon = 'save' | 'discard' | 'dot'

// The same 16×16 pixel grid as the tab icons.
const RAIL_ICONS: Record<RailIcon, string[]> = {
  save: [
    '.############...',
    '.##++++++++###..',
    '.##++++++++####.',
    '.##++++++++####.',
    '.##############.',
    '.##############.',
    '.###........###.',
    '.###.++++++.###.',
    '.###........###.',
    '.###.++++++.###.',
    '.###........###.',
    '.##############.',
  ],
  discard: [
    '.##........##.',
    '.###......###.',
    '..###....###..',
    '...###..###...',
    '....######....',
    '.....####.....',
    '....######....',
    '...###..###...',
    '..###....###..',
    '.###......###.',
    '.##........##.',
  ],
  dot: [
    '.....####.....',
    '...########...',
    '..####++####..',
    '..###++++###..',
    '..####++####..',
    '...########...',
    '.....####.....',
  ],
}

/** A 16×16-grid pixel icon for the save box, `main` and a softer second tone. */
export function railIconSvg(icon: RailIcon, main: string, size = 14): string {
  const S = okWidth(size, 14, 8)
  const c = color(main, THEME.textDim)
  const p = iconPaths(`rail:${icon}`, RAIL_ICONS[icon] ?? RAIL_ICONS.dot)
  return (
    `<svg ${NS} viewBox="0 0 16 16" width="${S}" height="${S}" shape-rendering="crispEdges">` +
    (p.main ? `<path fill="${c}" d="${p.main}"/>` : '') +
    (p.soft ? `<path fill="${mix(c, THEME.bg, 0.5)}" d="${p.soft}"/>` : '') +
    '</svg>'
  )
}

/**
 * A color swatch (default 22 px): a pixel tile of the color with a lit top
 * edge; selected, a bright ring and a check.
 */
export function swatchSvg(fill: string, selected = false, size = 22): string {
  const S = okWidth(size, 22, 8)
  const c = color(fill, THEME.textDim)
  return (
    `<svg ${NS} viewBox="0 0 22 22" width="${S}" height="${S}" shape-rendering="crispEdges">` +
    (selected ? `<rect x="0" y="0" width="22" height="22" fill="${THEME.glow}"/><rect x="1" y="1" width="20" height="20" fill="${THEME.bg}"/>` : '') +
    `<rect x="3" y="3" width="16" height="16" fill="${c}"/>` +
    `<rect x="3" y="3" width="16" height="2" fill="${mix(c, '#FFFFFF', 0.35)}"/>` +
    `<rect x="3" y="17" width="16" height="2" fill="${mix(c, '#000000', 0.3)}"/>` +
    (selected ? CHECK(5, 5, 1, '#FFFFFF') : '') +
    '</svg>'
  )
}
