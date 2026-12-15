// The Goals screen: a game's progress page. On the desktop: the crew hero
// (level emblem, XP ring, stats), showcase cards for the closest unlocks, a
// trophy shelf of the legendary milestones (earned first, paged) and XP by
// role; when the pane can't hold it all, a switcher between views. In the
// terminal: the same in lines of text. It never scrolls (tests/fit.test.tsx
// checks the rows at many sizes); these check what it shows and how it moves.
import { expect, mock, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'
import type { On } from 'claude-code'

import { GOALS_VIEWS, SIZES, goalsData, planGoals, planGoalsText } from '../hooks/dressing-room'
import { groupDigits } from '../hooks/goals-art'
import { DEFAULT_STYLES } from '../hooks/roles'
import { UNLOCKS } from '../hooks/unlocks'
import { normalizeProgress, xpForLevel } from '../hooks/xp'
import { held, put, putAsMod } from './sealed'

type Surface = 'terminal' | 'desktop' | 'vscode' | 'mobile'
type Found = { type: string; key: string | undefined; props: Record<string, unknown>; text: string }
type Query = { type?: string; key?: string; text?: string | RegExp }
type UI = {
  find: (q: Query) => Promise<Found | undefined>
  findAll: (q: Query) => Promise<Found[]>
  press: (t: { key: string }) => Promise<unknown>
  drawn: () => Promise<unknown>
  unmount: () => Promise<void>
}

const ROOM = 'agent-crew-style'
const pane = (surface: Surface, columns: number, rows: number) =>
  ({
    plugin: 'agent-crew',
    component: 'Pane',
    requestId: ROOM,
    surface,
    props: { title: 'Agent Crew · Dressing room', isFocused: false, bodyColumns: columns, placement: 'dock', scroll: { offset: 0, bodyRows: rows }, view: {} },
  }) as never
const EARNED = ['runs-25', 'night-owl', 'first-opus']

function engine(on: On): { stored: Record<string, unknown> } {
  const world = { stored: {} as Record<string, unknown> }
  putAsMod(world.stored, 'progress', {
    awards: {
      a: { role: 'Explore', xp: xpForLevel(7) + 200, at: 1, why: [] },
      b: { role: 'Plan', xp: xpForLevel(4), at: 1, why: [] },
      c: { role: 'general-purpose', xp: xpForLevel(3), at: 1, why: [] },
      d: { role: 'reviewer', xp: xpForLevel(2), at: 1, why: [] },
    },
    firsts: [],
    streak: { day: '', count: 0 },
  })
  putAsMod(world.stored, 'unlocks', EARNED)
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
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] }))

  return world
}
const start = (surface: Surface) => ({ cwd: '/', surface, isInteractive: true }) as const

/** The Goals screen at a size: opened in a roomy pane (the screen is kept), then mounted at `columns`×`rows`. */
async function goals($: Parameters<TestBody>[0], surface: Surface, columns: number, rows: number): Promise<UI> {
  const big = (await $.ui.mount(pane(surface, 140, 80))) as unknown as UI
  await big.press({ key: 'screen-goals' })
  await big.unmount()

  return (await $.ui.mount(pane(surface, columns, rows))) as unknown as UI
}
const alts = async (ui: UI): Promise<string[]> => (await ui.findAll({ type: 'Svg' })).map(s => String(s.props.alt ?? ''))
const trophyAlts = async (ui: UI): Promise<string[]> => (await alts(ui)).filter(a => Object.values(UNLOCKS).some(u => a.startsWith(`${u.label}: `)))
const keys = async (ui: UI): Promise<string[]> => (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '')
/** The data the screen is drawn from, for the seeded crew. */
const seededData = (w: { stored: Record<string, unknown> }) =>
  goalsData({ ctx: { progress: normalizeProgress(w.stored.progress), unlocked: EARNED }, styles: DEFAULT_STYLES, xpRole: 'Explore', now: 10_000 })

