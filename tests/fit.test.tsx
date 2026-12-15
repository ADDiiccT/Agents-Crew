// The dressing room never scrolls: at every pane size it either fits what it
// draws into the rows the pane gives (pages and separate screens hold the
// rest) or says the pane is too small. These tests walk the drawn tree with an
// estimator of their own (the terminal's rows; the desktop's pixels at 16 a
// row plus cells of spacing) and check it against the rows given, on the
// locker and on every screen. Also: no overflowY anywhere, the tier order with
// locked items mixed in, paging, the screens and Back, the small-pane hint, the
// widget glance and the terminal's text drawing.
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'

import { SLOT_TABS, sortedItems, PX_PER_ROW, TILE_COLS, minColumns } from '../hooks/dressing-room'
import { DEFAULT_STYLES } from '../hooks/roles'
import { itemsFor } from '../hooks/wardrobe/index'
import { tierOf, xpForLevel } from '../hooks/xp'
import { held, put, putAsMod } from './sealed'

type Surface = 'terminal' | 'desktop' | 'vscode' | 'mobile'
type Node = { type: string; props: Record<string, unknown>; children?: unknown[] }
type Found = { type: string; key: string | undefined; props: Record<string, unknown>; text: string }
type Query = { type?: string; key?: string; text?: string | RegExp }
type UI = {
  find: (q: Query) => Promise<Found | undefined>
  findAll: (q: Query) => Promise<Found[]>
  press: (t: { key: string }) => Promise<unknown>
  select: (t: { key: string; value: string }) => Promise<unknown>
  input: (t: { key: string; text: string }) => Promise<unknown>
  drawn: () => Promise<unknown>
  unmount: () => Promise<void>
}

const ROOM = 'agent-crew-style'
const props = (columns: number, rows: number, placement = 'dock') =>
  ({ title: 'Agent Crew · Dressing room', isFocused: false, bodyColumns: columns, placement, scroll: { offset: 0, bodyRows: rows }, view: {} }) as const
const pane = (surface: Surface, columns: number, rows: number, placement = 'dock') =>
  ({ plugin: 'agent-crew', component: 'Pane', requestId: ROOM, surface, props: props(columns, rows, placement) }) as never

function engine(on: On, entries: Record<string, unknown> = {}): { stored: Record<string, unknown> } {
  const world = { stored: { ...entries } }
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) => (e.isVersioned ? ({ value: held(world.stored, e.key), version: 1 }) as never : { value: held(world.stored, e.key) }))
  on('store.set', (_, e) => {
    put(world.stored, e.key, e.value)

    return { value: { isSet: true, version: 2 } }
  })
  on('store.keys', () => ({ value: Object.keys(world.stored) }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('ui.copy', () => ({ value: { isCopied: true } }) as never)
  on('ui.close', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] }))

  return world
}
const start = (surface: Surface) => ({ cwd: '/', surface, isInteractive: true }) as const

// ---------------------------------------------------------------- the estimator

/** A cell's width: emoji and other wide characters take two. */
function cells(text: string): number {
  let n = 0
  for (const ch of text) n += /\p{Extended_Pictographic}|[ᄀ-ᅟ⺀-꓏가-힣豈-﫿＀-｠]/u.test(ch) ? 2 : ch === '️' || ch === '‍' ? 0 : 1
  return n
}
const textOf = (node: unknown): string =>
  typeof node === 'string' || typeof node === 'number' ? String(node) : node && typeof node === 'object' ? ((node as Node).children ?? []).map(textOf).join('') : ''
const num = (v: unknown): number => (typeof v === 'number' ? v : 0)

/** Height in pixels and cells of spacing (the terminal: rows, all cells); width in cells. */
type M = { px: number; cells: number; w: number }
const rowsOfM = (m: M): number => Math.ceil(m.px / PX_PER_ROW) + m.cells
/** Desktop pixels per cell across, for an Svg's width. */
const PX_PER_COL = 8

/** Each surface's element heights, as the README's fit notes give them (conservative). */
const H = {
  text: { terminal: 1, card: 18 },
  chip: { terminal: 1, desktop: 28, list: 40 },
  select: { terminal: 1, desktop: 34, list: 44 },
  input: { terminal: 2, desktop: 52, list: 64 },
}

