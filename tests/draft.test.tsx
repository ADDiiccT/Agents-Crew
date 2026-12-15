// Outfits are drafts until Save: every look change in the dressing room shows
// in its preview only, the crew pane and the store keep the saved style, and
// Save writes every role with a draft. Role-tab settings still save at once.
import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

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

type World = { stored: Record<string, unknown>; toasts: string[]; closed: string[]; copied: string[]; writes: Record<string, number> }

function engine(on: On, agents: () => AgentInfo[] = () => [], entries?: Record<string, unknown>): World {
  const world: World = { stored: { ...entries }, toasts: [], closed: [], copied: [], writes: {} }
  const versions: Record<string, number> = {}
  for (const key of Object.keys(world.stored)) versions[key] = 1
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) =>
    e.isVersioned ? ({ value: held(world.stored, e.key), version: versions[e.key] ?? 0 }) as never : { value: held(world.stored, e.key) },
  )
  on('store.set', (_, e) => {
    const version = versions[e.key] ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
    world.writes[e.key] = (world.writes[e.key] ?? 0) + 1
    put(world.stored, e.key, e.value)
    versions[e.key] = version + 1

    return { value: { isSet: true, version: version + 1 } }
  })
  on('store.keys', () => ({ value: Object.keys(world.stored) }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.close', (_, e) => {
    world.closed.push(e.id)

    return { value: undefined } as never
  })
  on('ui.toast', (_, e) => {
    world.toasts.push((e as { text: string }).text)

    return { value: undefined } as never
  })
  on('ui.copy', (_, e) => {
    world.copied.push(e.text)

    return { value: { isCopied: true } } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: agents() }))

  return world
}

