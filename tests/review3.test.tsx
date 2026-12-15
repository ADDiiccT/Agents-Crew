// Regressions from the review of drafts: a failed Save leaves nothing
// behind, a custom type is held to its own unlocks, Discard takes Undo's
// steps with it, the close question doesn't come back unasked, and the
// band above the prompt carries no dressing-room row (the room never scrolls:
// fit.test.tsx).
import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { itemAvailable, xpForLevel } from '../hooks/xp'
import type { Progress } from '../hooks/xp'
import { held, put } from './sealed'

const paneProps = {
  title: 'Agent Crew · Dressing room',
  isFocused: false,
  bodyColumns: 80,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 1000 },
  view: {},
} as const

const SURFACES = ['terminal', 'desktop'] as const
type Surface = (typeof SURFACES)[number]

const room = (surface: Surface) => ({ plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style', surface, props: paneProps }) as const
const crewPane = (surface: Surface) =>
  ({ plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew', surface, props: { ...paneProps, title: 'Agent Crew' } }) as const
const band = (surface: Surface) => ({ plugin: 'agent-crew', component: 'AbovePrompt', surface, props: {} }) as never
const start = (surface: Surface) => ({ cwd: '/', surface, isInteractive: true }) as const

type Options = {
  entries?: Record<string, unknown>
  /** How the store answers a write of 'styles': taken, refused (another session wrote), or a throw. */
  styles?: 'ok' | 'conflict' | 'reject'
  open?: 'placed' | 'unplaced' | 'reject'
  panes?: { id: string; isPlaced: boolean }[]
}
type World = { stored: Record<string, unknown>; toasts: string[]; stateWrites: string[] }

function engine(on: On, o: Options = {}): World {
  const world: World = { stored: { ...o.entries }, toasts: [], stateWrites: [] }
  const versions: Record<string, number> = {}
  for (const key of Object.keys(world.stored)) versions[key] = 1
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) =>
    e.isVersioned ? ({ value: held(world.stored, e.key), version: versions[e.key] ?? 0 }) as never : { value: held(world.stored, e.key) },
  )
  on('store.set', (_, e) => {
    const version = versions[e.key] ?? 0
    if (e.key === 'styles' && o.styles === 'reject') throw new Error('store unavailable')
    if (e.key === 'styles' && o.styles === 'conflict') return { value: { isSet: false, version: version + 1 } }
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
    put(world.stored, e.key, e.value)
    versions[e.key] = version + 1

    return { value: { isSet: true, version: version + 1 } }
  })
  on('store.keys', () => ({ value: Object.keys(world.stored) }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => {
    if (o.open === 'reject') throw new Error('no room for a pane')

    return { value: o.open === 'unplaced' ? { isPlaced: false, reason: 'narrow' } : { isPlaced: true } } as never
  })
  if (o.panes) on('ui.panes', () => ({ value: o.panes!.map(p => ({ ...p, title: p.id, isShown: true, isFocused: false })) }) as never)
  on('ui.close', () => ({ value: undefined }) as never)
  on('ui.toast', (_, e) => {
    world.toasts.push((e as { text: string }).text)

    return { value: undefined } as never
  })
  on('state.set', ($, e, next) => {
    world.stateWrites.push(String((e as { key?: string }).key))

    return next(e)
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: [] }))

  return world
}

type Style = { hat: string; look?: Record<string, string>; mixins?: string[]; label: string; variety?: boolean }
const saved = (w: World): Record<string, Style> | undefined => w.stored.styles as Record<string, Style> | undefined

type Found = { key?: string; props: Record<string, unknown>; text: string }
type UI = {
  find: (q: { type?: string; key?: string; text?: string | RegExp }) => Promise<Found | undefined>
  findAll: (q: { type?: string; key?: string; text?: string | RegExp }) => Promise<Found[]>
  press: (q: { key: string }) => Promise<unknown>
  select: (q: { key: string; value: string }) => Promise<unknown>
  drawn: () => Promise<unknown>
  unmount: () => Promise<void>
}

async function wearing(ui: UI, surface: Surface): Promise<string> {
  if (surface === 'desktop') return String((await ui.findAll({ type: 'Svg' })).find(s => /; wearing /.test(String(s.props.alt)))?.props.alt ?? '')

  // The terminal: the tile ticked on the open slot tab.
  return (await ui.findAll({ type: 'Button' })).find(b => b.key?.startsWith('tile-') && /^✓ /.test(b.text))?.text ?? ''
}

const seeded = (xp: Record<string, number>): Progress => ({
  awards: Object.fromEntries(Object.entries(xp).map(([role, n]) => [`seed-${role}`, { role, xp: n, at: 1, why: [] }])),
  firsts: [],
  streak: { day: '', count: 0 },
})

const openRoom = ($: { command: { run: (e: never) => Promise<unknown> } }) => $.command.run({ command: 'crew-style', args: '' } as never)

for (const surface of SURFACES) {
  // ---------------------------------------------------------------- a failed Save

  test(`a Save the store refuses leaves the saved look everywhere, and Discard and a setting don't save it, on ${surface}`, async ($, on) => {
    const store: Options = { styles: 'conflict' }
    const w = engine(on, store)
    await $.session.start(start(surface))
    await $.agent.spawn({ prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore' } as never)
    const crew = (await $.ui.mount(crewPane(surface))) as unknown as UI
    const crewBefore = JSON.stringify(await crew.drawn())
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'save' })
    expect(w.toasts.at(-1)).toMatch(/couldn't save Explorer; press Save to try again/)
    // The draft stays, the crew pane keeps the saved look.
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: Explorer/ })).toBeTruthy()
    expect(JSON.stringify(await crew.drawn())).toBe(crewBefore)
    await ui.press({ key: 'cancel' })
    expect(await wearing(ui, surface)).not.toMatch(/Wizard hat/)
    expect(JSON.stringify(await crew.drawn())).toBe(crewBefore)
    // The store takes writes again: a Role-screen setting saves the role, and not the discarded hat with it.
    store.styles = 'ok'
    await ui.press({ key: 'screen-role' })
    await ui.press({ key: 'variety' })
    expect(saved(w)!.Explore!.variety).toBe(false)
    expect(saved(w)!.Explore!.look!.hat).not.toBe('fantasy-wizard-hat')
    await crew.unmount()
    await ui.unmount()
  })

  test(`a Save that throws still says what happened and keeps every draft, on ${surface}`, async ($, on) => {
    const w = engine(on, { styles: 'reject' })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.select({ key: 'role', value: 'Plan' })
    await ui.press({ key: 'tile-cozy-beanie' })
    await ui.press({ key: 'save' })
    expect(w.toasts.at(-1)).toMatch(/couldn't save Explorer, Architect/)
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: Explorer, Architect/ })).toBeTruthy()
    await ui.unmount()
  })

  // ---------------------------------------------------------------- Discard and Undo

  test(`after Discard, Undo doesn't bring the discarded look back, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    const savedLook = await wearing(ui, surface)
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'tile-cozy-beanie' })
    await ui.press({ key: 'cancel' })
    expect(await wearing(ui, surface)).toBe(savedLook)
    await ui.press({ key: 'undo' })
    expect(w.toasts.at(-1)).toBe('Nothing to undo yet')
    expect(await wearing(ui, surface)).toBe(savedLook)
    expect(await ui.find({ type: 'Text', text: /Unsaved changes/ })).toBe(undefined)
    await ui.unmount()
  })

  // ---------------------------------------------------------------- the close question

  test(`the close question goes once nothing is unsaved, and doesn't come back unasked, on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    await openRoom($)
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    const savedHat = (await ui.find({ type: 'Button', key: 'tile-adventure-pith' })) ? 'tile-adventure-pith' : ''
    expect(savedHat).toBe('tile-adventure-pith')
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'done' })
    expect(await ui.find({ type: 'Button', key: 'confirm-keep' })).toBeTruthy()
    // The saved hat again: nothing is unsaved, the question is over.
    await ui.press({ key: savedHat })
    expect(await ui.find({ type: 'Button', key: 'confirm-keep' })).toBe(undefined)
    await ui.press({ key: 'tile-cozy-beanie' })
    expect(await ui.find({ type: 'Button', key: 'confirm-keep' })).toBe(undefined)
    // Undo empties the drafts the same way.
    await ui.press({ key: 'done' })
    expect(await ui.find({ type: 'Button', key: 'confirm-keep' })).toBeTruthy()
    await ui.press({ key: 'undo' })
    await ui.press({ key: 'tile-cozy-beanie' })
    expect(await ui.find({ type: 'Button', key: 'confirm-keep' })).toBe(undefined)
    await ui.unmount()
  })

  // ---------------------------------------------------------------- a custom type's unlocks

  test(`a custom type saved for the first time is held to its own unlocks, and named as itself, on ${surface}`, async ($, on) => {
    const w = engine(on, { entries: { progress: seeded({ reviewer: xpForLevel(12) }) } })
    await $.session.start(start(surface))
    await $.agent.spawn({ prompt: 'x', description: 'Review', subagentType: 'code-critic' } as never)
    await openRoom($)
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.select({ key: 'role', value: 'code-critic' })
    // Open to Judge at level 12, but not to code-critic's own XP, which a Save gives it.
    await ui.press({ key: 'tile-fantasy-knight-helmet' })
    expect(await ui.find({ type: 'Text', text: /Unsaved changes/ })).toBe(undefined)
    await ui.press({ key: 'tile-cozy-beanie' })
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: code-critic/ })).toBeTruthy()
    await ui.press({ key: 'save' })
    expect(w.toasts.at(-1)).toMatch(/^💾 Saved: code-critic/)
    expect(saved(w)!['code-critic']!.look!.hat).toBe('cozy-beanie')
    // Nothing it holds is locked for it.
    const look = saved(w)!['code-critic']!.look!
    const ctx = { progress: seeded({ reviewer: xpForLevel(12) }), unlocked: [] }
    for (const id of Object.values(look)) expect({ id, open: itemAvailable(id, 'code-critic', ctx) }).toEqual({ id, open: true })
    await ui.unmount()
  })

  // ---------------------------------------------------------------- no room row in the band

  for (const [name, opts] of [
    ['placed later', { open: 'unplaced' }],
    ['an open that fails', { open: 'reject' }],
    ['kept open at start', { panes: [{ id: 'agent-crew-style', isPlaced: true }] }],
  ] as const) {
    test(`the band never draws a room row (${name}), on ${surface}`, async ($, on) => {
      engine(on, opts as never)
      await $.session.start(start(surface))
      await openRoom($).catch(() => undefined)
      const ui = (await $.ui.mount(room(surface))) as unknown as UI
      await ui.press({ key: 'tab-hat' })
      await ui.press({ key: 'tile-fantasy-wizard-hat' })
      const row = (await $.ui.mount(band(surface))) as unknown as UI
      for (const key of ['room-save', 'room-discard', 'room-up', 'room-down']) expect(await row.find({ type: 'Button', key })).toBe(undefined)
      expect(await row.find({ type: 'Text', text: /unsaved/ })).toBe(undefined)
      await row.unmount()
      await ui.unmount()
    })
  }
}