function measure(node: unknown, width: number, surface: Surface): M {
  const term = surface === 'terminal'
  const list = surface === 'vscode' || surface === 'mobile'
  const unit = (n: number): M => (term ? { px: 0, cells: n, w: 0 } : { px: n, cells: 0, w: 0 })
  if (typeof node === 'string' || typeof node === 'number') return { ...unit(term ? 1 : H.text.card), w: cells(String(node)) }
  if (!node || typeof node !== 'object') return { px: 0, cells: 0, w: 0 }
  const el = node as Node
  const p = el.props ?? {}
  switch (el.type) {
    case 'Text': {
      const w = cells(textOf(el))
      const lines = num(p.maxLines) === 1 ? 1 : Math.max(1, Math.ceil(w / Math.max(1, width)))
      return { ...unit(lines * (term ? 1 : H.text.card)), w }
    }
    case 'Svg':
      return { px: num(p.height), cells: 0, w: Math.ceil(num(p.width) / PX_PER_COL) }
    case 'Select': {
      const options = (p.options ?? []) as { label: string }[]
      const w = Math.max(0, ...options.map(o => cells(o.label))) + 4
      return { ...unit(term ? H.select.terminal : list ? H.select.list : H.select.desktop), w }
    }
    case 'Input': {
      // The terminal wraps a field at its column's width (InputProps): its label's line, then the text wrapped.
      if (term) {
        const text = String(p.value ?? '') || String(p.placeholder ?? '')
        return { px: 0, cells: (p.label ? 1 : 0) + Math.max(1, Math.ceil(cells(text) / Math.max(1, width))), w: Math.min(width, 30) }
      }
      return { ...unit(list ? H.input.list : H.input.desktop), w: Math.min(width, 30) }
    }
    case 'Button': {
      const label = String(p.label ?? textOf(el))
      const w = cells(label) + (p.variant === 'primary' ? 4 : 2)
      // VS Code and the phones draw the label alone; the terminal one line: its strings and Text in the label's
      // place (ButtonProps), in '[ … ]' or, plain, after '1: '.
      if (term) return { px: 0, cells: 1, w: cells(el.children?.length ? textOf(el) : label) + 4 }
      if (list || !el.children?.length) return { ...unit(list ? H.chip.list : H.chip.desktop), w }
      const inner = column(el.children, width, surface, 0)
      return { ...inner, w: Math.max(inner.w, 2) }
    }
    case 'Box':
      return box(el, width, surface)
    default:
      return column(el.children ?? [], width, surface, 0)
  }
}

function column(children: unknown[], width: number, surface: Surface, gap: number): M {
  const kids = children.filter(c => c !== null && c !== undefined && c !== false && c !== '')
  const ms = kids.map(c => measure(c, width, surface))
  return {
    px: ms.reduce((s, m) => s + m.px, 0),
    cells: ms.reduce((s, m) => s + m.cells, 0) + gap * Math.max(0, kids.length - 1),
    w: Math.max(0, ...ms.map(m => m.w)),
  }
}

