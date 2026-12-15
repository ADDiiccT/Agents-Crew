// The History pane's art: a pixel title, KPI tiles, the activity chart, stat
// rows (models, roles, projects), the "where runs stop" panel, small pixel
// icons and the clear banner. Same dark pixel locker as ui-art.ts and
// goals-art.ts: deep navy panels, the cyan accent for finished runs, gold for
// cost, red only for runs that didn't finish.
//
// Every export is a pure, deterministic function returning one complete
// '<svg …>' document with explicit width and height (an `Art`), for an `Svg`
// element. Text is escaped; pixel pieces are drawn crisp.

import { THEME, escapeXml } from '../ui-art'
import { GOLD } from '../goals-art'

// ---------------------------------------------------------------- helpers

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const HEX = /^#(?:[0-9a-fA-F]{3}){1,2}$/

/** An Svg document and the size it draws at. */
export type Art = { source: string; width: number; height: number }

/** Finished runs. */
export const DONE = THEME.accent
/** Runs that failed. */
export const BAD = '#FF5A6E'
/** Runs that were stopped. */
export const STOPPED = '#FF9F4A'
/** Cost. */
export const COST = GOLD.main
/** The all-clear check. */
export const GOOD = '#3DDC97'

const n = (v: number): string => String(Math.round(v * 100) / 100)
const clamp01 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0)
const okWidth = (v: unknown, d: number, min = 8): number => (typeof v === 'number' && Number.isFinite(v) && v >= min ? Math.round(v) : d)
const color = (c: unknown, d: string): string => (typeof c === 'string' && HEX.test(c) ? c : d)
const style = (css = ''): string => `<style>text{font-family:${FONT}}${css}</style>`

function rgb(hex: string): [number, number, number] {
  const h = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, c => c + c) : hex

  return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
}

