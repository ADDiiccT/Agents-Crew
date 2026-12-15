// Draws the README's screen images from the mod's REAL render trees.
//
//   node --import ./docs/art/register.mjs docs/art/make-screens.mjs [--dump <file>]
//
// 1. Copies the mod to a scratch folder, adds docs/art/screens-dump.tsx there as
//    a test, and runs it with `claude plugin test`: it mounts the panes through
//    the plugin test kit (a seeded mid-game crew) and prints the render trees.
//    Nothing is written into tests/. `--dump <file>` reuses a saved output.
// 2. Turns the desktop trees into HTML (an approximation of the desktop app's
//    spacing), and lays the terminal trees out in character cells as the
//    terminal draws them (Buttons as [ label ], no Svg, emoji two cells wide).
// 3. Frames each in a window and screenshots it with headless Chrome at 2x.
//
// Writes docs/images/locker.png, goals.png, screens.png, terminal.png, packs.png.

import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const out = join(root, 'docs/images')
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const { lookSvg } = await import(join(root, 'hooks/art.ts'))
const { BASE_LOOK } = await import(join(root, 'hooks/wardrobe/legacy.ts'))
const { ALL_ITEMS, ITEM_BY_ID } = await import(join(root, 'hooks/wardrobe/index.ts'))
const { THEME_LABELS } = await import(join(root, 'hooks/looks.ts'))
const { TIER_COLORS } = await import(join(root, 'hooks/ui-art.ts'))
const { tierOf } = await import(join(root, 'hooks/xp.ts'))

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const work = mkdtempSync(join(tmpdir(), 'agent-crew-screens-'))

// ---------------------------------------------------------------- 1. the dump

function dump() {
  const at = process.argv.indexOf('--dump')
  let raw
  if (at > 0) raw = readFileSync(process.argv[at + 1], 'utf8')
  else {
    const mod = join(work, 'mod')
    for (const p of ['.claude-plugin', 'hooks', 'types', 'tsconfig.json']) cpSync(join(root, p), join(mod, p), { recursive: true })
    cpSync(join(root, 'tests/sealed.ts'), join(mod, 'tests/sealed.ts'))
    cpSync(join(root, 'docs/art/screens-dump.tsx'), join(mod, 'tests/screens.test.tsx'))
    // The test prints to stderr; keep both streams.
    const run = spawnSync('claude', ['plugin', 'test', mod], { encoding: 'utf8', maxBuffer: 64 << 20 })
    raw = `${run.stdout}\n${run.stderr}`
    if (run.status !== 0) throw new Error(`the screens test failed:\n${raw.replace(/@@DUMP@@[^]*@@END@@/, '')}`)
    writeFileSync(join(work, 'dump.out'), raw)
  }
  if (!raw.includes('@@DUMP@@')) throw new Error('no @@DUMP@@ in the test output')

  return JSON.parse(raw.split('@@DUMP@@')[1].split('@@END@@')[0])
}

// ---------------------------------------------------------------- 2a. desktop trees to HTML

const CX = 7 // px per cell across (the mod's PX_PER_COL)
const CY = 8 // px per spacing unit down (an estimate of the desktop app's scale)
const SIZE = { caption: 12, footnote: 11, body: 13, heading: 15, title: 18 }
const WEIGHT = { regular: 400, medium: 500, semibold: 600, bold: 700 }

function boxCss(p) {
  const s = ['display:flex', `flex-direction:${p.flexDirection ?? 'row'}`]
  if (p.flexWrap) s.push(`flex-wrap:${p.flexWrap}`)
  if (p.justifyContent) s.push(`justify-content:${p.justifyContent}`)
  if (p.alignItems) s.push(`align-items:${p.alignItems}`)
  const g = p.gap ?? 0
  const rg = p.rowGap ?? g
  const cg = p.columnGap ?? g
  if (rg || cg) s.push(`row-gap:${rg * CY}px`, `column-gap:${cg * CX}px`)
  const px = p.paddingX ?? p.padding ?? 0
  const py = p.paddingY ?? p.padding ?? 0
  if (px || py) s.push(`padding:${py * CY}px ${px * CX}px`)
  if (p.width !== undefined) s.push(typeof p.width === 'number' ? `width:${p.width * CX}px` : `width:${p.width}`)
  if (p.flexGrow !== undefined) s.push(`flex-grow:${p.flexGrow}`)
  if (p.flexShrink !== undefined) s.push(`flex-shrink:${p.flexShrink}`)
  if (p.backgroundColor) s.push(`background:${p.backgroundColor}`, 'border-radius:8px')
  if (p.borderStyle) s.push(`border:1px solid ${p.borderColor ?? '#2c3550'}`, 'border-radius:10px')
  s.push('min-width:0')

  return s.join(';')
}