function box(el: Node, outer: number, surface: Surface): M {
  const p = el.props ?? {}
  const padX = num(p.paddingX) || num(p.padding)
  const padY = num(p.paddingY) || num(p.padding)
  const border = p.borderStyle ? 1 : 0
  const width = Math.max(1, (typeof p.width === 'number' ? Math.min(p.width, outer) : outer) - 2 * padX - 2 * border)
  const kids = (el.children ?? []).filter(c => c !== null && c !== undefined && c !== false && c !== '')
  const extra = 2 * padY + 2 * border
  if (p.flexDirection !== 'row') {
    const m = column(kids, width, surface, num(p.rowGap) || num(p.gap))
    return { px: m.px, cells: m.cells + extra, w: (typeof p.width === 'number' ? p.width : m.w + 2 * padX) + 2 * border }
  }
  const colGap = num(p.columnGap) || num(p.gap)
  if (p.flexWrap === 'wrap') {
    // Greedy lines: each child at its own width, a line's height its tallest.
    const ms = kids.map(c => measure(c, width, surface))
    const lines: M[][] = []
    let used = 0
    for (const m of ms) {
      const line = lines[lines.length - 1]
      if (line && used + colGap + m.w <= width) {
        line.push(m)
        used += colGap + m.w
      } else {
        lines.push([m])
        used = m.w
      }
    }
    const tallest = (line: M[]): M => line.reduce((a, b) => (rowsOfM(b) > rowsOfM(a) ? b : a), { px: 0, cells: 0, w: 0 })
    const hs = lines.map(tallest)
    return {
      px: hs.reduce((s, m) => s + m.px, 0),
      cells: hs.reduce((s, m) => s + m.cells, 0) + (num(p.rowGap) || num(p.gap)) * Math.max(0, lines.length - 1) + extra,
      w: Math.min(width, ms.reduce((s, m) => s + m.w, 0) + colGap * Math.max(0, ms.length - 1)),
    }
  }
  // One line: children with a width keep it, the rest share what is left.
  const fixed = kids.map(c => {
    if (!c || typeof c !== 'object') return undefined
    const n = c as Node
    // A Box's width is in cells; an Svg's in pixels.
    if (n.type === 'Box' && typeof n.props?.width === 'number') return n.props.width as number
    if (n.type === 'Svg') return Math.ceil(num(n.props?.width) / PX_PER_COL)
    return undefined
  })
  const free = Math.max(1, width - fixed.reduce<number>((s, f) => s + (f ?? 0), 0) - colGap * Math.max(0, kids.length - 1))
  const flexCount = fixed.filter(f => f === undefined).length || 1
  const ms = kids.map((c, i) => measure(c, fixed[i] ?? Math.floor(free / flexCount), surface))
  const tallest = ms.reduce((a, b) => (rowsOfM(b) > rowsOfM(a) ? b : a), { px: 0, cells: 0, w: 0 })
  return { px: tallest.px, cells: tallest.cells + extra, w: ms.reduce((s, m) => s + m.w, 0) + colGap * Math.max(0, ms.length - 1) }
}

/** The rows the drawn tree takes, by the estimator. */
async function rowsTaken(ui: UI, surface: Surface, columns: number): Promise<number> {
  return rowsOfM(measure(await ui.drawn(), columns, surface))
}

/** Every Box's props in the tree. */
function boxes(node: unknown, out: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (!node || typeof node !== 'object') return out
  const el = node as Node
  if (el.type === 'Box') out.push(el.props ?? {})
  for (const c of el.children ?? []) boxes(c, out)
  return out
}

const SCREEN_KEYS = ['screen-goals', 'screen-presets', 'screen-role'] as const

/** Wears a tile that is open and not worn: a draft. */
async function makeDraft(ui: UI): Promise<void> {
  const tile = (await ui.findAll({ type: 'Button' })).find(b => b.key?.startsWith('tile-') && !/^\s*(✓|🔒)/.test(String(b.props.label ?? b.text)))
  expect(tile).toBeTruthy()
  await ui.press({ key: tile!.key! })
}

/** Every view of the room: the locker on each slot tab, each screen, mix-in picking, and the confirm strip Done raises. */
async function everyView(ui: UI, visit: (where: string) => Promise<void>): Promise<void> {
  for (const slot of SLOT_TABS) {
    await ui.press({ key: `tab-${slot}` })
    await visit(`tab-${slot}`)
  }
  for (const key of SCREEN_KEYS) {
    await ui.press({ key })
    await visit(key)
    await ui.press({ key: 'back' })
  }
  await ui.press({ key: 'screen-role' })
  await ui.press({ key: 'mixin-mode' })
  await visit('picking mix-ins')
  await ui.press({ key: 'mixin-mode' })
  await ui.press({ key: 'back' })
  // A draft, then Done: the header asks Save / Discard / Keep editing (or the hint does, with the same three).
  await ui.press({ key: 'tab-hat' })
  await makeDraft(ui)
  await ui.press({ key: 'done' })
  await visit('confirm strip')
  for (const key of ['confirm-save', 'confirm-discard', 'confirm-keep']) {
    expect({ key, drawn: !!(await ui.find({ type: 'Button', key })) }).toEqual({ key, drawn: true })
  }
  await ui.press({ key: 'confirm-keep' })
  await ui.press({ key: 'cancel' })
}

