// Cross-surface coverage of the locker: every slot tab and screen at level 1,
// level 12 and for a custom role, try-on of locked items, the character card's
// level, the desktop card / tiles / detail line, the Goals screen, crew-card
// levels and +XP, unique Button keys, and an empty or garbled progress store.
import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

import { UNLOCKS } from '../hooks/unlocks'
import { ALL_ITEMS, itemsFor } from '../hooks/wardrobe/index'
import type { Slot } from '../hooks/wardrobe/canvas'
import { SLOT_TABS, TAB_LABELS, goalsData, sortedItems } from '../hooks/dressing-room'
import { DEFAULT_STYLES } from '../hooks/roles'
import { agentXpPreview, itemAvailable, normalizeProgress, xpForLevel } from '../hooks/xp'
import { held, put, putAsMod } from './sealed'

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
type Surface = (typeof SURFACES)[number]
const HAS_SVG: Record<Surface, boolean> = { terminal: false, desktop: true, vscode: true, mobile: true }

const paneProps = {
  title: 'Agent Crew',
  isFocused: false,
  bodyColumns: 80,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 1000 },
  view: {},
} as const

const pane = (requestId: string, surface: Surface) =>
  ({ plugin: 'agent-crew', component: 'Pane', requestId, surface, props: paneProps }) as never
const band = (surface: Surface) => ({ plugin: 'agent-crew', component: 'AbovePrompt', surface, props: {} }) as never

type Found = { type: string; key: string | undefined; props: Record<string, unknown>; text: string; children: unknown[] }
type Query = { type?: string; key?: string; text?: string | RegExp }
type UI = {
  find: (q: Query) => Promise<Found | undefined>
  findAll: (q: Query) => Promise<Found[]>
  press: (t: { key: string }) => Promise<unknown>
  select: (t: { key: string; value: string }) => Promise<unknown>
  drawn: () => Promise<unknown>
  unmount: () => Promise<void>
}

function info(over: Partial<AgentInfo>): AgentInfo {
  return {
    id: 'a1',
    description: 'Find auth handlers',
    type: 'Explore',
    status: 'running',
    kind: 'local_agent',
    taskStatus: 'running',
    label: 'Find auth handlers',
    startTime: 0,
    cwd: '/',
    tokenCount: 0,
    tokenSamples: [],
    hasRow: true,
    ...over,
  }
}

type World = { stored: Record<string, unknown>; toasts: string[]; agents: AgentInfo[] }

// The kit's Engine has no $.store: a versioned in-memory one stands in. Every
// stand-in is registered before the first `$` call. Spawns get ids s1, s2, ...
// and show up in agent.list as running agents of the spawned type.
function engine(on: On, entries?: Record<string, unknown>): World {
  const world: World = { stored: { ...entries }, toasts: [], agents: [] }
  const versions: Record<string, number> = {}
  for (const key of Object.keys(world.stored)) versions[key] = 1
  let spawned = 0
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) =>
    e.isVersioned ? ({ value: held(world.stored, e.key), version: versions[e.key] ?? 0 }) as never : { value: held(world.stored, e.key) },
  )
  on('store.set', (_, e) => {
    const version = versions[e.key] ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
    put(world.stored, e.key, e.value)
    versions[e.key] = version + 1

    return { value: { isSet: true, version: version + 1 } }
  })
  on('store.keys', () => ({ value: Object.keys(world.stored) }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', ($, e, next) => {
    world.toasts.push((e as { text: string }).text)

    return next(e)
  })
  on('ui.copy', () => ({ value: { isCopied: true } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', (_, e) => {
    spawned += 1
    const id = `s${spawned}`
    const ev = e as unknown as { subagentType: string; description: string }
    world.agents.push(info({ id, type: ev.subagentType, description: ev.description, label: ev.description }))

    return { model: 'claude-haiku-5-5', agentId: id }
  })
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: world.agents }))

  return world
}

const start = (surface: Surface) => ({ cwd: '/', surface, isInteractive: true }) as const
const turnEnd = (agentId: string) => ({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId }) as never
/** A Button's label (card Buttons on Svg surfaces), or its text where it has none. */
const labelOf = (b: Found | undefined): string => (b ? String(b.props.label ?? b.text) : '')

/** The crew pane's critter drawings (not its level badges or XP bar). */
const critters = async (ui: UI): Promise<Found[]> => (await ui.findAll({ type: 'Svg' })).filter(s => /critter/.test(String(s.props.alt)))

/** Every Button key in the drawn tree (walking FoundElement children), and the same from findAll. */
async function expectUniqueButtonKeys(ui: UI, where: string): Promise<void> {
  const walked: string[] = []
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    const el = node as Found
    if (el.type === 'Button' && el.key !== undefined) walked.push(el.key)
    for (const child of el.children ?? []) walk(child)
  }
  const root = await ui.find({})
  walk(root)
  const all = (await ui.findAll({ type: 'Button' })).map(b => b.key ?? '<no key>')
  const dupes = (keys: string[]) => keys.filter((k, i) => keys.indexOf(k) !== i)
  expect({ where, dupes: dupes(all) }).toEqual({ where, dupes: [] })
  expect({ where, dupes: dupes(walked) }).toEqual({ where, dupes: [] })
  expect(all.includes('<no key>')).toBe(false)
}