test('a roomy desktop pane shows it all at once: the hero, the next unlocks, the trophy shelf and XP by role', async ($, on) => {
  const w = engine(on)
  await $.session.start(start('desktop'))
  const ui = await goals($, 'desktop', 140, 60)
  const data = seededData(w)
  const a = await alts(ui)
  // The hero: the crew level, its rank, the XP and the collection.
  const hero = a.find(x => x.startsWith('Crew level '))
  expect(hero).toMatch(new RegExp(`^Crew level ${data.crew.level}, \\w+: ${groupDigits(data.crew.into)} / ${groupDigits(data.crew.needed)} XP`))
  expect(hero).toContain(`Milestones ${EARNED.length} / ${Object.keys(UNLOCKS).length}`)
  expect(hero).toContain(`Collected ${data.crew.collected} / ${data.crew.totalItems}`)
  // Showcase cards, the closest first, the first one marked.
  const cards = a.filter(x => /^Next (up|unlock): /.test(x))
  expect(cards.length).toBeGreaterThanOrEqual(2)
  expect(cards[0]).toMatch(new RegExp(`^Next up: ${data.closest[0]!.label}, `))
  expect(cards.slice(1).every(x => x.startsWith('Next unlock: '))).toBe(true)
  // Every milestone on the shelf, the earned ones first.
  const trophies = await trophyAlts(ui)
  expect(trophies.length).toBe(Object.keys(UNLOCKS).length)
  expect(trophies.slice(0, EARNED.length).every(x => /: earned\./.test(x))).toBe(true)
  expect(trophies.slice(EARNED.length).some(x => /: earned\./.test(x))).toBe(false)
  expect(await ui.find({ type: 'Text', text: /^MILESTONES/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^NEXT UNLOCKS/ })).toBeTruthy()
  // XP by role: the most played as level chips.
  expect(a.filter(x => / level \d+, \w+/.test(x) && !x.startsWith('Crew level')).length).toBe(4)
  expect(a.some(x => /^Explorer: level \d+, \w+ \(the role being dressed\)$/.test(x))).toBe(true)
  // Nothing to switch between, nothing to page.
  expect((await keys(ui)).some(k => k.startsWith('goals-view-') || k.startsWith('trophies-'))).toBe(false)
  expect(w.stored.styles).toBe(undefined)
  await ui.unmount()
})

test('a smaller desktop pane switches between Crew, Unlocks and Trophies, and keeps the view', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = await goals($, 'desktop', 80, 30)
  expect((await keys(ui)).filter(k => k.startsWith('goals-view-'))).toEqual(GOALS_VIEWS.map(v => `goals-view-${v}`))
  // Unlocks first (what the screen is for): the cards, no hero, no trophies.
  expect((await alts(ui)).some(x => x.startsWith('Next up: '))).toBe(true)
  expect((await alts(ui)).some(x => x.startsWith('Crew level '))).toBe(false)
  expect(await trophyAlts(ui)).toEqual([])
  await ui.press({ key: 'goals-view-crew' })
  expect((await alts(ui)).some(x => x.startsWith('Crew level '))).toBe(true)
  expect((await alts(ui)).some(x => x.startsWith('Next up: '))).toBe(false)
  await ui.press({ key: 'goals-view-trophies' })
  expect((await trophyAlts(ui)).length).toBeGreaterThan(0)
  expect((await ui.find({ type: 'Button', key: 'goals-view-trophies' }))?.props.label).toBe(`Trophies ${EARNED.length}/${Object.keys(UNLOCKS).length}`)
  await ui.unmount()

  // Drawn again: the same view.
  const again = (await $.ui.mount(pane('desktop', 80, 30))) as unknown as UI
  expect((await trophyAlts(again)).length).toBeGreaterThan(0)
  // Back is the locker; Goals again opens on the view it was on.
  await again.press({ key: 'back' })
  expect(await again.find({ type: 'Button', key: 'tab-hat' })).toBeTruthy()
  await again.press({ key: 'screen-goals' })
  expect((await trophyAlts(again)).length).toBeGreaterThan(0)
  await again.unmount()
})

test('a wide but short desktop pane keeps the crew left and switches the right side', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = await goals($, 'desktop', 120, 28)
  expect((await keys(ui)).filter(k => k.startsWith('goals-view-'))).toEqual(['goals-view-unlocks', 'goals-view-trophies'])
  expect((await alts(ui)).some(x => x.startsWith('Crew level '))).toBe(true)
  expect((await alts(ui)).some(x => x.startsWith('Next up: '))).toBe(true)
  await ui.press({ key: 'goals-view-trophies' })
  expect((await alts(ui)).some(x => x.startsWith('Crew level '))).toBe(true)
  expect((await trophyAlts(ui)).length).toBeGreaterThan(0)
  await ui.unmount()
})