// Pane sizes: the terminal's columns × rows; elsewhere the same, as the engine gives them.
const SIZES: Record<Surface, [number, number][]> = {
  terminal: [[80, 24], [100, 30], [60, 22], [140, 45], [52, 20], [64, 24], [80, 20], [64, 37], [50, 20]],
  desktop: [[80, 30], [100, 40], [72, 26], [140, 60], [70, 34], [80, 28], [130, 29], [54, 36]],
  vscode: [[80, 30], [80, 40], [60, 48], [120, 50], [70, 38], [82, 39], [100, 34], [58, 43]],
  mobile: [[56, 50], [44, 60], [80, 36]],
}
const SURFACES = Object.keys(SIZES) as Surface[]

/** A store with presets and mix-ins, and XP: long lists to page. */
const FULL = () => ({
  presets: Object.fromEntries(Array.from({ length: 14 }, (_, n) => [`Look ${n + 1}`, { hat: 'fantasy-wizard-hat' }])),
  styles: { Explore: { label: 'Explorer', hat: 'pith', color: '#3BA37A', names: ['Scout'], mixins: itemsFor('hat').slice(0, 9).map(i => i.id) } },
  progress: { awards: { seed: { role: 'Explore', xp: xpForLevel(12), at: 1, why: [] } }, firsts: [], streak: { day: '', count: 0 } },
})