async function spawnAs($: any, w: World, type: string): Promise<string> {
  await $.agent.spawn({ prompt: 'x', description: `job as ${type}`, subagentType: type } as never)
  const id = w.agents[w.agents.length - 1]!.id
  await $.turn.complete(turnEnd(id))

  return id
}

const TAB_LABEL = (tab: string): string => TAB_LABELS[tab as keyof typeof TAB_LABELS]
const SCREEN_IDS = ['role', 'goals', 'presets'] as const
const ALL_TABS = [...SLOT_TABS, ...SCREEN_IDS]

/** Opens a slot tab (its Button) or a screen (the header's Button, then the screen's Back is drawn). */
async function visit(ui: UI, tab: string): Promise<void> {
  if ((SLOT_TABS as string[]).includes(tab)) {
    if (await ui.find({ type: 'Button', key: 'back' })) await ui.press({ key: 'back' })
    await ui.press({ key: `tab-${tab}` })
    expect(labelOf(await ui.find({ type: 'Button', key: `tab-${tab}` }))).toContain(`▸ ${TAB_LABEL(tab)}`)
  } else {
    if (await ui.find({ type: 'Button', key: 'back' })) await ui.press({ key: 'back' })
    await ui.press({ key: `screen-${tab}` })
    expect(await ui.find({ type: 'Button', key: 'back' })).toBeTruthy()
  }
}
const CUSTOM = { Scribe: { label: 'Scribe', hat: 'pith', color: '#8844CC', names: ['Quill'] } }

const progressAt = (role: string, level: number) => ({
  awards: { seed: { role, xp: xpForLevel(level), at: 1, why: [] } },
  firsts: [],
  streak: { day: '', count: 0 },
})

const SCENARIOS: { name: string; role: string; entries: () => Record<string, unknown> }[] = [
  { name: 'level 1', role: 'Explore', entries: () => ({}) },
  { name: 'level 12', role: 'Explore', entries: () => ({ progress: progressAt('Explore', 12) }) },
  { name: 'custom role', role: 'Scribe', entries: () => ({ styles: CUSTOM, progress: progressAt('Scribe', 3) }) },
]

const textsOf = async (ui: UI): Promise<string> => (await ui.findAll({ type: 'Text' })).map(t => t.text).join('\n')
const savedStyles = (w: World): string => JSON.stringify(w.stored.styles ?? null)