function textCss(p) {
  const s = []
  if (p.size) s.push(`font-size:${SIZE[p.size]}px`)
  if (p.weight) s.push(`font-weight:${WEIGHT[p.weight]}`)
  else if (p.bold) s.push('font-weight:700')
  if (p.color) s.push(`color:${p.color}`)
  if (p.dimColor) s.push('opacity:.6')
  if (p.mono) s.push("font-family:'SF Mono',ui-monospace,Menlo,monospace")
  if (p.tabular) s.push('font-variant-numeric:tabular-nums')

  return s.join(';')
}

function inline(n) {
  if (typeof n === 'string' || typeof n === 'number') return esc(n)
  if (!n) return ''
  if (Array.isArray(n)) return n.map(inline).join('')
  if (n.type === 'Text') return `<span style="${textCss(n.props ?? {})}">${(n.children ?? []).map(inline).join('')}</span>`

  return html(n)
}

function html(n) {
  if (n === null || n === undefined || n === false) return ''
  if (typeof n === 'string' || typeof n === 'number') return `<span>${esc(n)}</span>`
  if (Array.isArray(n)) return n.map(html).join('')
  const p = n.props ?? {}
  const kids = (n.children ?? []).map(html).join('')
  switch (n.type) {
    case 'Box':
      return `<div style="${boxCss(p)}">${kids}</div>`
    case 'Text': {
      const clamp = p.maxLines === 1 ? ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%' : p.maxLines ? `;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:${p.maxLines};overflow:hidden` : ''
      return `<div class="t" style="${textCss(p)}${clamp}">${(n.children ?? []).map(inline).join('')}</div>`
    }
    case 'Svg':
      return `<img src="data:image/svg+xml;utf8,${encodeURIComponent(p.source)}" width="${p.width}" height="${p.height}" alt="" style="flex-shrink:0">`
    case 'Button': {
      const cls = p.variant === 'primary' ? 'btn primary' : p.plain ? 'btn plain' : 'btn'
      const body = n.children && n.children.length > 0 ? kids : `<span>${esc(p.label)}</span>`
      return `<button class="${cls}${n.children?.length ? ' custom' : ''}" style="${p.dimColor ? 'opacity:.5' : ''}">${body}</button>`
    }
    case 'Select': {
      const opt = (p.options ?? []).find(o => o.value === p.value) ?? (p.options ?? [])[0]
      return `<div class="select">${p.label ? `<span class="lab">${esc(p.label)}</span>` : ''}<span class="sel">${esc(opt?.label ?? '')} <span class="caret">▾</span></span></div>`
    }
    case 'Input':
      return `<div class="input"><span class="lab">${esc(p.label ?? '')}</span><div class="field"><span class="${p.value ? '' : 'ph'}">${esc(p.value || p.placeholder || '')}</span>${p.submitLabel ? `<span class="submit">${esc(p.submitLabel)}</span>` : ''}</div></div>`
    default:
      return `<div>${kids}</div>`
  }
}

// ---------------------------------------------------------------- 2b. terminal trees to character cells

const ACCENT = '#D97757' // the terminal's accent color (Claude orange)
const seg = new Intl.Segmenter('en', { granularity: 'grapheme' })
const graphemes = s => [...seg.segment(String(s))].map(g => g.segment)
const gw = g => (/️/.test(g) || /\p{Emoji_Presentation}/u.test(g) ? 2 : /[​-‍︎]/.test(g) && g.length === 1 ? 0 : 1)
const width = s => graphemes(s).reduce((n, g) => n + gw(g), 0)
const kidsOf = n => (n.children ?? []).filter(c => c !== null && c !== undefined && c !== false && c !== '')

/** A block of cells: rows of { g, s, w } (w 0 marks the right half of a wide glyph). */
const blank = (w, h) => Array.from({ length: h }, () => Array.from({ length: w }, () => ({ g: ' ', s: {}, w: 1 })))
function blit(dst, src, x, y) {
  src.forEach((row, j) => row.forEach((c, i) => {
    // A blank cell is see-through, so a bar's track shows around its fill.
    if (c.g === ' ' && !c.s.bg) return
    if (dst[y + j] && x + i < dst[y + j].length) dst[y + j][x + i] = c
  }))
}