test('the trophy shelf pages: ◀ on the first page does nothing, ▶ turns, the last page stops', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = await goals($, 'desktop', 140, 34)
  const dots = async (): Promise<string> => (await alts(ui)).find(x => /^Page \d+ of \d+$/.test(x)) ?? ''
  const first = await dots()
  expect(first).toMatch(/^Page 1 of [2-9]$/)
  const count = Number(first.split(' of ')[1])
  const page1 = await trophyAlts(ui)
  await ui.press({ key: 'trophies-prev' })
  expect(await dots()).toBe(first)
  await ui.press({ key: 'trophies-next' })
  expect(await dots()).toBe(`Page 2 of ${count}`)
  const page2 = await trophyAlts(ui)
  expect(page2.some(x => page1.includes(x))).toBe(false)
  const seen = new Set([...page1, ...page2])
  for (let n = 2; n < count + 2; n++) {
    await ui.press({ key: 'trophies-next' })
    for (const x of await trophyAlts(ui)) seen.add(x)
  }
  expect(await dots()).toBe(`Page ${count} of ${count}`)
  // Every milestone is on one page or another.
  expect(seen.size).toBe(Object.keys(UNLOCKS).length)
  await ui.unmount()
})

test('the terminal draws the Goals screen in text, fits 80×24, and pages the shelf when short', async ($, on) => {
  const w = engine(on)
  await $.session.start(start('terminal'))
  const ui = await goals($, 'terminal', 80, 24)
  const data = seededData(w)
  expect(await ui.find({ type: 'Svg' })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: new RegExp(`^⭐ Crew level ${data.crew.level} · \\w+$`) })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: new RegExp(`${groupDigits(data.crew.into)} / ${groupDigits(data.crew.needed)} XP`) })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: new RegExp(`Collected ${data.crew.collected} / ${data.crew.totalItems}`) })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'NEXT UNLOCKS' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: new RegExp(`^▸ \\S+ ${data.closest[0]!.label} · `) })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^MILESTONES 3 \/ 17/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^🏆 / })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^XP BY ROLE · Explorer Lv \d+/ })).toBeTruthy()
  await ui.unmount()

  // Short: the shelf shows fewer lines and pages the rest.
  const short = (await $.ui.mount(pane('terminal', 52, 16))) as unknown as UI
  const pageText = async (): Promise<string> => (await short.find({ type: 'Text', text: /^\d+ \/ \d+$/ }))?.text ?? ''
  expect(await pageText()).toMatch(/^1 \/ [2-9]$/)
  const before = (await short.findAll({ type: 'Text' })).map(t => t.text).join('\n')
  await short.press({ key: 'trophies-next' })
  expect(await pageText()).toMatch(/^2 \/ /)
  expect((await short.findAll({ type: 'Text' })).map(t => t.text).join('\n')).not.toBe(before)
  await short.unmount()
})

test('too short for even the smallest layout: the "taller" hint, on the desktop and in the terminal', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const desk = await goals($, 'desktop', 100, 14)
  expect(await desk.find({ type: 'Text', text: 'Make the pane a bit taller' })).toBeTruthy()
  await desk.unmount()
  const term = (await $.ui.mount(pane('terminal', 80, 6))) as unknown as UI
  expect(await term.find({ type: 'Text', text: 'Make the pane a bit taller' })).toBeTruthy()
  await term.unmount()
})

// ---------------------------------------------------------------- the plans

const DATA = () =>
  goalsData({
    ctx: { progress: normalizeProgress({ awards: { a: { role: 'Explore', xp: xpForLevel(7), at: 1, why: [] } }, firsts: [], streak: { day: '', count: 0 } }), unlocked: EARNED },
    styles: DEFAULT_STYLES,
    xpRole: 'Explore',
    now: 10_000,
  })

test('planGoals picks the richest layout that fits, and gives up below the smallest', () => {
  const data = DATA()
  const big = planGoals('cards', 136, 53, data)!
  expect({ isTwo: big.isTwo, tabs: big.tabs, hero: big.hero }).toEqual({ isTwo: true, tabs: [], hero: 'tall' })
  expect(big.cards).toBe(3)
  // Fewer rows: the right side switches; fewer columns: one column of three views.
  expect(planGoals('cards', 116, 21, data)?.tabs).toEqual(['unlocks', 'trophies'])
  const narrow = planGoals('cards', 76, 23, data)!
  expect({ isTwo: narrow.isTwo, tabs: narrow.tabs }).toEqual({ isTwo: false, tabs: [...GOALS_VIEWS] })
  // More rows never give a poorer plan: the shelf rows only grow.
  let shelf = 0
  for (let rows = 24; rows <= 60; rows++) {
    const p = planGoals('cards', 136, rows, data)!
    if (p.tabs.length === 0) {
      expect(p.shelfRows).toBeGreaterThanOrEqual(shelf)
      shelf = p.shelfRows
    }
  }
  expect(planGoals('cards', 96, 6, data)).toBe(undefined)
  expect(planGoals('text', 96, 60, data)).toBe(undefined)
  // VS Code's taller buttons still plan.
  expect(planGoals('list', 98, 40, data)).toBeTruthy()
  expect(SIZES.list.chip).toBeGreaterThan(SIZES.cards.chip)
})