for (const surface of SURFACES) {
  for (const sc of SCENARIOS) {
    test(`locker: every tab renders for ${sc.name} with unique keys, and try-on of locked items never saves, on ${surface}`, async ($, on) => {
      const w = engine(on, sc.entries())
      await $.session.start(start(surface))
      const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
      await ui.select({ key: 'role', value: sc.role })
      const ctx = { progress: normalizeProgress(w.stored.progress), unlocked: (w.stored.unlocks ?? []) as string[] }
      for (const tab of ALL_TABS) {
        await visit(ui, tab)
        await ui.drawn()
        await expectUniqueButtonKeys(ui, `${sc.name}/${tab}`)
        if (!HAS_SVG[surface]) expect(await ui.find({ type: 'Svg' })).toBe(undefined)
        if (!SLOT_TABS.includes(tab as Slot)) continue
        const before = savedStyles(w)
        const locked = itemsFor(tab as Slot).filter(i => !itemAvailable(i.id, sc.role, ctx))
        // Locked items are mixed in by tier, a page at a time: try on the ones drawn.
        const drawn = new Set((await ui.findAll({ type: 'Button' })).map(b => b.key))
        for (const item of locked.filter(i => drawn.has(`tile-${i.id}`)).slice(0, 6)) {
          await ui.press({ key: `tile-${item.id}` })
          await ui.drawn()
          expect(savedStyles(w)).toBe(before)
        }
        if (locked.length > 0) await expectUniqueButtonKeys(ui, `${sc.name}/${tab}/tryon`)
      }
      await ui.unmount()
    })
  }

  test(`locker: the character card shows the level (no XP bar) on ${surface}`, async ($, on) => {
    engine(on, { progress: progressAt('Explore', 12) })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
    if (surface === 'terminal') {
      expect(await ui.find({ type: 'Svg' })).toBe(undefined)
      const t = await textsOf(ui)
      expect(t).toMatch(/Lv 12 /)
      expect(t).not.toMatch(/[█░]{10}/)
    } else {
      const svgs = await ui.findAll({ type: 'Svg' })
      expect(svgs.some(s => /level 12 /.test(String(s.props.alt)))).toBe(true)
      expect(svgs.some(s => s.props.alt === 'Level 12')).toBe(true)
      expect(svgs.every(s => String(s.props.alt ?? '') !== '')).toBe(true)
    }
    // The role menu names the level too.
    expect(labelOf(await ui.find({ type: 'Select', key: 'role' })) + JSON.stringify((await ui.find({ type: 'Select', key: 'role' }))?.props.options)).toMatch(/Explorer · Lv 12/)
    await ui.unmount()
  })

  if (surface !== 'terminal') {
    test(`locker: card, detail line and tiles with alt text on ${surface}`, async ($, on) => {
      engine(on)
      await $.session.start(start(surface))
      const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
      await ui.press({ key: 'tab-hat' })
      const svgs = await ui.findAll({ type: 'Svg' })
      expect(svgs.some(s => /level 1 /.test(String(s.props.alt)) && /wearing/.test(String(s.props.alt)))).toBe(true)
      expect(await ui.find({ type: 'Text', text: / · (Common|Rare|Epic|Legendary)/ })).toBeTruthy()
      // Picture tiles on the desktop; VS Code and the phones draw a card's label alone, so there they are labelled Buttons.
      for (const item of sortedItems('hat').slice(0, 5)) {
        if (surface === 'desktop') expect(svgs.some(s => s.props.alt === item.label)).toBe(true)
        expect(labelOf(await ui.find({ type: 'Button', key: `tile-${item.id}` }))).toContain(item.label)
      }
      for (const s of svgs) expect(String(s.props.alt ?? '').length).toBeGreaterThan(0)
      await ui.unmount()
    })
  }

  test(`locker: the Goals screen shows the crew level; its data holds the collection and every legendary milestone, on ${surface}`, async ($, on) => {
    const w = engine(on, { progress: progressAt('Explore', 6) })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
    await ui.press({ key: 'screen-goals' })
    // The terminal says it in text; the Svg surfaces in the crew hero's art and its alt text.
    const t = `${await textsOf(ui)}\n${(await ui.findAll({ type: 'Svg' })).map(s => String(s.props.alt ?? '')).join('\n')}`
    expect(t).toMatch(/Crew level \d+/)
    expect(w.stored.styles).toBe(undefined)
    await ui.press({ key: 'back' })
    expect(await ui.find({ type: 'Button', key: 'tab-hat' })).toBeTruthy()
    await ui.unmount()

    const data = goalsData({ ctx: { progress: normalizeProgress(w.stored.progress), unlocked: [] }, styles: DEFAULT_STYLES, xpRole: 'Explore', now: 10_000, modded: undefined })
    expect(data.crew.totalItems).toBe(ALL_ITEMS.length)
    expect(data.crew.collected).toBeGreaterThan(0)
    expect(data.crew.level).toBeGreaterThan(1)
    const labels = data.milestones.map(m => m.label)
    for (const id of Object.keys(UNLOCKS)) expect({ id, found: labels.includes(UNLOCKS[id as keyof typeof UNLOCKS].label) }).toEqual({ id, found: true })
  })

  test(`crew cards show the level and +N XP after finishing on ${surface}`, async ($, on) => {
    const w = engine(on, { progress: progressAt('Explore', 6) })
    await $.session.start(start(surface))
    const id = await spawnAs($, w, 'Explore')
    w.agents = w.agents.map(a =>
      a.id === id
        ? { ...a, status: 'completed', taskStatus: 'completed', usage: [{ input_tokens: 30_000, output_tokens: 6_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }] }
        : a,
    ) as AgentInfo[]
    await $.turn.complete(turnEnd(id))
    const xp = agentXpPreview({ status: 'completed', tokensIn: 30_000, tokensOut: 6_000 })
    for (const view of [undefined, 'compact'] as const) {
      const ui = (await $.ui.mount(pane('agent-crew', surface))) as unknown as UI
      if (view) await ui.press({ key: 'compact' })
      expect(await ui.find({ type: 'Text', text: `+${xp} XP` })).toBeTruthy()
      // Full cards carry a badge on Svg surfaces; the compact rows say 'Lv N' in text.
      if (!HAS_SVG[surface] || view) expect(await ui.find({ type: 'Text', text: /Lv \d+/ })).toBeTruthy()
      else expect((await ui.findAll({ type: 'Svg' })).some(s => /^Level \d+$/.test(String(s.props.alt)))).toBe(true)
      await expectUniqueButtonKeys(ui, `crew/${view ?? 'full'}`)
      await ui.unmount()
    }
  })

  for (const [n, progress] of [undefined, 'nope', 42, null, [], { awards: 'x', firsts: 3, streak: 'y' }, { awards: { a: { role: 5, xp: -1 }, b: null }, firsts: [1, 'role:Plan'], streak: { day: 'bad', count: -2 } }].entries()) {
    test(`locker: an empty store and garbage progress #${n} both render on ${surface}`, async ($, on) => {
      engine(on, progress === undefined ? {} : { progress })
      await $.session.start(start(surface))
      const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
      for (const tab of ['hat', 'role', 'goals', 'presets']) {
        await visit(ui, tab)
        await ui.drawn()
      }
      await ui.unmount()
      const crew = (await $.ui.mount(pane('agent-crew', surface))) as unknown as UI
      await crew.drawn()
      await crew.unmount()
    })
  }
}