/** A Text's runs: [grapheme, style] pairs, styles inherited down nested Text. */
function runs(n, style = {}) {
  if (typeof n === 'string' || typeof n === 'number') return graphemes(n).map(g => [g, style])
  if (!n || n.type !== 'Text') return []
  const p = n.props ?? {}
  const s = { ...style }
  if (p.color) s.color = p.color
  if (p.bold || p.weight === 'bold' || p.weight === 'semibold') s.bold = true
  if (p.dimColor) s.dim = true
  if (p.dimColor === false) s.dim = false

  return kidsOf(n).flatMap(c => runs(c, s))
}

/** Lays [grapheme, style] pairs into lines of at most `w` cells. */
function flow(rs, w, oneLine) {
  const lines = [[]]
  let col = 0
  const push = ([g, s]) => {
    const cw = gw(g)
    lines[lines.length - 1].push({ g, s, w: cw })
    if (cw === 2) lines[lines.length - 1].push({ g: '', s, w: 0 })
    col += cw
  }
  if (oneLine) {
    const total = rs.reduce((n, [g]) => n + gw(g), 0)
    let used = 0
    for (const r of rs) {
      if (total > w && used + gw(r[0]) > w - 1) {
        push(['…', r[1]])
        break
      }
      push(r)
      used += gw(r[0])
    }
    return lines
  }
  // Words: runs split at spaces.
  const words = []
  let cur = []
  for (const r of rs) {
    if (r[0] === '\n') { words.push(cur, 'NL'); cur = []; continue }
    cur.push(r)
    if (r[0] === ' ') { words.push(cur); cur = [] }
  }
  words.push(cur)
  for (const word of words) {
    if (word === 'NL') { lines.push([]); col = 0; continue }
    const ww = word.reduce((n, [g]) => n + gw(g), 0)
    const trimmed = word.length && word[word.length - 1][0] === ' ' ? ww - 1 : ww
    if (col > 0 && col + trimmed > w) { lines.push([]); col = 0 }
    word.forEach(push)
  }
  return lines
}

function linesBlock(lines, w) {
  const b = blank(w, lines.length)
  lines.forEach((l, j) => blit(b, [l.slice(0, w)], 0, j))
  return b
}

/** A Button or Select's one line, as runs. */
function controlRuns(n) {
  const p = n.props ?? {}
  if (n.type === 'Select') {
    const opt = (p.options ?? []).find(o => o.value === p.value) ?? (p.options ?? [])[0]
    return [...(p.label ? runs(`${p.label}: `, { dim: true }) : []), ...runs(`${opt?.label ?? ''} ▾`, { bold: true })]
  }
  const base = p.variant === 'primary' && !p.plain ? { color: ACCENT, bold: true } : {}
  if (p.dimColor) base.dim = true
  const inner = kidsOf(n).length ? kidsOf(n).flatMap(c => runs(c, base)) : runs(p.label ?? '', base)
  return p.plain ? inner : [...runs('[ ', base), ...inner, ...runs(' ]', base)]
}

/** A child's set width in cells: a number, or a percentage of `w`. */
const setW = (c, w) => {
  const v = c?.props?.width
  if (typeof v === 'number') return Math.min(w, v)
  if (typeof v === 'string' && v.endsWith('%')) return Math.round((w * parseFloat(v)) / 100)
  return undefined
}
const BG = { userMessageBackground: '#262d42' }

const isCard = n => n.type === 'Button' && kidsOf(n).some(c => c && c.type === 'Box')

/** Natural (one-line) width. */
function measure(n) {
  if (typeof n === 'string' || typeof n === 'number') return width(n)
  if (!n || n.type === 'Svg') return 0
  const p = n.props ?? {}
  if (n.type === 'Text') return runs(n).reduce((s, [g]) => s + gw(g), 0)
  if ((n.type === 'Button' && !isCard(n)) || n.type === 'Select') return controlRuns(n).reduce((s, [g]) => s + gw(g), 0)
  if (n.type === 'Input') return 30
  const kids = kidsOf(n).filter(c => c.type !== 'Svg')
  const pad = 2 * (p.paddingX ?? p.padding ?? 0) + (p.borderStyle ? 2 : 0) + (isCard(n) ? 1 : 0)
  if (n.type === 'Box' && (p.flexDirection ?? 'row') === 'row') {
    const gap = p.columnGap ?? p.gap ?? 0
    return pad + kids.reduce((s, c) => s + (typeof c.props?.width === 'number' ? c.props.width : measure(c)), 0) + gap * Math.max(0, kids.length - 1)
  }
  return pad + Math.max(0, ...kids.map(c => (typeof c.props?.width === 'number' ? c.props.width : measure(c))))
}