test('planGoalsText fills the rows it is given and drops extras before giving up', () => {
  const data = DATA()
  const roomy = planGoalsText(80, 40, data)!
  expect(roomy).toMatchObject({ gap: 1, heroLines: 3, unlockLines: 3, isRoles: true })
  // Every milestone on one of the lines.
  expect(roomy.lines.flat().sort((a, b) => a - b)).toEqual(Object.keys(UNLOCKS).map((_, i) => i))
  const tight = planGoalsText(80, 8, data)!
  expect(tight.shelfLines).toBeGreaterThanOrEqual(1)
  expect(tight.heroLines + 1 + tight.unlockLines + (tight.isTip ? 1 : 0) + 1 + tight.shelfLines + (tight.isRoles ? 1 : 0) + tight.gap * (tight.isRoles ? 3 : 2)).toBeLessThanOrEqual(8)
  expect(planGoalsText(80, 5, data)).toBe(undefined)
})

// ---------------------------------------------------------------- review fixes

/** Two roles at the same level: both are near the same rare items. */
const twinData = () =>
  goalsData({
    ctx: {
      progress: normalizeProgress({
        awards: { a: { role: 'Plan', xp: xpForLevel(4), at: 1, why: [] }, b: { role: 'general-purpose', xp: xpForLevel(4), at: 1, why: [] } },
        firsts: [],
        streak: { day: '', count: 0 },
      }),
      unlocked: [],
    },
    styles: DEFAULT_STYLES,
    xpRole: 'Explore',
    now: 10_000,
  })

test('an item two roles are near shows once among the closest unlocks', () => {
  const data = twinData()
  const ids = data.closest.map(u => u.itemId)
  expect(ids.length).toBeGreaterThan(1)
  expect(new Set(ids).size).toBe(ids.length)
})

test('XP by role leaves out roles never played, but keeps the one being dressed', () => {
  const data = twinData()
  expect(data.roles.map(r => r.role).sort()).toEqual(['Explore', 'Plan', 'general-purpose'])
  expect(data.roles.find(r => r.role === 'Explore')?.isHere).toBe(true)
})

test('the Goals screen says how XP is earned where it fits, and that nothing is close for a new crew', () => {
  const fresh = goalsData({
    ctx: { progress: normalizeProgress({ awards: {}, firsts: [], streak: { day: '', count: 0 } }), unlocked: [] },
    styles: DEFAULT_STYLES,
    xpRole: 'Explore',
    now: 10_000,
  })
  expect(fresh.isNothingClose).toBe(true)
  expect(planGoals('cards', 136, 60, fresh)?.isTip).toBe(true)
  expect(planGoalsText(80, 40, fresh)?.isTip).toBe(true)
  // The line never costs anything else: with it or without, the same layout.
  const data = DATA()
  const shape = (p: ReturnType<typeof planGoals>) => (p ? JSON.stringify({ ...p, isTip: false }) : 'none')
  for (const columns of [60, 80, 100, 136]) {
    for (let rows = 8; rows <= 60; rows++) {
      expect({ columns, rows, same: shape(planGoals('cards', columns, rows, data)) === shape(planGoals('cards', columns, rows, { ...data, howToEarn: '' })) }).toEqual({ columns, rows, same: true })
    }
  }
})

test('drawn: the tip line, one card per item, and trophies at their design width', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = await goals($, 'desktop', 140, 60)
  expect(await ui.find({ type: 'Text', text: /^How to earn XP: / })).toBeTruthy()
  // Each card a different item (an item two roles are near shows once).
  const cards = (await alts(ui)).filter(x => /^Next (up|unlock): /.test(x)).map(x => x.replace(/^Next (up|unlock): /, '').split(',')[0])
  expect(cards.length).toBeGreaterThan(0)
  expect(new Set(cards).size).toBe(cards.length)
  const trophies = (await trophyAlts(ui)).length
  expect(trophies).toBeGreaterThan(0)
  const widths = (await ui.findAll({ type: 'Svg' })).filter(s => Object.values(UNLOCKS).some(u => String(s.props.alt).startsWith(`${u.label}: `))).map(s => s.props.width)
  expect(widths.every(w => w === 84)).toBe(true)
  await ui.unmount()
})