for (const surface of SURFACES) {
  for (const [columns, rows] of SIZES[surface]) {
    test(`every view fits ${columns}×${rows} or says the pane is too small, and nothing scrolls, on ${surface}`, async ($, on) => {
      engine(on, FULL())
      await $.session.start(start(surface))
      const ui = (await $.ui.mount(pane(surface, columns, rows))) as unknown as UI
      const hint = await ui.find({ type: 'Text', text: /Make the pane a bit (wider|taller)/ })
      if (hint) {
        expect({ size: `${columns}×${rows}`, taken: await rowsTaken(ui, surface, columns) <= rows }).toEqual({ size: `${columns}×${rows}`, taken: true })
        return
      }
      await everyView(ui, async where => {
        // A screen too small for this pane still shows a way back.
        if (await ui.find({ type: 'Text', text: /Make the pane a bit (wider|taller)/ })) {
          const escape = ['back', 'confirm-keep', 'done']
          const drawn = (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '')
          expect({ where, escape: drawn.some(k => escape.includes(k)) }).toEqual({ where, escape: true })
        }
        const tree = await ui.drawn()
        expect({ where, scrolls: boxes(tree).some(b => b.overflowY !== undefined || b.overflow === 'scroll') }).toEqual({ where, scrolls: false })
        const taken = await rowsTaken(ui, surface, columns)
        expect({ where, size: `${columns}×${rows}`, fits: taken <= rows, taken }).toEqual({ where, size: `${columns}×${rows}`, fits: true, taken })
      })
      await ui.unmount()
    })
  }

  test(`a narrow pane shows a friendly hint, and a short one too, on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    const mode = surface === 'terminal' ? 'text' : surface === 'desktop' ? 'cards' : 'list'
    const narrow = (await $.ui.mount(pane(surface, minColumns(mode) - 1, 40))) as unknown as UI
    expect(await narrow.find({ type: 'Text', text: 'Make the pane a bit wider' })).toBeTruthy()
    expect(await narrow.find({ type: 'Button', key: 'tab-hat' })).toBe(undefined)
    expect(await rowsTaken(narrow, surface, minColumns(mode) - 1)).toBeLessThanOrEqual(40)
    if (surface !== 'terminal') expect((await narrow.findAll({ type: 'Svg' })).some(s => /critter/.test(String(s.props.alt)))).toBe(true)
    await narrow.unmount()

    const short = (await $.ui.mount(pane(surface, 100, surface === 'terminal' ? 8 : 12))) as unknown as UI
    expect(await short.find({ type: 'Text', text: 'Make the pane a bit taller' })).toBeTruthy()
    expect(await rowsTaken(short, surface, 100)).toBeLessThanOrEqual(surface === 'terminal' ? 8 : 12)
    await short.unmount()
  })
}

// ---------------------------------------------------------------- the order of the items

test('items run Common, Rare, Epic, Legendary, in wardrobe order within a tier', () => {
  const RANK = { common: 0, rare: 1, epic: 2, legendary: 3 } as const
  for (const slot of SLOT_TABS) {
    const sorted = sortedItems(slot)
    expect(sorted.map(i => i.id).sort()).toEqual(itemsFor(slot).map(i => i.id).sort())
    for (let i = 1; i < sorted.length; i++) {
      const a = RANK[tierOf(sorted[i - 1]!.id)]
      const b = RANK[tierOf(sorted[i]!.id)]
      expect({ slot, ok: a <= b }).toEqual({ slot, ok: true })
      if (a === b) {
        const order = itemsFor(slot)
        expect(order.indexOf(sorted[i - 1]!)).toBeLessThan(order.indexOf(sorted[i]!))
      }
    }
  }
})

test('the locker shows None first, then the items by tier with the locked ones mixed in', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 120, 1000))) as unknown as UI
  for (const slot of SLOT_TABS) {
    await ui.press({ key: `tab-${slot}` })
    const keys = (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => k.startsWith('tile-'))
    const want = sortedItems(slot).map(i => `tile-${i.id}`)
    expect(keys.filter(k => !k.endsWith('-none'))).toEqual(want)
    if (keys.some(k => k.endsWith('-none'))) expect(keys[0]).toBe(`tile-${slot}-none`)
  }
  // At level 1 the hats hold open and locked items on one list, no headers between.
  await ui.press({ key: 'tab-hat' })
  const labels = (await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('tile-')).map(b => String(b.props.label))
  expect(labels.some(l => l.startsWith('🔒'))).toBe(true)
  expect(labels.some(l => !l.startsWith('🔒'))).toBe(true)
  expect(await ui.find({ type: 'Text', text: /^(Common|Rare|Epic|Legendary)$/ })).toBe(undefined)
  await ui.unmount()
})

// ---------------------------------------------------------------- pages

const pageText = async (ui: UI): Promise<string> => (await ui.find({ type: 'Text', text: /^\d+ \/ \d+$/ }))?.text ?? ''
const tileKeys = async (ui: UI): Promise<string[]> => (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => k.startsWith('tile-'))

for (const surface of ['terminal', 'desktop'] as const) {
  test(`the grid pages, opens a tab at the page of what is worn, and clamps after a filter, on ${surface}`, async ($, on) => {
    // Level 12: every rare and epic hat is open, so the second page holds items to wear.
    const w = engine(on, { progress: FULL().progress })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane(surface, 80, surface === 'terminal' ? 24 : 30))) as unknown as UI
    await ui.press({ key: 'tab-hat' })
    const first = await pageText(ui)
    expect(first).toMatch(/^1 \/ ([2-9]|[1-9]\d+)$/)
    const count = Number(first.split(' / ')[1])
    const page1 = await tileKeys(ui)
    expect(page1.length).toBeGreaterThan(1)
    // ◀ on the first page does nothing; ▶ turns.
    await ui.press({ key: 'page-prev' })
    expect(await pageText(ui)).toBe(first)
    await ui.press({ key: 'page-next' })
    expect(await pageText(ui)).toBe(`2 / ${count}`)
    const page2 = await tileKeys(ui)
    expect(page2.some(k => page1.includes(k))).toBe(false)

    // Wear something on this page; another tab and back opens the page holding it.
    const pick = (await ui.findAll({ type: 'Button' })).find(b => b.key?.startsWith('tile-') && !String(b.props.label ?? b.text).startsWith('🔒'))
    expect(pick).toBeTruthy()
    await ui.press({ key: pick!.key! })
    await ui.press({ key: 'page-prev' })
    expect(await pageText(ui)).toBe(`1 / ${count}`)
    await ui.press({ key: 'tab-outfit' })
    await ui.press({ key: 'tab-hat' })
    expect(await pageText(ui)).toBe(`2 / ${count}`)
    expect((await tileKeys(ui)).includes(pick!.key!)).toBe(true)

    // The last page, then a theme with fewer items: the page is clamped into range.
    for (let i = 0; i < count; i++) await ui.press({ key: 'page-next' })
    expect(await pageText(ui)).toBe(`${count} / ${count}`)
    await ui.select({ key: 'theme', value: 'cozy' })
    const [at, of] = (await pageText(ui)).split(' / ').map(Number)
    expect(at!).toBeLessThanOrEqual(of!)
    expect((await tileKeys(ui)).length).toBeGreaterThan(0)
    expect(w.stored.styles).toBe(undefined)
    await ui.unmount()
  })
}

// ---------------------------------------------------------------- the screens

for (const surface of ['terminal', 'desktop', 'vscode'] as const) {
  test(`the header opens Goals, Presets and Role, each with Back, and the screen is kept, on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane(surface, 100, 40))) as unknown as UI
    await ui.press({ key: 'tab-pet' })
    for (const [key, title] of [['screen-goals', 'Goals'], ['screen-presets', 'Presets & share codes'], ['screen-role', 'Role']] as const) {
      await ui.press({ key })
      expect(await ui.find({ type: 'Button', key: 'back' })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: new RegExp(`^${title.replace('&', '\\&')}`) })).toBeTruthy()
      // The locker's tabs and the role menu are not on a screen.
      expect(await ui.find({ type: 'Button', key: 'tab-hat' })).toBe(undefined)
      expect(await ui.find({ type: 'Select', key: 'role' })).toBe(undefined)
      await ui.press({ key: 'back' })
      // Back is the locker on the tab it was on.
      expect(String((await ui.find({ type: 'Button', key: 'tab-pet' }))?.props.label ?? '')).toMatch(/^▸ Pet/)
    }
    // The screen is kept in state: a pane drawn again (unmounted and mounted) opens on it.
    await ui.press({ key: 'screen-role' })
    await ui.unmount()
    const again = (await $.ui.mount(pane(surface, 100, 40))) as unknown as UI
    expect(await again.find({ type: 'Input', key: 'cost-Explore' })).toBeTruthy()
    await again.unmount()
  })
}