/** Lays a node out `w` cells wide; `h` stretches a column to that height. */
function layout(n, w, h) {
  if (typeof n === 'string' || typeof n === 'number') return linesBlock(flow(runs(String(n)), w), w)
  if (!n || n.type === 'Svg') return []
  const p = n.props ?? {}
  if (n.type === 'Text' && runs(n).length === 0) return []
  if (n.type === 'Text') return linesBlock(flow(runs(n), w, p.maxLines === 1 || p.wrap === 'truncate-end').slice(0, p.maxLines ?? Infinity), w)
  if ((n.type === 'Button' && !isCard(n)) || n.type === 'Select') return linesBlock(flow(controlRuns(n), w, true), w)
  if (n.type === 'Input') {
    const lines = []
    if (p.label) lines.push(...flow(runs(p.label, { dim: true }), w, true))
    const text = p.value || p.placeholder || ''
    lines.push(...flow([...runs('› ', { color: ACCENT }), ...runs(text, p.value ? {} : { dim: true })], w))
    return linesBlock(lines, w)
  }
  // A Box (or a card Button: one column kept at its left).
  const border = p.borderStyle ? 1 : 0
  const px = (p.paddingX ?? p.padding ?? 0) + border + (isCard(n) ? 1 : 0)
  const py = (p.paddingY ?? p.padding ?? 0) + border
  const iw = Math.max(1, w - 2 * px)
  const kids = kidsOf(n).filter(c => c.type !== 'Svg')
  const dir = n.type === 'Box' ? (p.flexDirection ?? 'row') : 'column'
  const inner = dir === 'row' ? row(kids, p, iw, h === undefined ? undefined : h - 2 * py) : column(kids, p, iw, h === undefined ? undefined : h - 2 * py)
  const fixedH = typeof p.height === 'number' ? p.height : undefined
  const b = blank(w, fixedH ?? inner.length + 2 * py)
  if (p.backgroundColor && fixedH !== undefined) {
    const s = { bg: BG[p.backgroundColor] ?? p.backgroundColor }
    for (const r of b) for (let i = 0; i < w; i += 1) r[i] = { g: ' ', s, w: 1 }
  }
  blit(b, inner.slice(0, fixedH ?? Infinity), px, py)
  if (border) {
    const s = { color: p.borderColor ?? '#5b6580' }
    const H = b.length
    for (let i = 0; i < w; i += 1) {
      b[0][i] = { g: '─', s, w: 1 }
      b[H - 1][i] = { g: '─', s, w: 1 }
    }
    for (let j = 0; j < H; j += 1) {
      b[j][0] = { g: '│', s, w: 1 }
      b[j][w - 1] = { g: '│', s, w: 1 }
    }
    b[0][0] = { g: '╭', s, w: 1 }
    b[0][w - 1] = { g: '╮', s, w: 1 }
    b[H - 1][0] = { g: '╰', s, w: 1 }
    b[H - 1][w - 1] = { g: '╯', s, w: 1 }
  }
  return b
}

function column(kids, p, w, h) {
  const gap = p.rowGap ?? p.gap ?? 0
  let blocks = kids.map(c => {
    const cw = setW(c, w) ?? (p.alignItems === 'center' || p.alignItems === 'flex-start' ? Math.min(w, measure(c)) : w)
    return { c, cw, b: layout(c, cw) }
  })
  const total = blocks.reduce((s, x) => s + x.b.length, 0) + gap * Math.max(0, blocks.length - 1)
  const growers = blocks.filter(x => x.c.props?.flexGrow)
  if (h !== undefined && h > total && growers.length) {
    const extra = h - total
    growers.forEach((x, i) => { x.b = layout(x.c, x.cw, x.b.length + Math.floor(extra / growers.length) + (i === 0 ? extra % growers.length : 0)) })
  }
  blocks = blocks.filter(x => x.b.length > 0)
  const H = Math.max(h ?? 0, blocks.reduce((s, x) => s + x.b.length, 0) + gap * Math.max(0, blocks.length - 1))
  const b = blank(w, H)
  let y = 0
  for (const x of blocks) {
    const dx = p.alignItems === 'center' ? Math.floor((w - x.cw) / 2) : p.alignItems === 'flex-end' ? w - x.cw : 0
    blit(b, x.b, dx, y)
    y += x.b.length + gap
  }
  return b
}

