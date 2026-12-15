// The History pane (/crew-history): crew stats in the locker style. Every
// tab draws from sample runs on each surface, the range chips filter, Export
// CSV writes and toasts its path, Clear history asks on a screen of its own
// (only Yes clears, and XP stays), an empty history shows a friendly empty
// state, and the pane never scrolls: each view fits the rows given (checked
// with the same kind of estimator as tests/fit.test.tsx) or shows the hint.
import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { PX_PER_ROW } from '../hooks/dressing-room'
import { held, put, putAsMod } from './sealed'

type Surface = 'terminal' | 'desktop' | 'vscode' | 'mobile'
type Node = { type: string; props: Record<string, unknown>; children?: unknown[] }
type Found = { type: string; key: string | undefined; props: Record<string, unknown>; text: string }
type Query = { type?: string; key?: string; text?: string | RegExp }
type UI = {
  find: (q: Query) => Promise<Found | undefined>
  findAll: (q: Query) => Promise<Found[]>
  press: (t: { key: string }) => Promise<unknown>
  drawn: () => Promise<unknown>
  unmount: () => Promise<void>
}

const PANE = 'agent-crew-history'
const pane = (surface: Surface, columns: number, rows: number, placement = 'dock') =>
  ({
    plugin: 'agent-crew',
    component: 'Pane',
    requestId: PANE,
    surface,
    props: { title: 'Agent Crew · History', isFocused: false, bodyColumns: columns, placement, scroll: { offset: 0, bodyRows: rows }, view: {} },
  }) as never
const SURFACES: Surface[] = ['desktop', 'vscode', 'mobile', 'terminal']
const HAS_SVG: Record<Surface, boolean> = { desktop: true, vscode: true, mobile: true, terminal: false }
const TABS = ['overview', 'activity', 'models', 'roles', 'projects', 'runs'] as const

// Noon, mid-December: every sample run lands on a clear local day.
const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime()
const DAY = 86_400_000
const ROLES = ['Explore', 'Plan', 'general-purpose', 'reviewer']
const MODELS = ['claude-haiku-5-5', 'claude-sonnet-5', 'claude-opus-5-5']
const PROJECTS = ['agent-crew', 'webshop', '']
const STATUSES = ['completed', 'completed', 'completed', 'failed', 'completed', 'killed', 'completed']

/** `count` runs over the last 20 days, newest first: roles, models, projects and statuses mixed. */
function sampleRuns(count = 40) {
  return Array.from({ length: count }, (_, i) => {
    const endedAt = NOW - Math.floor((i * 20 * DAY) / count) - 60_000
    return {
      id: `r${i}`,
      name: `Agent ${i}`,
      role: ROLES[i % ROLES.length]!,
      type: ROLES[i % ROLES.length]!,
      description: `Task number ${i}`,
      status: STATUSES[i % STATUSES.length]!,
      model: MODELS[i % MODELS.length]!,
      effort: '',
      steps: 3 + (i % 5),
      tokensIn: 10_000 + i * 500,
      tokensOut: 1_000 + i * 50,
      cacheRead: 6_000 + i * 300,
      cacheWrite: 500,
      costUsd: 0.05 + (i % 4) * 0.03,
      project: PROJECTS[i % PROJECTS.length]!,
      startedAt: endedAt - (30_000 + i * 1_000),
      endedAt,
    }
  })
}

