// Surface coverage for the dressing room and per-agent looks: every tab, role,
// theme filter and wardrobe item on every surface, Svg only where the surface
// has it, unique Button keys, and styles saved before the dressing room.
import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

import type { Hat, Look } from '../types'
import { lookEmoji } from '../hooks/art'
import { THEME_LABELS } from '../hooks/looks'
import { BUILTIN_ROLES, DEFAULT_STYLES } from '../hooks/roles'
import { UNLOCKS } from '../hooks/unlocks'
import { ALL_ITEMS, ITEM_BY_ID, SLOTS, itemsFor } from '../hooks/wardrobe/index'
import type { Slot } from '../hooks/wardrobe/canvas'
import { lookFromHat } from '../hooks/wardrobe/legacy'
import { SLOT_TABS, TAB_LABELS, sortedItems } from '../hooks/dressing-room'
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
const ALL_UNLOCKS = Object.keys(UNLOCKS)

/** An agent type that falls under each built-in role. */
const TYPE_FOR: Record<string, string> = {
  Explore: 'Explore',
  Plan: 'Plan',
  'general-purpose': 'general-purpose',
  reviewer: 'reviewer',
  researcher: 'researcher',
  other: 'statusline-setup',
}

async function spawnAs($: any, w: World, type: string, description = `job as ${type}`): Promise<string> {
  await $.agent.spawn({ prompt: 'x', description, subagentType: type } as never)
  const id = w.agents[w.agents.length - 1]!.id
  await $.turn.complete(turnEnd(id))

  return id
}

const TAB_LABEL = (tab: string): string => TAB_LABELS[tab as keyof typeof TAB_LABELS]
const SCREEN_IDS = ['role', 'goals', 'presets']
const ALL_TABS = [...SLOT_TABS, ...SCREEN_IDS]

/** Opens a slot tab (its Button), or a screen from the header; Back first when a screen is open. */
async function visit(ui: UI, tab: string): Promise<void> {
  if (await ui.find({ type: 'Button', key: 'back' })) await ui.press({ key: 'back' })
  if (SCREEN_IDS.includes(tab)) {
    await ui.press({ key: `screen-${tab}` })
    expect(await ui.find({ type: 'Button', key: 'back' })).toBeTruthy()
  } else {
    await ui.press({ key: `tab-${tab}` })
    expect(labelOf(await ui.find({ type: 'Button', key: `tab-${tab}` }))).toBe(`▸ ${TAB_LABEL(tab)}`)
  }
}

/** Every role far past level 10, so rare and epic items are open to all of them. */
const MAXED = {
  awards: Object.fromEntries(BUILTIN_ROLES.map(role => [`seed-${role}`, { role, xp: 100_000, at: 1, why: [] }])),
  firsts: [],
  streak: { day: '', count: 0 },
}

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

/** One item for every slot (the first of each), so every layer is drawn. */
const FULL_LOOK: Look = Object.fromEntries(SLOTS.map(slot => [slot, itemsFor(slot)[0]!.id])) as Look