function row(kids, p, w, h) {
  const gap = p.columnGap ?? p.gap ?? 0
  const items = kids.map(c => {
    return { c, base: setW(c, w) ?? Math.min(w, measure(c)), grow: c.props?.flexGrow ?? 0, shrink: c.props?.flexShrink ?? 1, text: c.type === 'Text' }
  })
  // Pack into lines (one unless the row wraps).
  const lines = [[]]
  let used = 0
  for (const it of items) {
    const need = (lines[lines.length - 1].length ? gap : 0) + it.base
    if (p.flexWrap === 'wrap' && lines[lines.length - 1].length && used + need > w) {
      lines.push([])
      used = 0
    }
    used += (lines[lines.length - 1].length ? gap : 0) + it.base
    lines[lines.length - 1].push(it)
  }
  const rendered = lines.map(line => {
    const total = line.reduce((s, it) => s + it.base, 0) + gap * Math.max(0, line.length - 1)
    let extra = w - total
    const sizes = line.map(it => it.base)
    const growers = line.filter(it => it.grow)
    if (extra > 0 && growers.length) {
      const sum = growers.reduce((s, it) => s + it.grow, 0)
      let left = extra
      line.forEach((it, i) => {
        if (!it.grow) return
        const add = Math.floor((extra * it.grow) / sum)
        sizes[i] += add
        left -= add
      })
      sizes[line.indexOf(growers[0])] += left
      extra = 0
    } else if (extra < 0) {
      // Text wraps, so it gives way first; then anything else that may shrink.
      const texts = line.map((it, i) => (it.shrink && it.text ? i : -1)).filter(i => i >= 0)
      const roomInTexts = texts.reduce((s, i) => s + sizes[i] - 8, 0)
      const shrinkers = roomInTexts >= -extra ? texts : line.map((it, i) => (it.shrink ? i : -1)).filter(i => i >= 0)
      const sum = shrinkers.reduce((s, i) => s + sizes[i], 0)
      let over = -extra
      for (const i of shrinkers) {
        const cut = Math.min(sizes[i] - 1, Math.ceil((-extra * sizes[i]) / Math.max(1, sum)) + (line[i].text ? 1 : 0), over + (line[i].text ? 1 : 0))
        sizes[i] -= cut
        over -= cut
      }
      extra = 0
    }
    let blocks = line.map((it, i) => layout(it.c, sizes[i]))
    let H = Math.max(0, ...blocks.map(b => b.length))
    if (h !== undefined && lines.length === 1) H = Math.max(H, h)
    // Stretch (the default): a column child grows to the row's height, so its spacer pushes the rest down.
    if ((p.alignItems ?? 'stretch') === 'stretch') blocks = line.map((it, i) => (it.c.type === 'Box' && (it.c.props?.flexDirection ?? 'row') === 'column' ? layout(it.c, sizes[i], H) : blocks[i]))
    const b = blank(w, H)
    const between = p.justifyContent === 'space-between' && line.length > 1 ? extra / (line.length - 1) : 0
    let x = p.justifyContent === 'flex-end' ? Math.max(0, extra) : p.justifyContent === 'center' ? Math.max(0, Math.floor(extra / 2)) : 0
    line.forEach((it, i) => {
      const dy = p.alignItems === 'center' ? Math.floor((H - blocks[i].length) / 2) : p.alignItems === 'flex-end' ? H - blocks[i].length : 0
      blit(b, blocks[i], Math.round(x), dy)
      x += sizes[i] + gap + between
    })
    return b
  })
  const rg = p.rowGap ?? p.gap ?? 0
  const outB = []
  rendered.forEach((b, i) => {
    if (i) for (let k = 0; k < rg; k += 1) outB.push(blank(w, 1)[0])
    outB.push(...b)
  })
  return outB
}

const FG = '#D6DCE8'
const DIM = '#7A849C'
function cellsHtml(b) {
  return b
    .map(rowCells => {
      let spans = ''
      let i = 0
      while (i < rowCells.length) {
        const c = rowCells[i]
        if (c.w === 0) { i += 1; continue }
        const st = c.s
        const css = `color:${st.color ?? (st.dim ? DIM : FG)}${st.bold ? ';font-weight:700' : ''}${st.dim && st.color ? ';opacity:.6' : ''}${st.bg ? `;background:${st.bg};height:19px` : ''}`
        if (c.w === 2) {
          spans += `<span class="e" style="left:${i}ch">${esc(c.g)}</span>`
          i += 2
          continue
        }
        let text = ''
        const start = i
        while (i < rowCells.length && rowCells[i].w === 1 && JSON.stringify(rowCells[i].s) === JSON.stringify(st)) {
          text += rowCells[i].g
          i += 1
        }
        if (text.trim() || st.bg) spans += `<span style="left:${start}ch;${css}">${esc(text)}</span>`
      }
      return `<div class="ln">${spans}</div>`
    })
    .join('')
}