function engine(on: On, runs: unknown[] = sampleRuns()) {
  const world = { stored: {} as Record<string, unknown>, toasts: [] as string[], writes: [] as { path: string; text: string }[] }
  if (runs.length > 0) putAsMod(world.stored, 'history', runs)
  putAsMod(world.stored, 'progress', { awards: { x: { role: 'Explore', xp: 900, at: 1, why: [] } }, firsts: [], streak: { day: '', count: 0 } })
  mock.clock(on, { now: NOW })
  on('store.get', (_, e) => (e.isVersioned ? ({ value: held(world.stored, e.key), version: 1 }) as never : { value: held(world.stored, e.key) }))
  on('store.set', (_, e) => {
    put(world.stored, e.key, e.value)
    return { value: { isSet: true, version: 2 } }
  })
  on('store.keys', () => ({ value: Object.keys(world.stored) }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', (_, e) => {
    world.toasts.push(String((e as { text?: string }).text ?? ''))
    return { value: undefined } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.root', () => ({ value: '/work/demo' }) as never)
  on('fs.write', (_, e) => {
    world.writes.push({ path: e.path, text: e.text })
    return { value: undefined } as never
  })
  on('agent.list', () => ({ value: [] }))
  return world
}
const start = (surface: Surface) => ({ cwd: '/work/demo', surface, isInteractive: true }) as const
const alts = async (ui: UI): Promise<string[]> => (await ui.findAll({ type: 'Svg' })).map(s => String(s.props.alt ?? ''))
const keys = async (ui: UI): Promise<string[]> => (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '')

// ---------------------------------------------------------------- the estimator (as tests/fit.test.tsx)

type M = { px: number; cells: number; w: number }
const PX_PER_COL = 8
const rowsOfM = (m: M): number => Math.ceil(m.px / PX_PER_ROW) + m.cells
function cells(text: string): number {
  let n = 0
  for (const ch of text) n += /\p{Extended_Pictographic}|[ᄀ-ᅟ⺀-꓏가-힣豈-﫿＀-｠]/u.test(ch) ? 2 : ch === '️' || ch === '‍' ? 0 : 1
  return n
}
const textOf = (node: unknown): string =>
  typeof node === 'string' || typeof node === 'number' ? String(node) : node && typeof node === 'object' ? ((node as Node).children ?? []).map(textOf).join('') : ''
const num = (v: unknown): number => (typeof v === 'number' ? v : 0)
const H = { text: 18, chip: { desktop: 28, list: 40 } }

function measure(node: unknown, width: number, surface: Surface): M {
  const term = surface === 'terminal'
  const list = surface === 'vscode' || surface === 'mobile'
  const unit = (n: number): M => (term ? { px: 0, cells: n, w: 0 } : { px: n, cells: 0, w: 0 })
  if (typeof node === 'string' || typeof node === 'number') return { ...unit(term ? 1 : H.text), w: cells(String(node)) }
  if (!node || typeof node !== 'object') return { px: 0, cells: 0, w: 0 }
  const el = node as Node
  const p = el.props ?? {}
  switch (el.type) {
    case 'Text': {
      const w = cells(textOf(el))
      const lines = num(p.maxLines) === 1 ? 1 : Math.max(1, Math.ceil(w / Math.max(1, width)))
      return { ...unit(lines * (term ? 1 : H.text)), w }
    }
    case 'Svg':
      return { px: num(p.height), cells: 0, w: Math.ceil(num(p.width) / PX_PER_COL) }
    case 'Button': {
      const label = String(p.label ?? textOf(el))
      const w = cells(label) + (p.variant === 'primary' ? 4 : 2)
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
  return { px: ms.reduce((s, m) => s + m.px, 0), cells: ms.reduce((s, m) => s + m.cells, 0) + gap * Math.max(0, kids.length - 1), w: Math.max(0, ...ms.map(m => m.w)) }
}
function box(el: Node, outer: number, surface: Surface): M {
  const p = el.props ?? {}
  const padX = num(p.paddingX) || num(p.padding)
  const padY = num(p.paddingY) || num(p.padding)
  const width = Math.max(1, (typeof p.width === 'number' ? Math.min(p.width, outer) : outer) - 2 * padX)
  const kids = (el.children ?? []).filter(c => c !== null && c !== undefined && c !== false && c !== '')
  if (p.flexDirection !== 'row') {
    const m = column(kids, width, surface, num(p.rowGap) || num(p.gap))
    return { px: m.px, cells: m.cells + 2 * padY, w: m.w + 2 * padX }
  }
  const colGap = num(p.columnGap) || num(p.gap)
  const ms = kids.map(c => measure(c, width, surface))
  const tallest = (line: M[]): M => line.reduce((a, b) => (rowsOfM(b) > rowsOfM(a) ? b : a), { px: 0, cells: 0, w: 0 })
  if (p.flexWrap === 'wrap') {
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
    const hs = lines.map(tallest)
    return { px: hs.reduce((s, m) => s + m.px, 0), cells: hs.reduce((s, m) => s + m.cells, 0) + 2 * padY, w: Math.min(width, ms.reduce((s, m) => s + m.w, 0) + colGap * Math.max(0, ms.length - 1)) }
  }
  const t = tallest(ms)
  return { px: t.px, cells: t.cells + 2 * padY, w: ms.reduce((s, m) => s + m.w, 0) + colGap * Math.max(0, ms.length - 1) }
}
const rowsTaken = async (ui: UI, surface: Surface, columns: number): Promise<number> => rowsOfM(measure(await ui.drawn(), columns, surface))
function hasOverflow(node: unknown): boolean {
  if (!node || typeof node !== 'object') return false
  const el = node as Node
  if (el.type === 'Box' && (el.props?.overflowY !== undefined || el.props?.overflow !== undefined)) return true
  return (el.children ?? []).some(hasOverflow)
}
const isHint = async (ui: UI): Promise<boolean> => !!(await ui.find({ type: 'Text', text: /Make the pane a bit (wider|taller)/ }))

// ---------------------------------------------------------------- what each tab shows

for (const surface of SURFACES) {
  test(`every tab renders the sample runs on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane(surface, 140, 60))) as unknown as UI
    // The header: the range chips, Export, Clear and the six tabs.
    expect(await keys(ui)).toEqual(expect.arrayContaining(['range-7d', 'range-30d', 'range-all', 'export', 'clear-ask', ...TABS.map(t => `tab-${t}`)]))

    // Overview (the default): the KPIs, where runs stop, the latest runs.
    if (HAS_SVG[surface]) {
      const a = await alts(ui)
      expect(a).toContain('Crew intelligence')
      expect(a.some(x => /^Finished tasks: \d+, of 40 runs$/.test(x))).toBe(true)
      for (const label of ['Completion rate', 'Reported cost', 'Cost per task', 'Tokens', 'Cache use', 'Avg time']) expect(a.some(x => x.startsWith(`${label}: `)), label).toBe(true)
      expect(a.some(x => /^Where runs stop: \d+ failed · \d+ stopped\. Roles: /.test(x))).toBe(true)
    } else {
      expect(await ui.find({ type: 'Svg' })).toBe(undefined)
      expect(await ui.find({ type: 'Text', text: /^✓ \d+ finished of 40 runs · \d+% completion$/ })).toBeTruthy()
      expect(await ui.find({ type: 'Text', text: /^WHERE RUNS STOP · \d+ failed · \d+ stopped$/ })).toBeTruthy()
    }
    expect(await ui.find({ key: 'h-r0' })).toBeTruthy()

    // Activity: a chart per day, then week and month (the terminal: a line a bucket).
    await ui.press({ key: 'tab-activity' })
    expect((await keys(ui)).filter(k => k.startsWith('period-'))).toEqual(['period-day', 'period-week', 'period-month'])
    expect(await ui.find({ type: 'Text', text: /^Last 14 days: \d+ runs · \d+ finished · \$/ })).toBeTruthy()
    if (HAS_SVG[surface]) expect((await alts(ui)).some(x => x.startsWith('Runs per day, last 14: '))).toBe(true)
    await ui.press({ key: 'period-week' })
    expect(await ui.find({ type: 'Text', text: /^Last 12 weeks: 40 runs · / })).toBeTruthy()
    await ui.press({ key: 'period-month' })
    expect(await ui.find({ type: 'Text', text: /^Last 12 months: 40 runs · / })).toBeTruthy()

    // Models, Roles, Projects: a row each, cost first.
    await ui.press({ key: 'tab-models' })
    const row = async (re: RegExp): Promise<boolean> =>
      HAS_SVG[surface] ? (await alts(ui)).some(x => re.test(x)) : !!(await ui.find({ type: 'Text', text: new RegExp(`^\\S+ ${re.source.slice(1).replace(/: /, ' · ')}`) }))
    expect(await row(/^Opus 5\.5: \d+ runs · \d+% finished/)).toBe(true)
    expect(await row(/^Haiku 5\.5: \d+ runs · \d+% finished/)).toBe(true)
    await ui.press({ key: 'tab-roles' })
    expect(await row(/^Explorer: 10 runs · \d+% finished/)).toBe(true)
    await ui.press({ key: 'tab-projects' })
    expect(await row(/^agent-crew: \d+ runs/)).toBe(true)
    expect(await row(/^Unknown \(older runs\): \d+ runs/)).toBe(true)

    // Runs: newest first, paged.
    await ui.press({ key: 'tab-runs' })
    expect(await ui.find({ key: 'h-r0' })).toBeTruthy()
    await ui.unmount()
  })
}

test('the range chips filter the stats: 7 days holds fewer runs than 30', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 140, 60))) as unknown as UI
  const finished = async (): Promise<string> => (await alts(ui)).find(x => x.startsWith('Finished tasks: ')) ?? ''
  expect(await finished()).toMatch(/of 40 runs$/)
  await ui.press({ key: 'range-7d' })
  // A run every half day: the last 7 days (today and the 6 before) hold 13 of them.
  expect(await finished()).toMatch(/of 13 runs$/)
  await ui.press({ key: 'tab-runs' })
  expect(await ui.find({ type: 'Text', text: /^RUNS · LAST 7 DAYS {2}13 runs/ })).toBeTruthy()
  await ui.press({ key: 'range-all' })
  expect(await ui.find({ type: 'Text', text: /^RUNS · ALL KEPT {2}40 runs/ })).toBeTruthy()
  await ui.unmount()
})

test('the runs list pages instead of scrolling: ◀ stops on the first page, ▶ turns', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 120, 30))) as unknown as UI
  await ui.press({ key: 'tab-runs' })
  const shown = async (): Promise<string[]> => (await ui.findAll({ type: 'Box' })).map(b => b.key ?? '').filter(k => k.startsWith('h-'))
  const first = await shown()
  expect(first[0]).toBe('h-r0')
  expect(first.length).toBeLessThan(40)
  await ui.press({ key: 'runs-prev' })
  expect(await shown()).toEqual(first)
  await ui.press({ key: 'runs-next' })
  const second = await shown()
  expect(second.some(k => first.includes(k))).toBe(false)
  await ui.unmount()
})

test('Export CSV writes the runs to the project and toasts where', async ($, on) => {
  const w = engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 140, 60))) as unknown as UI
  await ui.press({ key: 'export' })
  expect(w.writes.length).toBe(1)
  expect(w.writes[0]!.path).toMatch(/^\/work\/demo\/\.claude\/crew-history-\d{4}-\d{2}-\d{2}\.csv$/)
  expect(w.writes[0]!.text.split('\r\n').filter(Boolean).length).toBe(41)
  expect(w.toasts.some(t => t === `Crew stats saved as CSV: ${w.writes[0]!.path}`)).toBe(true)
  await ui.unmount()
})

// ---------------------------------------------------------------- clearing asks first

for (const surface of ['desktop', 'terminal'] as Surface[]) {
  test(`Clear history opens a screen that asks; only the second press clears, and XP stays, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane(surface, 120, 40))) as unknown as UI
    const progress = JSON.stringify(w.stored.progress)

    await ui.press({ key: 'clear-ask' })
    // A screen of its own: what goes, what stays, three ways on; no tabs.
    expect(await ui.find({ type: 'Text', text: /^This erases 40 runs, \$[\d.]+ of reported cost and [\d.]+[kM]? tokens from your crew stats\.$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'Your XP, levels and unlocks are kept.' })).toBeTruthy()
    expect((await keys(ui)).filter(k => k.startsWith('clear-'))).toEqual(['clear-export', 'clear-yes', 'clear-no'])
    expect((await keys(ui)).some(k => k.startsWith('tab-'))).toBe(false)
    expect((w.stored.history as unknown[]).length).toBe(40)

    // Keep it: back, nothing erased.
    await ui.press({ key: 'clear-no' })
    expect(await ui.find({ type: 'Button', key: 'tab-overview' })).toBeTruthy()
    expect((w.stored.history as unknown[]).length).toBe(40)

    // Export first keeps the question open.
    await ui.press({ key: 'clear-ask' })
    await ui.press({ key: 'clear-export' })
    expect(w.writes.length).toBe(1)
    expect(await ui.find({ type: 'Button', key: 'clear-yes' })).toBeTruthy()
    expect((w.stored.history as unknown[]).length).toBe(40)

    // Yes clears the runs and the day totals; XP is untouched.
    await ui.press({ key: 'clear-yes' })
    expect(w.stored.history).toEqual([])
    expect(w.stored.days).toEqual({ days: [], seen: [] })
    expect(JSON.stringify(w.stored.progress)).toBe(progress)
    expect(await ui.find({ type: 'Text', text: /No finished agents yet/ })).toBeTruthy()
    expect(w.toasts).toContain('Crew history cleared. XP, levels and unlocks are kept.')
    await ui.unmount()
  })
}

test('opening the pane again drops a pending clear question', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 120, 40))) as unknown as UI
  await ui.press({ key: 'clear-ask' })
  expect(await ui.find({ type: 'Button', key: 'clear-yes' })).toBeTruthy()
  await $.command.run({ command: 'crew-history', args: '' } as never)
  expect(await ui.find({ type: 'Button', key: 'clear-yes' })).toBe(undefined)
  expect(await ui.find({ type: 'Button', key: 'clear-ask' })).toBeTruthy()
  await ui.unmount()
})