const start = (surface: Surface) => ({ cwd: '/', surface, isInteractive: true }) as const
const turnEnd = { answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: 'a1' } as never
const spawn = { prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore' } as never

type Style = { hat: string; look?: Record<string, string>; mixins?: string[]; color: string; label: string; names?: string[] }
const saved = (w: World): Record<string, Style> | undefined => w.stored.styles as Record<string, Style> | undefined

type Found = { key?: string; props: Record<string, unknown>; text: string }
type UI = {
  find: (q: { type?: string; key?: string; text?: string | RegExp }) => Promise<Found | undefined>
  findAll: (q: { type?: string; key?: string; text?: string | RegExp }) => Promise<Found[]>
  press: (q: { key: string }) => Promise<unknown>
  select: (q: { key: string; value: string }) => Promise<unknown>
  input: (q: { key: string; text: string }) => Promise<unknown>
  drawn: () => Promise<unknown>
  unmount: () => Promise<void>
}

/** What the room's critter wears, as its Svg's alt says (a desktop drawing of the same room, for the terminal too). */
async function wearing(ui: UI, surface: Surface): Promise<string> {
  const alt = async (u: UI) => String((await u.findAll({ type: 'Svg' })).find(s => /; wearing /.test(String(s.props.alt)))?.props.alt ?? '')
  if (surface === 'desktop') return alt(ui)
  const peek = (await peekRoom!()) as unknown as UI
  const out = await alt(peek)
  await peek.unmount()

  return out
}
/** Mounts the room on desktop: set by each test (it needs that test's `$`). */
let peekRoom: (() => Promise<unknown>) | undefined

/** The crew pane's critter for agent a1: its SVG on desktop, its emoji in the terminal. */
async function critter(crew: UI, surface: Surface): Promise<string> {
  if (surface === 'desktop') return String((await crew.findAll({ type: 'Svg' })).find(s => /critter/.test(String(s.props.alt)))?.props.source ?? '')

  return (await crew.findAll({ type: 'Text' })).map(t => t.text).find(t => /^\p{Extended_Pictographic}/u.test(t) && t.length <= 4) ?? ''
}

const roleLabel = async (ui: UI, value: string): Promise<string> => {
  const select = await ui.find({ type: 'Select', key: 'role' })
  const options = (select?.props.options ?? []) as { value: string; label: string }[]

  return options.find(o => o.value === value)?.label ?? ''
}

for (const surface of SURFACES) {
  test(`look changes stay in the room until Save; the crew pane keeps the saved look, on ${surface}`, async ($, on) => {
    let agents: AgentInfo[] = []
    const w = engine(on, () => agents)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    await $.agent.spawn(spawn)
    agents = [info({})]
    await $.turn.complete(turnEnd)
    const crew = (await $.ui.mount(crewPane(surface))) as unknown as UI
    const before = await critter(crew, surface)

    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()
    // The dice first: a roll may land on the saved hat, which the terminal's critter emoji shows.
    await ui.press({ key: 'dice' })
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'tab-outfit' })
    await ui.press({ key: 'tile-adventure-khaki-vest' })
    await ui.select({ key: 'role', value: 'Plan' })
    await ui.select({ key: 'role', value: 'Explore' })
    // Switching tabs and roles keeps the draft; nothing reached the store, the crew pane or a toast.
    expect(await wearing(ui, surface)).toContain('Khaki vest')
    expect(saved(w)).toBe(undefined)
    expect(await critter(crew, surface)).toBe(before)
    expect(w.toasts).toEqual([])
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: Explorer/ })).toBeTruthy()
    expect(await roleLabel(ui, 'Explore')).toMatch(/^● /)
    expect(await roleLabel(ui, 'Plan')).not.toMatch(/^● /)

    await ui.press({ key: 'save' })
    expect(saved(w)!.Explore!.look!.outfit).toBe('adventure-khaki-vest')
    expect(await critter(crew, surface)).not.toBe(before)
    expect(w.toasts).toEqual(['💾 Saved: Explorer'])
    expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()
    expect(await roleLabel(ui, 'Explore')).not.toMatch(/^● /)
    await ui.unmount()
    await crew.unmount()
  })

  test(`Save keeps every role with a draft, and Discard drops them all, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    // Save does nothing while nothing changed.
    await ui.press({ key: 'save' })
    expect(saved(w)).toBe(undefined)
    expect(w.toasts).toEqual([])

    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.select({ key: 'role', value: 'Plan' })
    await ui.press({ key: 'tile-fantasy-crown' })
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: Explorer, Architect/ })).toBeTruthy()
    await ui.press({ key: 'save' })
    expect(saved(w)!.Explore!.look!.hat).toBe('fantasy-wizard-hat')
    expect(saved(w)!.Explore!.hat).toBe('wizard')
    expect(saved(w)!.Plan!.look!.hat).toBe('fantasy-crown')
    expect(w.toasts).toEqual(['💾 Saved: Explorer, Architect'])

    // Back to the saved crown after a change is no change at all.
    await ui.press({ key: 'tile-cozy-beanie' })
    await ui.press({ key: 'tile-fantasy-crown' })
    expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()

    await ui.press({ key: 'tile-cozy-beanie' })
    await ui.select({ key: 'role', value: 'Explore' })
    await ui.press({ key: 'tile-hat-none' })
    const storedBefore = JSON.stringify(w.stored.styles)
    await ui.press({ key: 'cancel' })
    expect(JSON.stringify(w.stored.styles)).toBe(storedBefore)
    expect(await wearing(ui, surface)).toContain('Wizard hat')
    expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()
    await ui.select({ key: 'role', value: 'Plan' })
    expect(await wearing(ui, surface)).toContain('Crown')
    expect(w.toasts).toContain('Unsaved changes discarded')
    await ui.unmount()
  })

  test(`Done with unsaved changes asks: keep editing, discard or save, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    await $.command.run({ command: 'crew-style', args: '' } as never)
    const ui = (await $.ui.mount(room(surface))) as unknown as UI

    // Nothing unsaved: Done closes at once.
    await ui.press({ key: 'done' })
    expect(w.closed).toEqual(['agent-crew-style'])

    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'done' })
    expect(w.closed.length).toBe(1)
    expect(await ui.find({ type: 'Button', key: 'confirm-save' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Save changes before closing/ })).toBeTruthy()

    // Keep editing: the question goes, the draft stays.
    await ui.press({ key: 'confirm-keep' })
    expect(await ui.find({ type: 'Button', key: 'confirm-save' })).toBe(undefined)
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: Explorer/ })).toBeTruthy()
    expect(w.closed.length).toBe(1)

    // Discard and close: closed, nothing saved.
    await ui.press({ key: 'done' })
    await ui.press({ key: 'confirm-discard' })
    expect(w.closed.length).toBe(2)
    expect(saved(w)).toBe(undefined)
    expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()

    // Save and close: saved, then closed.
    await ui.press({ key: 'tile-fantasy-crown' })
    await ui.press({ key: 'done' })
    await ui.press({ key: 'confirm-save' })
    expect(saved(w)!.Explore!.look!.hat).toBe('fantasy-crown')
    expect(w.closed.length).toBe(3)
    await ui.unmount()
  })

  test(`a locked item never ends up in a saved look, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    // Tried on only: no draft, so Save has nothing to write.
    await ui.press({ key: 'tile-fantasy-knight-helmet' })
    expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()
    await ui.press({ key: 'save' })
    expect(saved(w)).toBe(undefined)

    // An available item while one is tried on: only the available one is saved.
    await ui.press({ key: 'tab-prop' })
    await ui.press({ key: 'tile-adventure-golden-idol' })
    await ui.press({ key: 'tab-hat' })
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'save' })
    expect(saved(w)!.Explore!.look!.hat).toBe('fantasy-wizard-hat')
    expect(saved(w)!.Explore!.look!.prop).toBe('adventure-compass')

    // A preset holding a locked item: it is left off in the draft, and so in the save.
    await ui.press({ key: 'screen-presets' })
    w.stored.presets = { Shiny: { ...saved(w)!.Explore!.look!, hat: 'fantasy-knight-helmet', prop: 'adventure-golden-idol' } }
    await $.command.run({ command: 'crew-style', args: '' } as never)
    await ui.press({ key: 'screen-presets' })
    await ui.press({ key: 'preset-apply-Shiny' })
    expect(w.toasts.some(t => /2 items you haven't unlocked yet were left off/.test(t))).toBe(true)
    await ui.press({ key: 'back' })
    await ui.press({ key: 'save' })
    expect(saved(w)!.Explore!.look!.hat).not.toBe('fantasy-knight-helmet')
    expect(saved(w)!.Explore!.look!.prop).not.toBe('adventure-golden-idol')
    await ui.unmount()
  })

  test(`Undo steps back through draft changes, and after a Save too, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'tile-cozy-beanie' })
    await ui.press({ key: 'tile-fantasy-crown' })
    await ui.press({ key: 'undo' })
    expect(await wearing(ui, surface)).toMatch(/beanie/i)
    await ui.press({ key: 'undo' })
    expect(await wearing(ui, surface)).toContain('Wizard hat')
    await ui.press({ key: 'save' })
    expect(saved(w)!.Explore!.look!.hat).toBe('fantasy-wizard-hat')

    // After the Save, Undo brings the look before back as a draft; the saved one stays.
    await ui.press({ key: 'undo' })
    expect(await wearing(ui, surface)).toContain('Pith helmet')
    expect(saved(w)!.Explore!.look!.hat).toBe('fantasy-wizard-hat')
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: Explorer/ })).toBeTruthy()
    await ui.press({ key: 'undo' })
    expect(w.toasts).toContain('Nothing to undo yet')
    await ui.unmount()
  })

  test(`reset, presets, pasted codes and mix-ins are drafts too, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'save' })

    await ui.press({ key: 'reset-look' })
    expect(await wearing(ui, surface)).toContain('Pith helmet')
    await ui.press({ key: 'screen-role' })
    await ui.press({ key: 'mixin-mode' })
    await ui.press({ key: 'tile-cozy-beanie' })
    await ui.press({ key: 'mixin-mode' })
    // The preset and share code are of the look shown, draft included.
    await ui.press({ key: 'back' })
    await ui.press({ key: 'screen-presets' })
    await ui.input({ key: 'preset-name', text: 'Plain' })
    expect((w.stored.presets as Record<string, { hat: string }>).Plain!.hat).toBe('adventure-pith')
    await ui.press({ key: 'copy-code' })
    await ui.press({ key: 'back' })
    await ui.press({ key: 'tab-hat' })
    await ui.press({ key: 'tile-fantasy-crown' })
    await ui.press({ key: 'screen-presets' })
    await ui.press({ key: 'preset-apply-Plain' })
    await ui.press({ key: 'back' })
    await ui.select({ key: 'role', value: 'Plan' })
    await ui.press({ key: 'screen-presets' })
    await ui.input({ key: 'paste-code', text: w.copied[0]! })
    expect(saved(w)!.Explore!.look!.hat).toBe('fantasy-wizard-hat')
    expect(saved(w)!.Explore!.mixins ?? []).not.toContain('cozy-beanie')
    expect(saved(w)!.Plan).toBe(undefined)

    await ui.press({ key: 'back' })
    await ui.press({ key: 'save' })
    expect(saved(w)!.Explore!.look!.hat).toBe('adventure-pith')
    expect(saved(w)!.Explore!.mixins).toContain('cozy-beanie')
    expect(saved(w)!.Plan!.look!.hat).toBe('adventure-pith')
    expect(saved(w)!.Plan!.label).toBe('Explorer')
    await ui.unmount()
  })

  test(`Role-screen settings save at once, and win over a pasted color or label, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'screen-role' })
    await ui.input({ key: 'label-Explore', text: 'Seeker' })
    await ui.input({ key: 'names-Explore', text: 'Merlin, Morgana' })
    await ui.input({ key: 'hex-Explore', text: '#C0392B' })
    await ui.press({ key: 'variety' })
    // Saved now, the unsaved hat aside.
    expect(saved(w)!.Explore!.label).toBe('Seeker')
    expect(saved(w)!.Explore!.names).toEqual(['Merlin', 'Morgana'])
    expect(saved(w)!.Explore!.color).toBe('#C0392B')
    expect(saved(w)!.Explore!.look?.hat ?? 'adventure-pith').toBe('adventure-pith')
    await ui.press({ key: 'back' })
    expect(await ui.find({ type: 'Text', text: /Unsaved changes: Seeker/ })).toBeTruthy()

    // A pasted code's label is a draft; a label saved on the Role screen after it wins.
    await ui.press({ key: 'screen-presets' })
    await ui.press({ key: 'copy-code' })
    await ui.press({ key: 'back' })
    await ui.select({ key: 'role', value: 'Plan' })
    await ui.press({ key: 'screen-presets' })
    await ui.input({ key: 'paste-code', text: w.copied[0]! })
    await ui.press({ key: 'back' })
    await ui.press({ key: 'screen-role' })
    await ui.input({ key: 'label-Plan', text: 'Planner' })
    await ui.press({ key: 'back' })
    await ui.press({ key: 'save' })
    expect(saved(w)!.Plan!.label).toBe('Planner')
    expect(saved(w)!.Plan!.color).toBe('#C0392B')
    expect(saved(w)!.Plan!.look!.hat).toBe('fantasy-wizard-hat')
    await ui.unmount()
  })

  test(`the band above the prompt carries no dressing-room row, open or not, on ${surface}`, async ($, on) => {
    engine(on)
    await $.session.start(start(surface))
    peekRoom = () => $.ui.mount(room('desktop'))
    await $.command.run({ command: 'crew-style', args: '' } as never)
    const row = (await $.ui.mount(band(surface))) as unknown as UI & { keepsBeneath: () => Promise<boolean> }
    for (const key of ['room-save', 'room-discard', 'room-up', 'room-down']) {
      expect(await row.find({ type: 'Button', key })).toBe(undefined)
    }
    expect(await row.keepsBeneath()).toBe(true)
    await row.unmount()
  })
}

test('a draft never reaches the store, even across many changes and roles', async ($, on) => {
  const w = engine(on)
  await $.session.start(start('desktop'))
  // An agent of a custom type puts it in the role list (it falls under Reviewer until styled).
  await $.agent.spawn({ prompt: 'x', description: 'Review', subagentType: 'code-critic' } as never)
  const ui = (await $.ui.mount(room('desktop'))) as unknown as UI
  expect(await roleLabel(ui, 'code-critic')).toMatch(/code-critic .*\(now uses/)
  for (const role of ['Explore', 'Plan', 'general-purpose', 'code-critic']) {
    await ui.select({ key: 'role', value: role })
    await ui.press({ key: 'dice' })
    await ui.press({ key: 'tile-cozy-beanie' })
  }
  expect(w.writes.styles ?? 0).toBe(0)
  expect(saved(w)).toBe(undefined)
  await ui.press({ key: 'save' })
  // One signed write per role with a draft, and the role a custom type falls under is left alone.
  expect(w.writes.styles).toBe(4)
  expect(Object.keys(saved(w)!).sort()).toEqual(['Explore', 'Plan', 'code-critic', 'general-purpose'])
  expect(saved(w)!['code-critic']!.look!.hat).toBe('cozy-beanie')
})