for (const surface of SURFACES) {
  // One test per role: all of them in one test outruns the 5 s test limit.
  for (const role of [...BUILTIN_ROLES, 'code-critic'])
  test(`dressing room: every tab for ${role} mounts, with unique Button keys, on ${surface}`, async ($, on) => {
    const w = engine(on, { presets: { Fancy: FULL_LOOK }, unlocks: ALL_UNLOCKS })
    await $.session.start(start(surface))
    // An agent type with no style of its own shows up in the Role select too.
    await spawnAs($, w, 'code-critic')
    const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
    {
      await ui.select({ key: 'role', value: role })
      for (const tab of ALL_TABS) {
        await visit(ui, tab)
        await ui.drawn()
        await expectUniqueButtonKeys(ui, `${role}/${tab}`)
        if (tab === 'role') {
          // Mix-in picking (from the Role screen) draws the locker's tiles differently (no None tile).
          await ui.press({ key: 'mixin-mode' })
          await expectUniqueButtonKeys(ui, `${role}/${tab}/mixins`)
          expect(await ui.find({ type: 'Button', key: 'tile-hat-none' })).toBe(undefined)
          await ui.press({ key: 'mixin-mode' })
          expect(await ui.find({ type: 'Button', key: 'back' })).toBeTruthy()
        }
        if (tab === 'presets') expect(await ui.find({ type: 'Button', key: 'preset-apply-Fancy' })).toBeTruthy()
      }
      // The role menu is in the locker's header.
      await ui.press({ key: 'back' })
    }
    for (const m of ['waiting', 'done', 'failed', 'working']) {
      await ui.press({ key: `mood-${m}` })
      await ui.drawn()
    }
    await ui.unmount()
  })

  test(`dressing room: every theme filter on every slot tab on ${surface}`, async ($, on) => {
    engine(on, { unlocks: ALL_UNLOCKS })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
    for (const slot of SLOT_TABS) {
      await ui.press({ key: `tab-${slot}` })
      const items = itemsFor(slot)
      const themes = [...new Set(items.map(i => i.theme))]
      const select = await ui.find({ type: 'Select', key: 'theme' })
      const options = ((select?.props.options ?? []) as { value: string; label: string }[])
      const filters = options.map(o => o.value)
      if (themes.length > 1) expect([...filters].sort()).toEqual(['all', ...themes].sort())
      else expect(filters).toEqual([])
      for (const t of filters) {
        await ui.select({ key: 'theme', value: t })
        const now = await ui.find({ type: 'Select', key: 'theme' })
        expect(now?.props.value).toBe(t)
        expect(options.find(o => o.value === t)?.label).toBe(t === 'all' ? 'All themes' : THEME_LABELS[t as keyof typeof THEME_LABELS])
        // Tier order (common first), locked mixed in; the tall test pane holds every tile on one page.
        const tiles = (await ui.findAll({ type: 'Button' })).filter(b => b.key?.startsWith('tile-') && !b.key.endsWith('-none'))
        const ids = tiles.map(b => b.key!.slice(5))
        const want = sortedItems(slot).filter(i => t === 'all' || i.theme === t).map(i => i.id)
        expect(ids).toEqual(want)
        await expectUniqueButtonKeys(ui, `${slot}/${t}`)
      }
      if (filters.length > 0) await ui.select({ key: 'theme', value: 'all' })
    }
    await ui.unmount()
  })

  if (!HAS_SVG[surface]) {
    test(`no Svg anywhere, emoji and labels instead, on ${surface}`, async ($, on) => {
      const w = engine(on, { presets: { Fancy: FULL_LOOK }, unlocks: ALL_UNLOCKS })
      await $.session.start(start(surface))
      await spawnAs($, w, 'Explore')
      const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
      for (const tab of ALL_TABS) {
        await visit(ui, tab)
        expect(await ui.find({ type: 'Svg' })).toBe(undefined)
        if (!SLOT_TABS.includes(tab as Slot)) continue
        for (const item of itemsFor(tab as Slot)) {
          const text = (await ui.find({ type: 'Button', key: `tile-${item.id}` }))?.text ?? ''
          expect(text).toContain(item.emoji)
          expect(text).toContain(item.label)
        }
      }
      // The preview is the look's emoji.
      await ui.press({ key: 'back' })
      expect(await ui.find({ type: 'Text', text: new RegExp(`^${lookEmoji(lookFromHat('pith'))} `) })).toBeTruthy()
      await ui.unmount()

      const crew = (await $.ui.mount(pane('agent-crew', surface))) as unknown as UI
      expect(await crew.find({ type: 'Svg' })).toBe(undefined)
      await crew.press({ key: 'compact' })
      expect(await crew.find({ type: 'Svg' })).toBe(undefined)
      await crew.unmount()
    })
  } else {
    // The desktop draws picture tiles (card Buttons); VS Code and the phones draw a
    // card Button's label alone, so there the tiles are labelled Buttons.
    test(`Svg with alt text on every slot tab and screen, picture tiles on the desktop, on ${surface}`, async ($, on) => {
      engine(on, { presets: { Fancy: FULL_LOOK }, unlocks: ALL_UNLOCKS })
      await $.session.start(start(surface))
      const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
      for (const tab of ALL_TABS) {
        await visit(ui, tab)
        const svgs = await ui.findAll({ type: 'Svg' })
        expect(svgs.length).toBeGreaterThan(0)
        for (const s of svgs) {
          expect(String(s.props.alt ?? '').length).toBeGreaterThan(0)
          expect(String(s.props.source ?? '')).toMatch(/^<svg/)
        }
        if (!SLOT_TABS.includes(tab as Slot)) continue
        const alts = svgs.map(s => s.props.alt)
        for (const item of itemsFor(tab as Slot)) {
          if (surface === 'desktop') expect(alts).toContain(item.label)
          const tile = await ui.find({ type: 'Button', key: `tile-${item.id}` })
          expect(labelOf(tile)).toContain(item.label)
        }
      }
      await ui.unmount()
    })
  }

  // In batches, each with a redraw of the whole room (a pane with no rows given draws every block) and of the crew.
  const WEAR_BATCH = 50
  for (let from = 0; from < ALL_ITEMS.length; from += WEAR_BATCH)
  test(`every wardrobe item can be worn and the crew card still renders on ${surface} (items ${from + 1}-${Math.min(ALL_ITEMS.length, from + WEAR_BATCH)})`, { timeoutMs: 20_000 }, async ($, on) => {
    const w = engine(on, { unlocks: ALL_UNLOCKS, progress: MAXED })
    await $.session.start(start(surface))
    const ids: Record<string, string> = {}
    for (const role of BUILTIN_ROLES) ids[role] = await spawnAs($, w, TYPE_FOR[role]!)
    const crew = (await $.ui.mount(pane('agent-crew', surface))) as unknown as UI
    const ui = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
    let tab = ''
    for (const [i, item] of ALL_ITEMS.slice(from, from + WEAR_BATCH).entries()) {
      const role = BUILTIN_ROLES[(from + i) % BUILTIN_ROLES.length]!
      await ui.select({ key: 'role', value: role })
      if (tab !== item.slot) {
        await ui.press({ key: `tab-${item.slot}` })
        tab = item.slot
      }
      await ui.press({ key: `tile-${item.id}` })
      await ui.press({ key: 'save' })
      // Wearing what the role already wears writes nothing: fall back to the default look.
      const styles = (w.stored.styles ?? {}) as Record<string, { look?: Look }>
      const look = styles[role]?.look ?? DEFAULT_STYLES[role]!.look!
      expect({ item: item.id, worn: look[item.slot as keyof Look] }).toEqual({ item: item.id, worn: item.id })
      expect(await crew.find({ key: `card-${ids[role]}` })).toBeTruthy()
      if (!HAS_SVG[surface]) expect(await crew.find({ type: 'Svg' })).toBe(undefined)
      await crew.drawn()
    }
    // A fresh agent of each role, spawned now, draws its card too.
    for (const role of BUILTIN_ROLES) {
      const id = await spawnAs($, w, TYPE_FOR[role]!, `late ${role}`)
      expect(await crew.find({ key: `card-${id}` })).toBeTruthy()
    }
    expect(w.toasts.filter(t => t.startsWith('🔒'))).toEqual([])
    await ui.unmount()
    await crew.unmount()
  })

  test(`a fully dressed look renders on cards, compact rows, history and the band on ${surface}`, async ($, on) => {
    const style = { label: 'Explorer', hat: 'pith', look: FULL_LOOK, color: '#3BA37A', names: ['Dressed Dot'], variety: false }
    const w = engine(on, { styles: { Explore: style }, unlocks: ALL_UNLOCKS })
    await $.session.start(start(surface))
    const running = await spawnAs($, w, 'Explore', 'still going')
    const finished = await spawnAs($, w, 'Explore', 'all done')
    w.agents = w.agents.map(a => (a.id === finished ? { ...a, status: 'completed', taskStatus: 'completed' } : a)) as AgentInfo[]
    await $.turn.complete(turnEnd(finished))
    const emoji = lookEmoji(FULL_LOOK)

    const crew = (await $.ui.mount(pane('agent-crew', surface))) as unknown as UI
    expect(await crew.find({ key: `card-${running}` })).toBeTruthy()
    expect(await crew.find({ key: `card-${finished}` })).toBeTruthy()
    if (HAS_SVG[surface]) {
      expect((await critters(crew)).length).toBe(2)
    } else {
      expect(await crew.find({ type: 'Svg' })).toBe(undefined)
      expect((await crew.findAll({ type: 'Text', text: emoji })).filter(t => t.text === emoji).length).toBe(2)
    }
    await crew.press({ key: 'compact' })
    expect(await crew.find({ key: `row-${running}` })).toBeTruthy()
    expect(await crew.find({ key: `row-${finished}` })).toBeTruthy()
    if (HAS_SVG[surface]) expect((await critters(crew)).length).toBe(2)
    else expect(await crew.find({ type: 'Svg' })).toBe(undefined)
    await crew.unmount()

    const hist = (await $.ui.mount(pane('agent-crew-history', surface))) as unknown as UI
    expect(await hist.find({ key: `h-${finished}` })).toBeTruthy()
    // The Roles tab: the role's critter on Svg surfaces, its emoji in the terminal.
    await hist.press({ key: 'tab-roles' })
    if (HAS_SVG[surface]) expect((await hist.findAll({ type: 'Svg' })).some(s => /^Explorer: 1 run · /.test(String(s.props.alt)))).toBe(true)
    else expect(await hist.find({ type: 'Text', text: new RegExp(`^${emoji} Explorer · 1 run · `) })).toBeTruthy()
    await hist.unmount()

    const b = (await $.ui.mount(band(surface))) as unknown as UI
    expect(await b.find({ type: 'Text', text: new RegExp(`^${emoji} Dressed Dot \\d+%$`) }), 'band').toBeTruthy()
    expect(await b.find({ type: 'Text', text: 'Dressed Dot 2' })).toBe(undefined)
    await b.unmount()

    const room = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
    for (const slot of SLOT_TABS) {
      await room.press({ key: `tab-${slot}` })
      expect(labelOf(await room.find({ type: 'Button', key: `tile-${FULL_LOOK[slot as keyof Look]}` }))).toMatch(/✓ /)
    }
    await room.unmount()
  })

  test(`legacy styles (hat only, no look) render everywhere on ${surface}`, async ($, on) => {
    const hats: Hat[] = ['wizard', 'crown', 'none', 'party', 'wig', 'cap']
    const legacy: Record<string, unknown> = {}
    BUILTIN_ROLES.forEach((role, i) => {
      legacy[role] = { label: `Old ${role}`, hat: hats[i]!, color: '#3BA37A', names: [`Oldie ${i}`] }
    })
    const w = engine(on, { styles: legacy })
    await $.session.start(start(surface))
    const ids: string[] = []
    for (const role of BUILTIN_ROLES) ids.push(await spawnAs($, w, TYPE_FOR[role]!))
    // The last one finishes, so history has a row too.
    const doneId = ids[ids.length - 1]!
    w.agents = w.agents.map(a => (a.id === doneId ? { ...a, status: 'completed', taskStatus: 'completed' } : a)) as AgentInfo[]
    await $.turn.complete(turnEnd(doneId))

    const crew = (await $.ui.mount(pane('agent-crew', surface))) as unknown as UI
    for (const [i, id] of ids.entries()) {
      expect(await crew.find({ key: `card-${id}` })).toBeTruthy()
      expect(await crew.find({ type: 'Text', text: `Oldie ${i}` })).toBeTruthy()
    }
    if (HAS_SVG[surface]) expect((await critters(crew)).length).toBe(ids.length)
    else {
      expect(await crew.find({ type: 'Svg' })).toBe(undefined)
      expect(await crew.find({ type: 'Text', text: '🧙' })).toBeTruthy()
    }
    await crew.press({ key: 'compact' })
    for (const id of ids) expect(await crew.find({ key: `row-${id}` })).toBeTruthy()
    await crew.unmount()

    const hist = (await $.ui.mount(pane('agent-crew-history', surface))) as unknown as UI
    expect(await hist.find({ key: `h-${doneId}` })).toBeTruthy()
    await hist.press({ key: 'tab-roles' })
    if (HAS_SVG[surface]) expect((await hist.findAll({ type: 'Svg' })).some(s => /^Old other: 1 run · /.test(String(s.props.alt)))).toBe(true)
    else expect(await hist.find({ type: 'Text', text: new RegExp(`^${lookEmoji(lookFromHat('cap'))} Old other · 1 run · `) })).toBeTruthy()
    await hist.unmount()

    const b = (await $.ui.mount(band(surface))) as unknown as UI
    // Newest first, four at most: Plan (crown) is shown, the first Explorer is in "+1 more".
    expect(await b.find({ type: 'Text', text: new RegExp(`^${lookEmoji(lookFromHat('crown'))} Oldie 1 \\d+%$`) }), 'band').toBeTruthy()
    expect(await b.find({ type: 'Text', text: '+1 more' })).toBeTruthy()
    await b.unmount()

    const room = (await $.ui.mount(pane('agent-crew-style', surface))) as unknown as UI
    for (const [i, role] of BUILTIN_ROLES.entries()) {
      await room.select({ key: 'role', value: role })
      await room.press({ key: 'tab-hat' })
      const hat = lookFromHat(hats[i]!).hat
      const key = hat === 'none' ? 'tile-hat-none' : `tile-${hat}`
      expect(labelOf(await room.find({ type: 'Button', key }))).toMatch(/✓ /)
      for (const tab of ALL_TABS) {
        await visit(room, tab)
        await room.drawn()
      }
      await room.press({ key: 'back' })
    }
    await room.unmount()
    // Nothing was rewritten just by looking.
    expect((w.stored.styles as Record<string, { look?: unknown }>).Explore!.look).toBe(undefined)
  })
}

test('the fixture look fills every slot with a real item', () => {
  for (const slot of SLOTS) expect(ITEM_BY_ID.get(FULL_LOOK[slot as keyof Look])?.slot).toBe(slot)
})