test('the header and save box: role menu with ● on drafts, SAVE dim until a change', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 100, 40))) as unknown as UI
  const select = await ui.find({ type: 'Select', key: 'role' })
  expect((select?.props.options as { label: string }[])[0]!.label).toBe('Explorer · Lv 1')
  expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()
  expect((await ui.find({ type: 'Button', key: 'save' }))?.props.label).toBe('Save (nothing to save)')
  await ui.press({ key: 'tile-fantasy-wizard-hat' })
  const after = await ui.find({ type: 'Select', key: 'role' })
  expect((after?.props.options as { label: string }[])[0]!.label).toBe('● Explorer · Lv 1')
  expect((await ui.find({ type: 'Button', key: 'save' }))?.props.label).toBe('Save')
  for (const key of ['screen-goals', 'screen-presets', 'screen-role', 'done', 'mood-working', 'dice', 'undo', 'reset-look', 'cancel']) {
    expect({ key, drawn: !!(await ui.find({ type: 'Button', key })) }).toEqual({ key, drawn: true })
  }
  await ui.unmount()
})

// ---------------------------------------------------------------- the widget and the terminal

test('as a widget the room draws a glance only', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 40, 6, 'widget'))) as unknown as UI
  expect(await ui.find({ type: 'Text', text: /Explorer · Lv 1/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button' })).toBe(undefined)
  expect(await rowsTaken(ui, 'desktop', 40)).toBeLessThanOrEqual(6)
  await ui.unmount()
})

test('the terminal draws the same room in text: tabs, tiles, detail, pager and the save box', async ($, on) => {
  engine(on)
  await $.session.start(start('terminal'))
  const ui = (await $.ui.mount(pane('terminal', 80, 24))) as unknown as UI
  expect(await ui.find({ type: 'Svg' })).toBe(undefined)
  for (const slot of SLOT_TABS) expect(await ui.find({ type: 'Button', key: `tab-${slot}` })).toBeTruthy()
  expect(String((await ui.find({ type: 'Button', key: 'tab-hat' }))?.props.label)).toBe('▸ Hat')
  expect(await ui.find({ type: 'Text', text: /^▸ 🧭 Pith helmet · Common · ✓ worn$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^1 \/ \d+$/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^Next: / })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'save' })).toBeTruthy()
  // A tile is one line: its emoji and name, the lock and what it takes when locked.
  // (the page that has a locked one: the catalog is long, so it may not be the first)
  const lockedOnPage = async () => (await ui.findAll({ type: 'Button' })).find(b => b.key?.startsWith('tile-') && String(b.props.label).startsWith('🔒'))
  let locked = await lockedOnPage()
  for (let turns = 0; !locked && turns < 40 && (await ui.find({ type: 'Button', key: 'page-next' })); turns += 1) {
    await ui.press({ key: 'page-next' })
    locked = await lockedOnPage()
  }
  expect(String(locked?.props.label ?? '')).toMatch(/^🔒 \S+ .+ · (rare|epic|legendary) · /)
  expect(await rowsTaken(ui, 'terminal', 80)).toBeLessThanOrEqual(24)
  await ui.unmount()
})