// ---------------------------------------------------------------- empty, small, widget

for (const surface of SURFACES) {
  test(`an empty history shows the empty state, with no tabs, on ${surface}`, async ($, on) => {
    engine(on, [])
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane(surface, 100, 30))) as unknown as UI
    expect(await ui.find({ type: 'Text', text: /No crew stats yet/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /No finished agents yet\. Each agent lands here when it ends/ })).toBeTruthy()
    expect((await keys(ui)).some(k => k.startsWith('tab-') || k === 'clear-ask')).toBe(false)
    if (HAS_SVG[surface]) expect((await alts(ui)).some(a => /critter/.test(a))).toBe(true)
    await ui.unmount()
  })

  test(`a small pane shows the widen hint rather than overflowing, on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    const narrow = (await $.ui.mount(pane(surface, 36, 40))) as unknown as UI
    expect(await narrow.find({ type: 'Text', text: /Make the pane a bit wider/ })).toBeTruthy()
    expect((await keys(narrow)).some(k => k.startsWith('tab-'))).toBe(false)
    expect(await rowsTaken(narrow, surface, 36)).toBeLessThanOrEqual(40)
    await narrow.unmount()
    // The terminal counts its rows exactly and fits a little more.
    const short = (await $.ui.mount(pane(surface, 120, surface === 'terminal' ? 4 : 6))) as unknown as UI
    expect(await short.find({ type: 'Text', text: /Make the pane a bit taller/ })).toBeTruthy()
    await short.unmount()
  })
}

test('minimized to a widget: a glance of the range', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = (await $.ui.mount(pane('desktop', 40, 4, 'widget'))) as unknown as UI
  expect(await ui.find({ type: 'Text', text: 'Crew stats · last 30 days' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^40 runs · \d+ finished · \$/ })).toBeTruthy()
  await ui.unmount()
})

// ---------------------------------------------------------------- it never scrolls

const SIZES: Record<Surface, [number, number][]> = {
  desktop: [[80, 24], [100, 30], [140, 45], [64, 30], [120, 20]],
  vscode: [[80, 30], [100, 40], [60, 34]],
  mobile: [[60, 40], [90, 30]],
  terminal: [[80, 24], [100, 30], [60, 22], [52, 20]],
}

for (const surface of SURFACES) {
  test(`every view fits the pane or shows the hint, and nothing scrolls, on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    const views: [string, string[]][] = [
      ...TABS.map(t => [t, [`tab-${t}`]] as [string, string[]]),
      ['activity week', ['tab-activity', 'period-week']],
      ['activity month', ['tab-activity', 'period-month']],
      ['runs 7d', ['tab-runs', 'range-7d']],
      ['clear', ['tab-overview', 'range-30d', 'clear-ask']],
    ]
    for (const [columns, rows] of SIZES[surface]) {
      for (const [name, presses] of views) {
        // Set the view up in a roomy pane (the state is kept), then draw it at the size.
        const big = (await $.ui.mount(pane(surface, 140, 60))) as unknown as UI
        if (await big.find({ type: 'Button', key: 'clear-no' })) await big.press({ key: 'clear-no' })
        for (const key of presses) await big.press({ key })
        await big.unmount()
        const ui = (await $.ui.mount(pane(surface, columns, rows))) as unknown as UI
        expect(hasOverflow(await ui.drawn()), `${name} ${columns}×${rows}`).toBe(false)
        if (!(await isHint(ui))) expect(await rowsTaken(ui, surface, columns), `${name} at ${columns}×${rows}`).toBeLessThanOrEqual(rows)
        await ui.unmount()
      }
    }
  })
}