/** `hex` mixed toward `to` by `t` (0-1). */
export function mix(hex: string, to: string, t: number): string {
  const a = rgb(color(hex, THEME.accent))
  const b = rgb(to)

  return '#' + a.map((v, i) => Math.round(v + (b[i]! - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()
}

/** Roughly how wide `text` draws, in px (system-ui averages). */
export function textWidth(text: string, fs: number, opts: { bold?: boolean; caps?: boolean; spacing?: number } = {}): number {
  const per = opts.caps ? 0.68 : opts.bold ? 0.58 : 0.54
  const chars = Array.from(String(text))
  let w = 0
  for (const ch of chars) w += ch.charCodeAt(0) > 0x2fff ? fs : ch === ' ' ? fs * 0.3 : fs * per

  return w + (opts.spacing ?? 0) * chars.length
}

/** `text`, cut with '…' to fit `maxPx`. */
export function fitText(text: string, maxPx: number, fs: number, opts: Parameters<typeof textWidth>[2] = {}): string {
  const s = String(text)
  if (textWidth(s, fs, opts) <= maxPx) return s
  const chars = Array.from(s)
  while (chars.length > 1 && textWidth(chars.join('') + '…', fs, opts) > maxPx) chars.pop()

  return chars.join('').trimEnd() + '…'
}

/** A nested copy of another SVG document (pixel art stays crisp), placed at x/y/width/height. */
function nest(svg: string, x: number, y: number, w: number, h: number): string {
  const open = svg.indexOf('>')
  if (typeof svg !== 'string' || !svg.startsWith('<svg') || open < 0) return ''
  const head = svg.slice(0, open).replace(/\s(?:width|height|x|y)="[^"]*"/g, '') + ` x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"`

  return head + svg.slice(open)
}

/** A panel with its corners cut off: the locker's pixel frame. */
function frame(x: number, y: number, w: number, h: number, cut: number, fill: string, stroke?: string): string {
  const c = Math.min(cut, w / 2, h / 2)
  const pts = [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c],
  ]
    .map(([a, b]) => `${n(a!)},${n(b!)}`)
    .join(' ')

  return `<polygon points="${pts}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1"` : ''}/>`
}

/** Rows of '0'/'1' as one path: each row's runs merged into one rect, `p` px a pixel, top left at x/y. */
function bitsPath(rows: readonly string[], x: number, y: number, p: number): string {
  let d = ''
  rows.forEach((row, r) => {
    let c = 0
    while (c < row.length) {
      if (row[c] !== '1') {
        c += 1
        continue
      }
      let e = c
      while (e < row.length && row[e] === '1') e += 1
      d += `M${n(x + c * p)} ${n(y + r * p)}h${n((e - c) * p)}v${n(p)}h${n(-(e - c) * p)}z`
      c = e
    }
  })

  return d
}

// ---------------------------------------------------------------- icons

/** The pane's 8×8 pixel icons. */
export type IconId =
  | 'overview'
  | 'activity'
  | 'models'
  | 'roles'
  | 'projects'
  | 'runs'
  | 'export'
  | 'trash'
  | 'check'
  | 'coin'
  | 'token'
  | 'clock'
  | 'bolt'
  | 'warn'
  | 'chart'

const ICONS: Record<IconId, string> = {
  overview: '11100111 11100111 11100111 00000000 11100111 11100111 11100111 00000000',
  activity: '00000011 00000011 00011011 00011011 11011011 11011011 11011011 11111111',
  models: '00011000 00111100 01111110 11111111 11111111 01111110 00111100 00011000',
  roles: '00111100 01111110 00000000 01111110 11011011 11111111 01111110 01000010',
  projects: '11110000 11111111 10000001 10000001 10000001 10000001 11111111 00000000',
  runs: '11011111 00000000 11011111 00000000 11011111 00000000 11011111 00000000',
  export: '00011000 00011000 00011000 01111110 00111100 00011000 10000001 11111111',
  trash: '00111100 11111111 00000000 01111110 01011010 01011010 01011010 00111100',
  check: '00000000 00000001 00000011 10000110 11001100 01111000 00110000 00000000',
  coin: '00111100 01100110 11011011 11011011 11011011 11011011 01100110 00111100',
  token: '00111100 01111110 11100111 11000011 11000011 11100111 01111110 00111100',
  clock: '00111100 01000010 10010001 10010001 10011101 10000001 01000010 00111100',
  bolt: '00001100 00011000 00110000 01111110 00001100 00011000 00110000 01100000',
  warn: '00011000 00011000 00111100 00100100 01100110 01111110 11100111 11111111',
  chart: '10000000 10000110 10001110 10011110 10111110 10111110 11111111 00000000',
}

const iconPath = (id: IconId, x: number, y: number, p: number): string => bitsPath(ICONS[id].split(' '), x, y, p)

/** A pixel icon, `size` px square (a tab's or a button's). */
export function iconSvg(id: IconId, size = 14, fill: string = THEME.text): string {
  const S = okWidth(size, 14, 4)

  return `<svg ${NS} viewBox="0 0 8 8" width="${S}" height="${S}" shape-rendering="crispEdges"><path d="${iconPath(id, 0, 0, 1)}" fill="${color(fill, THEME.text)}"/></svg>`
}

/** A smooth rounded meter (the dressing room's NEXT UNLOCK bar): a dim track and a filled part. */
function meterBar(x: number, y: number, w: number, h: number, share: number, fill: string): string {
  const r = h / 2
  const fw = Math.max(0, Math.min(w, w * clamp01(share)))

  return (
    `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${h}" rx="${r}" fill="${THEME.line}" opacity=".8"/>` +
    (fw > 0 ? `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(h, fw))}" height="${h}" rx="${r}" fill="${fill}"/>` : '')
  )
}

// ---------------------------------------------------------------- the title

/** The title's height, px. */
export const TITLE_H = 22

/** The pane's title in the dressing room's type: a small chart icon, the first word in the accent. */
export function pixelTitleSvg(text: string, o: { p?: number; accent?: string } = {}): Art {
  const accent = color(o.accent, THEME.accent)
  const words = String(text).split(' ')
  const first = words[0] ?? ''
  const rest = words.slice(1).join(' ')
  const fs = 15
  const x0 = 22
  const firstW = textWidth(first, fs, { bold: true })
  const W = Math.ceil(x0 + firstW + (rest ? textWidth(' ' + rest, fs, { bold: true }) : 0) + 4)
  const H = TITLE_H

  return {
    width: W,
    height: H,
    source:
      `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      style() +
      `<path d="${iconPath('chart', 0, Math.round((H - 16) / 2), 2)}" fill="${accent}" shape-rendering="crispEdges"/>` +
      `<text x="${x0}" y="${Math.round(H / 2 + fs * 0.36)}" font-size="${fs}" font-weight="700" fill="${THEME.text}">` +
      `<tspan fill="${accent}">${escapeXml(first)}</tspan>${rest ? escapeXml(' ' + rest) : ''}</text>` +
      '</svg>',
  }
}

// ---------------------------------------------------------------- KPI tiles

/** A KPI tile's height, px (its 6 px of spacing below included), tall (a line under the number) and short. */
export const KPI_H = 74
export const KPI_SHORT_H = 56
/** A KPI tile's least width, px. */
export const KPI_MIN_W = 132

export type KpiOpts = {
  label: string
  value: string
  sub?: string
  /** A meter under the number (a rate, 0-1). */
  meter?: number
  color?: string
  icon: IconId
  width?: number
  short?: boolean
}

/** One KPI tile: a small caps label and icon, the number in the pixel font, a line under it and an optional meter. */
export function kpiTileSvg(o: KpiOpts): Art {
  const W = okWidth(o.width, 160, 64)
  const H = o.short ? KPI_SHORT_H : KPI_H
  const c = color(o.color, THEME.accent)
  const bodyH = H - 6
  const label = fitText(String(o.label).toUpperCase(), W - 30, 9, { caps: true, spacing: 0.4 })
  // The number: 3 px a pixel, 2 when it would not fit.
  const value = String(o.value)
  const vfs = textWidth(value, 21, { bold: true }) <= W - 24 ? 21 : 17
  const hasMeter = typeof o.meter === 'number'
  const meterY = o.short ? 44 : 60
  const meter = hasMeter ? meterBar(12, meterY, W - 24, 5, o.meter ?? 0, c) : ''
  const sub = !o.short && o.sub ? `<text x="12" y="${hasMeter ? 54 : 59}" font-size="10" fill="${THEME.textDim}">${escapeXml(fitText(o.sub, W - 24, 10))}</text>` : ''

  return {
    width: W,
    height: H,
    source:
      `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      style() +
      frame(0.5, 0.5, W - 1, bodyH - 1, 6, THEME.panel, THEME.line) +
      `<rect x="6" y="0.5" width="${n(Math.max(0, W - 12))}" height="2" rx="1" fill="${c}" opacity=".85"/>` +
      `<text x="12" y="17" font-size="9" font-weight="700" letter-spacing=".4" fill="${THEME.textDim}">${escapeXml(label)}</text>` +
      `<path d="${iconPath(o.icon, W - 24, 7, 1.5)}" fill="${c}" shape-rendering="crispEdges"/>` +
      `<text x="12" y="${o.short ? 39 : 40}" font-size="${vfs}" font-weight="700" fill="${THEME.text}" style="font-variant-numeric:tabular-nums">${escapeXml(value)}</text>` +
      meter +
      sub +
      '</svg>',
  }
}

// ---------------------------------------------------------------- the activity chart

export type ChartBucket = { key: string; label: string; completed: number; failed: number; costUsd: number }

/** The chart's least and most height, px. */
export const CHART_MIN_H = 100
export const CHART_MAX_H = 260
/** The least px a bar's slot takes. */
export const CHART_SLOT_MIN = 16
/** The px the chart's axes take across (left and right). */
export const CHART_AXES_W = 70

/** A short cost for an axis. */
export const shortCost = (v: number): string => (v <= 0 ? '$0' : v < 0.01 ? '<$0.01' : v < 10 ? `$${v.toFixed(2)}` : v < 1000 ? `$${v.toFixed(0)}` : `$${(v / 1000).toFixed(1)}k`)

/**
 * The activity chart: per bucket a stacked pixel bar (finished at the bottom,
 * didn't finish on top) against the runs axis on the left, and a stepped gold
 * line of the reported cost against its own axis on the right.
 */
export function activityChartSvg(o: { buckets: readonly ChartBucket[]; width?: number; height?: number; current?: string }): Art {
  const W = okWidth(o.width, 480, 160)
  const H = Math.max(CHART_MIN_H, Math.min(CHART_MAX_H, okWidth(o.height, 160, 40)))
  const list = o.buckets ?? []
  const L = 30
  const R = 40
  const T = 26
  const B = 20
  const pw = W - L - R
  const ph = H - T - B
  const bottom = T + ph
  const u = 2
  const runs = list.map(b => Math.max(0, b.completed) + Math.max(0, b.failed))
  const maxRuns = Math.max(1, ...runs)
  // A tidy top for the runs axis: two steps of 1, 2 or 5 × 10ⁿ.
  const raw = maxRuns / 2
  const mag = 10 ** Math.floor(Math.log10(Math.max(1, raw)))
  const f = raw / mag
  const step = Math.max(1, (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * mag)
  const top = step * 2
  const maxCost = Math.max(0, ...list.map(b => b.costUsd))
  const slot = list.length > 0 ? pw / list.length : pw
  const barW = Math.max(4, Math.min(28, Math.floor((slot * 0.6) / 2) * 2))
  const q = (v: number): number => Math.round(v / u) * u

  let grid = ''
  for (let i = 0; i <= 2; i += 1) {
    const y = bottom - Math.round((ph * i) / 2)
    grid += `<rect x="${L}" y="${y}" width="${pw}" height="1" fill="${i === 0 ? THEME.line : '#FFFFFF'}" opacity="${i === 0 ? 1 : 0.06}"/>`
    grid += `<text x="${L - 6}" y="${y + 3}" font-size="9" fill="${THEME.textDim}" text-anchor="end">${Math.round((top * i) / 2)}</text>`
  }
  if (maxCost > 0) grid += `<text x="${W - R + 6}" y="${T + 3}" font-size="9" font-weight="700" fill="${COST}">${escapeXml(shortCost(maxCost))}</text>`

  let bars = ''
  let labels = ''
  const points: [number, number][] = []
  // Labels: as many as fit, counted back from the latest (always shown).
  const labelW = Math.max(10, ...list.map(b => textWidth(b.label, 9))) + 6
  const every = Math.max(1, Math.ceil(labelW / Math.max(1, slot)))
  list.forEach((b, i) => {
    const cx = L + slot * i + slot / 2
    const x = Math.round(cx - barW / 2)
    const doneH = b.completed > 0 ? Math.max(u, q((b.completed / top) * ph)) : 0
    const badH = b.failed > 0 ? Math.max(u, q((b.failed / top) * ph)) : 0
    const isNow = b.key === o.current
    if (doneH > 0) {
      bars +=
        `<rect x="${x}" y="${bottom - doneH}" width="${barW}" height="${doneH}" rx="${badH > 0 ? 0 : 3}" fill="${isNow ? THEME.glow : DONE}"/>` +
        (badH > 0 ? '' : `<rect x="${x}" y="${bottom - 3}" width="${barW}" height="3" fill="${isNow ? THEME.glow : DONE}"/>`)
    }
    if (badH > 0) {
      bars +=
        `<rect x="${x}" y="${bottom - doneH - badH}" width="${barW}" height="${badH}" rx="3" fill="${BAD}"/>` +
        `<rect x="${x}" y="${bottom - doneH - Math.min(3, badH)}" width="${barW}" height="${Math.min(3, badH)}" fill="${BAD}"/>`
    }
    if (maxCost > 0) points.push([cx, bottom - Math.round((Math.max(0, b.costUsd) / maxCost) * (ph - 4))])
    if ((list.length - 1 - i) % every === 0) {
      labels += `<text x="${n(cx)}" y="${H - 6}" font-size="9" fill="${isNow ? THEME.text : THEME.textDim}"${isNow ? ' font-weight="700"' : ''} text-anchor="middle">${escapeXml(b.label)}</text>`
    }
  })

  // The cost: a stepped line with square markers.
  let line = ''
  if (points.length > 0) {
    const d = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${n(x)} ${y}`).join('')
    line = `<path d="${d}" fill="none" stroke="${COST}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`
    for (const [x, y] of points) line += `<circle cx="${n(x)}" cy="${y}" r="3" fill="${COST}" stroke="${THEME.panel}" stroke-width="1.5"/>`
  }

  const empty = runs.every(r => r === 0) ? `<text x="${n(L + pw / 2)}" y="${n(T + ph / 2)}" font-size="11" fill="${THEME.textDim}" text-anchor="middle">No runs in this window yet</text>` : ''
  // The legend.
  const key = (x: number, fill: string, text: string, isLine = false): string =>
    (isLine ? `<rect x="${x}" y="9" width="10" height="2" rx="1" fill="${fill}"/><circle cx="${x + 5}" cy="10" r="2.5" fill="${fill}"/>` : `<rect x="${x}" y="6" width="8" height="8" rx="2" fill="${fill}"/>`) +
    `<text x="${x + 13}" y="14" font-size="9.5" font-weight="600" fill="${THEME.textDim}">${escapeXml(text)}</text>`
  const k1 = 'Finished'
  const k2 = "Didn't finish"
  const k3 = 'Reported cost'
  const x2 = Math.round(L + 13 + textWidth(k1, 9.5, { bold: true }) + 14)
  const x3 = Math.round(x2 + 13 + textWidth(k2, 9.5, { bold: true }) + 14)
  const legend = key(L, DONE, k1) + key(x2, BAD, k2) + (x3 + 13 + textWidth(k3, 9.5, { bold: true }) <= W ? key(x3, COST, k3, true) : '')

  return {
    width: W,
    height: H,
    source:
      `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      style() +
      `<rect x="0" y="0" width="${W}" height="${H}" rx="6" fill="${THEME.panel}"/>` +
      `<g shape-rendering="crispEdges">${grid}</g>${bars}${line}` +
      labels +
      empty +
      legend +
      '</svg>',
  }
}

// ---------------------------------------------------------------- stat rows

/** A stat row's height, px (its 4 px of spacing below included). */
export const ROW_H = 50
/** A metric column's width, px, and the least the name column keeps. */
export const METRIC_W = 72
export const NAME_MIN_W = 120

export type RowIcon = { kind: 'icon'; icon: IconId } | { kind: 'critter'; svg: string }
export type Metric = { label: string; value: string; color?: string }

/** How many metric columns fit a row `width` px wide (at most `max`). */
export const metricsFit = (width: number, max: number): number => Math.max(0, Math.min(max, Math.floor((width - 52 - NAME_MIN_W - 10) / METRIC_W)))

/**
 * One row of a breakdown (a model, a role, a project): its icon, name and
 * line under it, a bar of its share of the cost, and as many metric columns
 * as fit on the right.
 */
export function statRowSvg(o: { name: string; sub: string; color?: string; icon: RowIcon; share: number; metrics: readonly Metric[]; width?: number }): Art {
  const W = okWidth(o.width, 480, 120)
  const H = ROW_H
  const c = color(o.color, THEME.accent)
  const bodyH = H - 4
  const cols = metricsFit(W, o.metrics.length)
  const nameW = W - 52 - cols * METRIC_W - 10
  const icon = o.icon.kind === 'critter' ? nest(o.icon.svg, 10, 7, 32, 32) : `<path d="${iconPath(o.icon.icon, 14, 11, 3)}" fill="${c}" shape-rendering="crispEdges"/>`
  const barW = Math.max(20, nameW - 4)
  const segs = Math.max(4, Math.floor(barW / 6))
  const segW = barW / segs
  const filled = Math.round(clamp01(o.share) * segs)
  let bar = ''
  bar = meterBar(52, 36, segW * segs - 1, 4, filled / segs, c)
  let metrics = ''
  o.metrics.slice(0, cols).forEach((m, i) => {
    const right = W - 10 - (cols - 1 - i) * METRIC_W
    metrics +=
      `<text x="${right}" y="21" font-size="12" font-weight="700" fill="${color(m.color, THEME.text)}" text-anchor="end">${escapeXml(fitText(m.value, METRIC_W - 8, 12, { bold: true }))}</text>` +
      `<text x="${right}" y="34" font-size="8" font-weight="700" letter-spacing=".3" fill="${THEME.textDim}" text-anchor="end">${escapeXml(fitText(m.label.toUpperCase(), METRIC_W - 6, 8, { caps: true, spacing: 0.3 }))}</text>`
  })

  return {
    width: W,
    height: H,
    source:
      `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      style() +
      frame(0.5, 0.5, W - 1, bodyH - 1, 5, THEME.panel, THEME.line) +
      `<rect x="0.5" y="6" width="3" height="${bodyH - 12}" rx="1.5" fill="${c}"/>` +
      `<rect x="10" y="7" width="32" height="32" rx="4" fill="${THEME.bg}"/>` +
      icon +
      `<text x="52" y="18" font-size="12.5" font-weight="700" fill="${mix(c, '#FFFFFF', 0.35)}">${escapeXml(fitText(o.name, nameW, 12.5, { bold: true }))}</text>` +
      `<text x="52" y="30" font-size="10" fill="${THEME.textDim}">${escapeXml(fitText(o.sub, nameW, 10))}</text>` +
      bar +
      metrics +
      '</svg>',
  }
}

// ---------------------------------------------------------------- where runs stop

export type StopLine = { name: string; failed: number; runs: number; rate: number; color?: string }

/** The "where runs stop" panel's height, px (its spacing below included), for `lines` lines a column (0: the all-clear line). */
export const failureHeight = (lines: number): number => (lines <= 0 ? 52 : 44 + lines * 16 + 4)
/** Two columns (roles, models) from this width, px; one below it. */
export const FAILURE_TWO_W = 420

/**
 * Which roles and models stop most: a title with the counts by status, then
 * a line per role and per model with a small bar of its stop rate.
 */
export function failureSvg(o: { width?: number; total: number; statusLine: string; roles: readonly StopLine[]; models: readonly StopLine[]; lines: number }): Art {
  const W = okWidth(o.width, 480, 160)
  const lines = Math.max(0, Math.floor(o.lines))
  const isClear = o.total <= 0 || lines <= 0
  const H = failureHeight(isClear ? 0 : lines)
  let body = ''
  if (isClear) {
    const text = o.total <= 0 ? 'Every run in this range finished. Clean sheet!' : o.statusLine
    body = `<path d="${iconPath('check', 12, 26, 1.5)}" fill="${o.total <= 0 ? GOOD : BAD}" shape-rendering="crispEdges"/><text x="28" y="36" font-size="11" fill="${THEME.text}">${escapeXml(fitText(text, W - 40, 11))}</text>`
  } else {
    const column = (x: number, w: number, head: string, list: readonly StopLine[], count: number): string => {
      let s = `<text x="${x}" y="38" font-size="8.5" font-weight="700" letter-spacing=".5" fill="${THEME.textDim}">${escapeXml(head)}</text>`
      list.slice(0, count).forEach((l, i) => {
        const y = 54 + i * 16
        const tail = `${l.failed} / ${l.runs}`
        const tailW = textWidth(tail, 10) + 4
        const barW = 36
        const nameW = w - tailW - barW - 10
        s +=
          `<text x="${x}" y="${y}" font-size="11" font-weight="600" fill="${color(l.color, THEME.text)}">${escapeXml(fitText(l.name, nameW, 11, { bold: true }))}</text>` +
          `<rect x="${n(x + w - tailW - barW - 4)}" y="${y - 7}" width="${barW}" height="5" fill="${THEME.line}"/>` +
          `<rect x="${n(x + w - tailW - barW - 4)}" y="${y - 7}" width="${n(Math.max(2, barW * clamp01(l.rate)))}" height="5" fill="${BAD}"/>` +
          `<text x="${n(x + w)}" y="${y}" font-size="10" fill="${THEME.textDim}" text-anchor="end">${escapeXml(tail)}</text>`
      })
      if (list.length === 0) s += `<text x="${x}" y="54" font-size="10.5" fill="${THEME.textDim}">None</text>`

      return s
    }
    if (W >= FAILURE_TWO_W) {
      const cw = (W - 36) / 2
      body = column(12, cw, 'ROLES', o.roles, lines) + column(24 + cw, cw, 'MODELS', o.models, lines)
    } else {
      // One column: the roles' lines first, the models' after (lines counts them all).
      const roleLines = Math.min(o.roles.length, Math.max(1, Math.ceil(lines / 2)))
      body = column(12, W - 24, 'ROLES · MODELS', [...o.roles.slice(0, roleLines), ...o.models.slice(0, Math.max(0, lines - roleLines))], lines)
    }
  }

  return {
    width: W,
    height: H,
    source:
      `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      style() +
      frame(0.5, 0.5, W - 1, H - 5, 6, THEME.panel, THEME.line) +
      `<path d="${iconPath('warn', 12, 8, 1.25)}" fill="${o.total > 0 ? BAD : THEME.textDim}" shape-rendering="crispEdges"/>` +
      `<text x="26" y="18" font-size="9.5" font-weight="700" letter-spacing=".6" fill="${THEME.textDim}">WHERE RUNS STOP</text>` +
      (o.total > 0 && !isClear ? `<text x="${W - 12}" y="18" font-size="10" font-weight="700" fill="${BAD}" text-anchor="end">${escapeXml(fitText(o.statusLine, W - 150, 10, { bold: true }))}</text>` : '') +
      body +
      '</svg>',
  }
}

// ---------------------------------------------------------------- the clear banner

/** The clear screen's banner height, px. */
export const BANNER_H = 48

/** A pixel trash can and "CLEAR HISTORY?" in the warning color. */
export function clearBannerSvg(title = 'Clear history?'): Art {
  const text = String(title)
  const fs = 18
  const W = Math.ceil(40 + 14 + textWidth(text, fs, { bold: true }) + 4)
  const H = BANNER_H

  return {
    width: W,
    height: H,
    source:
      `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
      style() +
      `<path d="${iconPath('trash', 0, 4, 5)}" fill="${STOPPED}" shape-rendering="crispEdges"/>` +
      `<text x="54" y="${Math.round(H / 2 + fs * 0.36)}" font-size="${fs}" font-weight="700" fill="${STOPPED}">${escapeXml(text)}</text>` +
      '</svg>',
  }
}