// ---------------------------------------------------------------- 3. pages and screenshots

const PAGE_CSS = `
:root{color-scheme:dark}
*{box-sizing:border-box}
html,body{margin:0;background:#0B1020}
body{font:13px/1.35 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;color:#E6EAF2;display:inline-block}
.stage{position:relative;padding:44px 52px 52px;background:#0B1020}
.row{display:flex;gap:36px;align-items:flex-start}
.win{border-radius:14px;overflow:hidden;background:#0B1020;border:1px solid #263050;box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.03) inset}
.bar{height:38px;display:flex;align-items:center;gap:8px;padding:0 14px;background:linear-gradient(#171e36,#121830);border-bottom:1px solid #222b45;position:relative}
.dot{width:12px;height:12px;border-radius:50%}
.bar .title{position:absolute;left:0;right:0;text-align:center;font-size:12.5px;color:#8792AB;font-weight:600;pointer-events:none}
.cap{margin:14px 4px 0;color:#8792AB;font-size:13px;text-align:center}
.cap b{color:#E6EAF2}
.t{white-space:pre-wrap;overflow-wrap:anywhere;line-height:18px}
.btn{flex-shrink:0;white-space:nowrap;font:inherit;font-size:12px;color:#E6EAF2;background:#1a2136;border:1px solid #2c3550;border-radius:7px;padding:4px 10px;display:inline-flex;align-items:center}
.btn.plain{background:none;border-color:transparent;padding:0}
.btn.plain:not(.custom){padding:4px 6px;color:#A9B2C7}
.btn.custom>div{border-radius:8px}
.btn.primary{background:#4CC9FF;color:#04121c;border:none;font-weight:700}
.select .sel{display:inline-block;background:#151b2e;border:1px solid #2c3550;border-radius:8px;padding:6px 10px;font-weight:600}
.select .caret{color:#8792AB}.lab{display:block;font-size:11px;color:#8792AB;margin-bottom:3px}
.select{display:flex;flex-direction:column}
.input{display:flex;flex-direction:column}.field{display:flex;gap:8px;align-items:center;background:#151b2e;border:1px solid #2c3550;border-radius:8px;padding:5px 8px}
.field .ph{color:#5b6580}.field>span:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.submit{font-size:11px;background:#1f2740;border-radius:5px;padding:2px 8px;color:#C9D1E3;white-space:nowrap}
.term{font:13px/19px "SF Mono",Menlo,ui-monospace,monospace;background:#0d111c;padding:14px 16px 16px}
.ln{position:relative;height:19px;white-space:pre}
.ln span{position:absolute;top:0}
.ln .e{width:2ch;text-align:center}
.tbar{background:#1b1f2b;border-bottom-color:#262b3a}
`
const dots = `<span class="dot" style="background:#FF5F57"></span><span class="dot" style="background:#FEBC2E"></span><span class="dot" style="background:#28C840"></span>`

/** A desktop pane in an app window. */
const appWindow = (tree, cols, title) =>
  `<div class="win" style="width:${cols * CX + 2}px"><div class="bar">${dots}<div class="title">${esc(title)}</div></div><div>${html(tree)}</div></div>`

/** A terminal window around cells laid out from a terminal tree. */
function termWindow(tree, cols, title, head = '') {
  const b = layout(tree, cols)
  while (b.length && b[b.length - 1].every(c => c.g === ' ')) b.pop()
  return `<div class="win"><div class="bar tbar">${dots}<div class="title">${esc(title)}</div></div><div class="term" style="width:calc(${cols}ch + 32px)">${head}${cellsHtml(b)}</div></div>`
}

const page = body => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${PAGE_CSS}</style></head><body><div class="stage">${body}</div>
<script>document.title = Math.ceil(document.querySelector('.stage').getBoundingClientRect().width) + 'x' + Math.ceil(document.querySelector('.stage').getBoundingClientRect().height)</script></body></html>`

/** Screenshots the page at its own size, 2x. */
function shoot(name, body) {
  const file = join(work, `${name}.html`)
  writeFileSync(file, page(body))
  const chrome = (...args) => execFileSync(CHROME, ['--headless=new', '--hide-scrollbars', '--disable-gpu', ...args, `file://${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  const dom = chrome('--window-size=3000,3000', '--dump-dom')
  const [w, h] = dom.match(/<title>(\d+)x(\d+)<\/title>/).slice(1).map(Number)
  const png = join(out, `${name}.png`)
  chrome('--force-device-scale-factor=2', `--window-size=${w},${h}`, `--screenshot=${png}`)
  console.log(`${name}.png  ${w * 2}×${h * 2}  ${(readFileSync(png).length / 1024).toFixed(0)} KB`)
}