test('the tile grid on the desktop is picture tiles of the documented width', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 100, 40))) as unknown as UI
  const tree = await ui.drawn()
  expect(boxes(tree).some(b => b.width === TILE_COLS)).toBe(true)
  await ui.unmount()
})

// ---------------------------------------------------------------- the Goals screen

/** A crew well under way: four roles with XP, three milestones earned, a streak. Written as the mod writes it (signed). */
function goalsStore(): Record<string, unknown> {
  const stored: Record<string, unknown> = {}
  putAsMod(stored, 'progress', {
    awards: {
      a: { role: 'Explore', xp: xpForLevel(7) + 200, at: 1, why: [] },
      b: { role: 'Plan', xp: xpForLevel(4), at: 1, why: [] },
      c: { role: 'general-purpose', xp: xpForLevel(3), at: 1, why: [] },
      d: { role: 'reviewer', xp: xpForLevel(2), at: 1, why: [] },
    },
    firsts: [],
    streak: { day: '', count: 0 },
  })
  putAsMod(stored, 'unlocks', ['runs-25', 'night-owl', 'first-opus'])

  return stored
}

/** Opens the Goals screen in a roomy pane (the screen is kept in state), then mounts the pane at the size to test. */
async function goalsAt($: Parameters<TestBody>[0], surface: Surface, columns: number, rows: number): Promise<UI> {
  const big = (await $.ui.mount(pane(surface, 140, 80))) as unknown as UI
  await big.press({ key: 'screen-goals' })
  await big.unmount()

  return (await $.ui.mount(pane(surface, columns, rows))) as unknown as UI
}

const GOALS_SIZES: Record<Surface, [number, number][]> = {
  terminal: [[80, 24], [52, 20], [100, 30], [60, 16], [48, 12]],
  desktop: [[80, 30], [100, 40], [120, 30], [128, 34], [140, 34], [140, 60], [72, 26], [60, 24], [56, 50], [200, 50]],
  vscode: [[80, 36], [120, 50], [100, 30], [60, 48]],
  mobile: [[56, 50], [44, 60], [80, 36]],
}

for (const surface of SURFACES) {
  for (const [columns, rows] of GOALS_SIZES[surface]) {
    test(`the Goals screen fits ${columns}×${rows} in every view and on every shelf page, or says the pane is too small, on ${surface}`, async ($, on) => {
      engine(on, goalsStore())
      await $.session.start(start(surface))
      const ui = await goalsAt($, surface, columns, rows)
      const inner = columns - 2 * (surface === 'desktop' ? 2 : surface === 'terminal' ? 0 : 1)
      const check = async (where: string): Promise<void> => {
        const tree = await ui.drawn()
        expect({ where, scrolls: boxes(tree).some(b => b.overflowY !== undefined || b.overflow === 'scroll') }).toEqual({ where, scrolls: false })
        const taken = await rowsTaken(ui, surface, columns)
        expect({ where, size: `${columns}×${rows}`, fits: taken <= rows, taken }).toEqual({ where, size: `${columns}×${rows}`, fits: true, taken })
        // The art is never wider than the body, at the least a cell takes (7 px).
        for (const s of await ui.findAll({ type: 'Svg' })) {
          expect({ where, alt: s.props.alt, ok: num(s.props.width) <= inner * 7 && String(s.props.source).length < 131072 }).toEqual({ where, alt: s.props.alt, ok: true })
        }
      }
      if (await ui.find({ type: 'Text', text: /Make the pane a bit (wider|taller)/ })) {
        await check('hint')
        await ui.unmount()
        return
      }
      expect(await ui.find({ type: 'Button', key: 'back' })).toBeTruthy()
      const views = (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => k.startsWith('goals-view-'))
      for (const view of views.length > 0 ? views : ['all']) {
        if (view !== 'all') await ui.press({ key: view })
        await check(view)
        // Every page of the shelf.
        for (let n = 0; n < 8 && (await ui.find({ type: 'Button', key: 'trophies-next' })); n++) {
          await ui.press({ key: 'trophies-next' })
          await check(`${view} page ${n + 2}`)
        }
      }
      await ui.unmount()
    })
  }
}