test('a wide but very short desktop pane keeps the crew and the next unlocks side by side with the small emblem', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = await goals($, 'desktop', 100, 24)
  const a = await alts(ui)
  expect(a.some(x => x.startsWith('Crew level '))).toBe(true)
  expect(a.some(x => x.startsWith('Next up: '))).toBe(true)
  expect((await keys(ui)).includes('goals-view-crew')).toBe(false)
  await ui.unmount()
})

test('role chips sit in balanced rows (2 + 2, not 3 + 1)', async ($, on) => {
  engine(on)
  await $.session.start(start('desktop'))
  const ui = await goals($, 'desktop', 60, 40)
  if (await ui.find({ type: 'Button', key: 'goals-view-crew' })) await ui.press({ key: 'goals-view-crew' })
  const roles = (await alts(ui)).filter(x => /: level \d+, \w+/.test(x) && !x.startsWith('Crew level'))
  expect(roles.length).toBe(4)
  // Two rows of two, not three and one.
  type El = { type: string; props: Record<string, unknown>; children?: unknown[] }
  const rows: number[] = []
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    const el = node as El
    if (el.type === 'Box' && /^goals-roles-\d+$/.test(String(el.props.key))) rows.push((el.children ?? []).filter(Boolean).length)
    for (const c of el.children ?? []) walk(c)
  }
  walk(await ui.drawn())
  expect(rows).toEqual([2, 2])
  await ui.unmount()
})

for (const [surface, columns, rows] of [
  ['vscode', 56, 28],
  ['mobile', 56, 34],
  ['mobile', 44, 34],
] as const) {
  test(`the Goals switcher fits the width of a narrow ${surface} pane (${columns}×${rows})`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    const ui = await goals($, surface, columns, rows)
    expect(await ui.find({ type: 'Text', text: /Make the pane a bit/ })).toBe(undefined)
    await ui.press({ key: 'goals-view-trophies' })
    const inner = columns - 2
    // The switcher's own row: the tabs, and the pager when it sits beside them.
    const row = (node: unknown): unknown => {
      if (!node || typeof node !== 'object') return undefined
      const el = node as { type: string; props: Record<string, unknown>; children?: unknown[]; key?: string }
      if (el.type === 'Box' && (el.key === 'goals-switch' || el.props.key === 'goals-switch')) return el
      for (const c of el.children ?? []) {
        const f = row(c)
        if (f) return f
      }
      return undefined
    }
    const sw = row(await ui.drawn()) as { children?: unknown[] } | undefined
    expect(sw).toBeTruthy()
    const width = (node: unknown): number => {
      if (!node || typeof node !== 'object') return 0
      const el = node as { type: string; props: Record<string, unknown>; children?: unknown[] }
      if (el.type === 'Button') return [...String(el.props.label)].length + 4
      if (el.type === 'Svg') return Math.ceil(Number(el.props.width) / 7)
      if (el.type === 'Text') return 6
      const kids = (el.children ?? []).filter(Boolean)
      return kids.reduce<number>((n, c) => n + width(c), 0) + Math.max(0, kids.length - 1)
    }
    expect({ cells: width(sw), fits: width(sw) <= inner }).toEqual({ cells: width(sw), fits: true })
    await ui.unmount()
  })
}

test('the terminal: grouped XP digits, and a dot between a locked milestone and its detail', async ($, on) => {
  engine(on)
  await $.session.start(start('terminal'))
  const ui = await goals($, 'terminal', 120, 40)
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text)
  expect(texts.some(t => /\d{4}/.test(t) && / XP/.test(t))).toBe(false)
  expect(texts.some(t => /🔒 [^·]+ · (One-time|\d+ \/ \d+|\d+%)/.test(t))).toBe(true)
  await ui.unmount()
})

test('Goals opens on a phone-narrow pane, where the locker asks for a wider one', async ($, on) => {
  engine(on)
  await $.session.start(start('mobile'))
  const ui = (await $.ui.mount(pane('mobile', 48, 40))) as unknown as UI
  expect(await ui.find({ type: 'Text', text: 'Make the pane a bit wider' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /turn it sideways/ })).toBeTruthy()
  await ui.press({ key: 'screen-goals' })
  expect(await ui.find({ type: 'Button', key: 'back' })).toBeTruthy()
  expect((await alts(ui)).some(x => x.startsWith('Next up: '))).toBe(true)
  await ui.unmount()
})