// ---------------------------------------------------------------- the theme packs

const PACKS = [
  ['corporate', [
    { name: 'The Chairman', look: { hat: 'corporate-top-hat', face: 'corporate-monocle', outfit: 'corporate-power-suit', prop: 'corporate-golden-briefcase', pet: 'corporate-golden-bull', background: 'corporate-skyline', effect: 'corporate-money-rain' } },
    { name: 'Help desk', look: { hat: 'corporate-headset', face: 'corporate-browline-glasses', outfit: 'corporate-shirt-tie', back: 'corporate-exec-chair', prop: 'corporate-coffee', pet: 'corporate-office-dog', background: 'corporate-office' } },
  ]],
  ['cyberpunk', [
    { name: 'Netrunner', look: { body: 'cyberpunk-chrome', hat: 'cyberpunk-mohawk', face: 'cyberpunk-neon-visor', outfit: 'cyberpunk-techwear', back: 'cyberpunk-coolant-pack', prop: 'cyberpunk-neon-katana', pet: 'cyberpunk-cyber-cat', background: 'cyberpunk-neon-skyline', } },
    { name: 'Synth kid', look: { hat: 'cyberpunk-led-hood', face: 'cyberpunk-mirror-shades', outfit: 'cyberpunk-cyber-arms', prop: 'cyberpunk-keytar', pet: 'cyberpunk-neon-owl', background: 'cyberpunk-rainy-alley' } },
  ]],
  ['medieval', [
    { name: 'The King', look: { hat: 'medieval-imperial-crown', face: 'medieval-royal-beard', outfit: 'medieval-ermine-robe', back: 'medieval-royal-cape', prop: 'medieval-scepter', pet: 'medieval-falcon', background: 'medieval-throne-room', effect: 'medieval-torchlight' } },
    { name: 'Sir Bramble', look: { hat: 'medieval-great-helm', outfit: 'medieval-plate-armor', back: 'medieval-banner', prop: 'medieval-heater-shield', effect: 'medieval-rose-petals' } },
  ]],
  ['military', [
    { name: 'The Marshal', look: { hat: 'military-marshal-cap', face: 'military-aviators', outfit: 'military-dress-uniform', prop: 'military-squad-standard', pet: 'military-guard-dog', background: 'military-hangar', effect: 'military-medal-shine' } },
    { name: 'Radio op', look: { body: 'military-olive-drab', hat: 'military-combat-helmet', face: 'military-camo-paint', outfit: 'military-flak-vest', back: 'military-radio-pack', prop: 'military-walkie-talkie', pet: 'military-carrier-pigeon', background: 'military-base-camp' } },
  ]],
  ['japanese', [
    { name: 'The Shogun', look: { hat: 'japanese-dawn-kabuto', face: 'japanese-menpo', outfit: 'japanese-samurai-armor', prop: 'japanese-golden-katana', pet: 'japanese-shiba', background: 'japanese-torii-shrine', effect: 'japanese-sakura-petals' } },
    { name: 'Kitsune', look: { hat: 'japanese-topknot', face: 'japanese-kitsune-mask', outfit: 'japanese-kimono', prop: 'japanese-wagasa', pet: 'japanese-maneki-neko', background: 'japanese-bamboo-grove' } },
  ]],
  ['space', [
    { name: 'Moonwalker', look: { hat: 'space-eva-helmet', outfit: 'space-eva-suit', back: 'space-life-support', prop: 'space-flag', pet: 'space-rover', background: 'space-earthrise', effect: 'space-zero-g' } },
    { name: 'Flight lead', look: { hat: 'space-comms-cap', face: 'space-aviators', outfit: 'space-flight-jacket', prop: 'space-model-rocket', pet: 'space-satellite', background: 'space-launch-pad' } },
  ]],
]
const PACK_COLORS = { corporate: '#7FB2FF', cyberpunk: '#FF4FD8', medieval: '#E8B04B', military: '#9DBB6A', japanese: '#FF6B7A', space: '#6FD3FF' }