// ---------------------------------------------------------------- review fixes

test('the confirm strip moves to a line of its own and is counted so, in an 80×24 terminal', async ($, on) => {
  engine(on)
  await $.session.start(start('terminal'))
  const ui = (await $.ui.mount(pane('terminal', 80, 24))) as unknown as UI
  await makeDraft(ui)
  await ui.press({ key: 'done' })
  expect(await ui.find({ type: 'Button', key: 'confirm-save' })).toBeTruthy()
  expect(await rowsTaken(ui, 'terminal', 80)).toBeLessThanOrEqual(24)
  await ui.unmount()
})

for (const [surface, columns, rows] of [
  ['desktop', 80, 28],
  ['desktop', 130, 29],
  ['vscode', 100, 34],
  ['vscode', 130, 34],
  ['desktop', 54, 36],
  ['terminal', 50, 20],
  ['vscode', 58, 43],
] as const) {
  test(`a screen or the confirm strip never traps the person: ${surface} ${columns}×${rows}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane(surface, columns, rows))) as unknown as UI
    for (const key of SCREEN_KEYS) {
      await ui.press({ key })
      const taken = await rowsTaken(ui, surface, columns)
      expect({ key, back: !!(await ui.find({ type: 'Button', key: 'back' })), fits: taken <= rows }).toEqual({ key, back: true, fits: true })
      await ui.press({ key: 'back' })
    }
    await makeDraft(ui)
    await ui.press({ key: 'done' })
    for (const key of ['confirm-save', 'confirm-discard', 'confirm-keep']) {
      expect({ key, drawn: !!(await ui.find({ type: 'Button', key })) }).toEqual({ key, drawn: true })
    }
    const taken = await rowsTaken(ui, surface, columns)
    expect({ where: 'confirm', taken, fits: taken <= rows }).toEqual({ where: 'confirm', taken, fits: true })
    await ui.press({ key: 'confirm-discard' })
    await ui.unmount()
  })
}

for (const [columns, rows] of [
  [80, 24],
  [60, 22],
] as const) {
  test(`the Role screen counts a long Names field as it wraps, in a ${columns}×${rows} terminal`, async ($, on) => {
    const explorer = DEFAULT_STYLES.Explore!
    engine(on, { styles: { Explore: { ...explorer, mixins: itemsFor('hat').slice(0, 12).map(i => i.id) } } })
    await $.session.start(start('terminal'))
    const ui = (await $.ui.mount(pane('terminal', columns, rows))) as unknown as UI
    await ui.press({ key: 'screen-role' })
    const names = await ui.find({ type: 'Input', key: 'names-Explore' })
    if (names) expect(String(names.props.value).length).toBeGreaterThan(80)
    expect(await rowsTaken(ui, 'terminal', columns)).toBeLessThanOrEqual(rows)
    await ui.unmount()
  })
}

for (const surface of SURFACES) {
  test(`the hint with its words fits the pane it checked, narrow and short, on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    for (const columns of [24, 30, 40]) {
      for (let rows = 4; rows <= 16; rows++) {
        const ui = (await $.ui.mount(pane(surface, columns, rows))) as unknown as UI
        expect(await ui.find({ type: 'Text', text: /Make the pane a bit (wider|taller)/ })).toBeTruthy()
        // A way on is always there.
        expect(await ui.find({ type: 'Button', key: 'done' })).toBeTruthy()
        if (await ui.find({ type: 'Text', text: /fit without scrolling/ })) {
          const taken = await rowsTaken(ui, surface, columns)
          expect({ columns, rows, taken, fits: taken <= rows }).toEqual({ columns, rows, taken, fits: true })
        }
        await ui.unmount()
      }
    }
  })
}