function packsBody() {
  for (const [, crew] of PACKS) for (const c of crew) for (const id of Object.values(c.look)) if (!ITEM_BY_ID.has(id)) throw new Error(`no item ${id}`)
  const total = PACKS.reduce((s, [t]) => s + ALL_ITEMS.filter(i => i.theme === t).length, 0)
  const cards = PACKS.map(([theme, crew]) => {
    const items = ALL_ITEMS.filter(i => i.theme === theme)
    const count = tier => items.filter(i => tierOf(i.id) === tier).length
    const legends = items.filter(i => tierOf(i.id) === 'legendary').map(i => `${i.emoji} ${i.label}`)
    const color = PACK_COLORS[theme]
    const figs = crew
      .map(c => {
        const svg = lookSvg({ ...BASE_LOOK, ...c.look }, 'working', 8, { accent: color, still: true })
        return `<figure><img src="data:image/svg+xml;utf8,${encodeURIComponent(svg)}" alt=""><figcaption>${esc(c.name)}</figcaption></figure>`
      })
      .join('')
    const pills = ['common', 'rare', 'epic', 'legendary'].map(t => `<span class="pill" style="color:${TIER_COLORS[t].glow};border-color:${TIER_COLORS[t].main}55">${count(t)} ${t}</span>`).join('')
    return `<div class="pack" style="--c:${color}"><div class="ph"><span class="pn">${esc(THEME_LABELS[theme])}</span><span class="pc">${items.length} items</span></div><div class="figs">${figs}</div><div class="pills">${pills}</div><div class="leg">★ ${legends.map(esc).join(' · ')}</div></div>`
  }).join('')
  return `<style>
.ptitle{display:flex;align-items:flex-end;justify-content:space-between;margin:0 4px 22px}
.ptitle h1{margin:0;font-size:30px;font-weight:800;letter-spacing:3px}
.ptitle h1 span{color:#4CC9FF}
.ptitle p{margin:6px 0 0;color:#8792AB;font-size:14.5px}
.ptitle .tag{font-size:12px;font-weight:800;letter-spacing:2px;color:#0B1020;background:#4CC9FF;border-radius:999px;padding:5px 12px}
.grid{display:grid;grid-template-columns:repeat(3,400px);gap:22px}
.pack{background:#121831;border:1px solid #263050;border-radius:16px;padding:16px 16px 14px;position:relative;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.45)}
.pack:before{content:"";position:absolute;inset:0 0 auto 0;height:3px;background:var(--c)}
.ph{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:12px}
.pn{font-size:19px;font-weight:800;letter-spacing:.5px;color:#fff}
.pc{font-size:12px;font-weight:700;color:var(--c);letter-spacing:1px;text-transform:uppercase}
.figs{display:flex;gap:12px}
figure{margin:0;flex:1;background:#0B1020;border:1px solid #232c48;border-radius:12px;overflow:hidden}
figure img{display:block;width:100%;height:auto;image-rendering:pixelated;shape-rendering:crispEdges}
figcaption{font-size:12.5px;font-weight:700;text-align:center;padding:7px 0 8px;color:#E6EAF2}
.pills{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}
.pill{font-size:10.5px;font-weight:800;letter-spacing:.8px;text-transform:uppercase;border:1px solid;border-radius:999px;padding:2px 8px}
.leg{margin-top:9px;font-size:12px;color:#FFDB8F;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style>
<div class="ptitle"><div><h1>SIX NEW <span>THEME PACKS</span></h1><p>${total} new items, dressed head to toe. Every pack runs Common → Legendary, with its own scenes, pets and effects.</p></div><span class="tag">NEW IN 0.5.2</span></div>
<div class="grid">${cards}</div>`
}

// ---------------------------------------------------------------- go

const trees = dump()
try {
  shoot('locker', appWindow(trees.dirty, 108, 'Agent Crew · Dressing room'))
  shoot('goals', appWindow(trees.goals, 108, 'Agent Crew · Dressing room · Goals'))
  shoot('screens', `<div class="row">${appWindow(trees.presets, 84, 'Presets & share codes')}${appWindow(trees.role, 84, 'Role')}</div>`)
  const prompt = cmd => `<div class="ln"><span style="left:0;color:${ACCENT}">❯</span><span style="left:2ch;color:${FG}">${esc(cmd)}</span></div><div class="ln"></div>`
  shoot('terminal', `<div class="row">${termWindow(trees.crewTerm, 60, 'claude — Agent Crew', prompt('/crew'))}${termWindow(trees.roomTerm, 96, 'claude — Dressing room', prompt('/crew-style'))}</div>`)
  shoot('packs', packsBody())
} finally {
  if (!process.argv.includes('--keep')) rmSync(work, { recursive: true, force: true })
  else console.log(`kept ${work}`)
}
