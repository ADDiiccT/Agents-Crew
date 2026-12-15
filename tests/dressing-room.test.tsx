import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

import { DEFAULT_STYLES } from '../hooks/roles'
import { ITEM_BY_ID } from '../hooks/wardrobe/index'
import { SLOTS } from '../hooks/wardrobe/canvas'
import { held, put, putAsMod } from './sealed'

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

const P = { plugin: 'agent-crew', requestId: 'agent-crew-style' } as const
const room = (surface: Surface) => ({ plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style', surface, props: paneProps }) as const
const crewPane = (surface: Surface) =>
  ({ plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew', surface, props: { ...paneProps, title: 'Agent Crew' } }) as const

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

type World = {
  stored: Record<string, unknown>
  toasts: string[]
  copied: string[]
  opened: { id: string; title?: string }[]
}

// The engine beneath the mod: the kit's Engine has no $.store, so a versioned
// in-memory one stands in; every stand-in is registered before the first `$` call.
function engine(on: On, agents: () => AgentInfo[], entries?: Record<string, unknown>): World {
  const world: World = { stored: { ...entries }, toasts: [], copied: [], opened: [] }
  const versions: Record<string, number> = {}
  for (const key of Object.keys(world.stored)) versions[key] = 1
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
  on('ui.open', (_, e) => {
    world.opened.push(e as never)

    return { value: { isPlaced: true } }
  })
  on('ui.toast', ($, e, next) => {
    world.toasts.push((e as { text: string }).text)

    return next(e)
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
const turnEnd = (agentId = 'a1') => ({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId }) as never
const spawn = { prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore' } as never

type Saved = Record<string, { hat: string; look?: Record<string, string>; mixins?: string[]; color: string; label: string; costLimitUsd?: number }>
const savedStyles = (w: World): Saved => w.stored.styles as Saved

type Mounted = { findAll: (q: { type: string; key?: string }) => Promise<{ key?: string; props: Record<string, unknown>; text: string }[]> }

/** The first Svg whose alt matches. */
async function svgWithAlt(ui: unknown, alt: RegExp): Promise<{ props: Record<string, unknown> } | undefined> {
  return (await (ui as Mounted).findAll({ type: 'Svg' })).find(s => alt.test(String(s.props.alt)))
}

/** A Button whose label (card Buttons on desktop) or shown text matches. */
async function hasButton(ui: unknown, want: string | RegExp, key?: string): Promise<boolean> {
  const all = await (ui as Mounted).findAll({ type: 'Button', ...(key ? { key } : {}) })

  return all.some(b => {
    const label = String(b.props.label ?? b.text)

    return typeof want === 'string' ? label.includes(want) : want.test(label)
  })
}

/** A Button's label, or its text where it has none. */
async function labelOf(ui: unknown, key: string): Promise<string> {
  const [b] = await (ui as Mounted).findAll({ type: 'Button', key })

  return b ? String(b.props.label ?? b.text) : ''
}

/** What the crew pane draws for agent a1's critter: the SVG on desktop, the emoji in the terminal. */
async function critterOf(ui: { find: (q: { type: string; text?: RegExp }) => Promise<{ props: Record<string, unknown>; text: string } | undefined>; findAll: (q: { type: string }) => Promise<{ text: string }[]> }, surface: Surface): Promise<string> {
  if (surface === 'desktop') return String((await svgWithAlt(ui, /critter/))?.props.source ?? '')
  const texts = await ui.findAll({ type: 'Text' })

  return texts.map(t => t.text).find(t => /^\p{Extended_Pictographic}/u.test(t) && t.length <= 4) ?? ''
}

test('default looks use real wardrobe items and keep their legacy hat', async () => {
  for (const style of Object.values(DEFAULT_STYLES)) {
    expect(style.look).toBeTruthy()
    for (const slot of SLOTS) {
      const id = style.look![slot]
      if (id === 'none') continue
      expect(ITEM_BY_ID.get(id)?.slot).toBe(slot)
    }
    for (const id of style.mixins ?? []) expect(ITEM_BY_ID.has(id)).toBe(true)
    expect(style.look!.background).toBe('none')
  }
})

for (const surface of SURFACES) {
  test(`/crew-style opens the dressing room on ${surface}`, async ($, on) => {
    const w = engine(on, () => [])
    await $.session.start(start(surface))
    await $.command.run({ command: 'crew-style', args: '' } as never)
    expect(w.opened.some(o => o.id === 'agent-crew-style' && o.title === 'Agent Crew · Dressing room')).toBe(true)

    const ui = await $.ui.mount(room(surface))
    if (surface === 'desktop') expect(await svgWithAlt(ui, /Scout Juniper/)).toBeTruthy()
    else expect(await ui.find({ type: 'Text', text: 'Scout Juniper' })).toBeTruthy()
    expect(await hasButton(ui, '▸ Hat', 'tab-hat')).toBe(true)
    expect(await hasButton(ui, /✓ .*Pith helmet/)).toBe(true)
    if (surface === 'desktop') expect(await ui.find({ type: 'Svg' })).toBeTruthy()
    await ui.unmount()
  })

  test(`wearing an item is a draft until Save, which saves the look and redraws the card on ${surface}`, async ($, on) => {
    let agents: AgentInfo[] = []
    const w = engine(on, () => agents)
    await $.session.start(start(surface))
    await $.agent.spawn(spawn)
    agents = [info({})]
    await $.turn.complete(turnEnd())

    const crew = await $.ui.mount(crewPane(surface))
    const before = await critterOf(crew as never, surface)
    expect(before).not.toBe('')

    const ui = await $.ui.mount(room(surface))
    await ui.press({ key: 'tab-outfit' })
    expect(await hasButton(ui, '▸ Outfit', 'tab-outfit')).toBe(true)
    expect(await ui.find({ type: 'Button', key: 'tile-adventure-khaki-vest' })).toBeTruthy()
    await ui.press({ key: 'tab-hat' })
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    // The room shows it at once; nothing is saved and the crew card keeps the saved look.
    expect(await hasButton(ui, /✓ .*Wizard hat/)).toBe(true)
    expect(savedStyles(w)?.Explore).toBe(undefined)
    expect(await critterOf(crew as never, surface)).toBe(before)
    expect(await ui.find({ type: 'Text', text: /Unsaved changes/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'Explorer' })).toBeTruthy()
    await ui.press({ key: 'save' })
    expect(savedStyles(w).Explore!.look!.hat).toBe('fantasy-wizard-hat')
    expect(savedStyles(w).Explore!.hat).toBe('wizard')
    expect(w.toasts).toContain('💾 Saved: Explorer')
    expect(await ui.find({ type: 'Text', text: /All changes saved/ })).toBeTruthy()

    const after = await critterOf(crew as never, surface)
    expect(after).not.toBe(before)
    if (surface === 'terminal') expect(after).toBe('🧙')

    // A hat that is no legacy hat keeps the old `hat` value.
    await ui.press({ key: 'tile-scifi-space-helmet' })
    await ui.press({ key: 'save' })
    expect(savedStyles(w).Explore!.hat).toBe('wizard')
    // None takes the hat off.
    await ui.press({ key: 'tile-hat-none' })
    await ui.press({ key: 'save' })
    expect(savedStyles(w).Explore!.look!.hat).toBe('none')
    expect(savedStyles(w).Explore!.hat).toBe('none')
    expect(await hasButton(ui, /✓ .*None/)).toBe(true)
    await ui.unmount()
    await crew.unmount()
  })

  test(`locks keep a slot through the dice, and Undo steps back on ${surface}`, async ($, on) => {
    const w = engine(on, () => [])
    await $.session.start(start(surface))
    const ui = await $.ui.mount(room(surface))
    await ui.press({ key: 'tile-fantasy-crown' })
    await ui.press({ key: 'lock-hat' })
    expect(await ui.find({ type: 'Button', text: /Kept when rolling/ })).toBeTruthy()
    for (let i = 0; i < 6; i++) {
      await ui.press({ key: 'dice' })
      await ui.press({ key: 'save' })
      expect(savedStyles(w).Explore!.look!.hat).toBe('fantasy-crown')
    }

    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'tile-cozy-beanie' })
    await ui.press({ key: 'undo' })
    expect(await hasButton(ui, /✓ .*Wizard hat/)).toBe(true)
    await ui.press({ key: 'save' })
    expect(savedStyles(w).Explore!.look!.hat).toBe('fantasy-wizard-hat')
    await ui.unmount()
  })

  test(`a locked legendary item can't be worn, shows its hint and is only tried on on ${surface}`, async ($, on) => {
    const w = engine(on, () => [])
    await $.session.start(start(surface))
    const ui = await $.ui.mount(room(surface))
    await ui.press({ key: 'tab-prop' })
    expect(await labelOf(ui, 'tile-adventure-golden-idol')).toMatch(/🔒 .*Golden idol.*Finish 10 Explorer agents \(0 \/ 10\)/)
    await ui.press({ key: 'tile-adventure-golden-idol' })
    // Tried on in the preview only: nothing saved, no toast.
    expect(w.toasts).toEqual([])
    expect(savedStyles(w)?.Explore?.look?.prop ?? 'adventure-compass').toBe('adventure-compass')
    if (surface === 'desktop') expect(await svgWithAlt(ui, /previewing Golden idol/)).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /PREVIEW/ })).toBeTruthy()
    await ui.unmount()
  })

  test(`a milestone unlocks its item with one toast, ever, on ${surface}`, async ($, on) => {
    let agents: AgentInfo[] = []
    const w = engine(on, () => agents)
    await $.session.start(start(surface))
    for (const id of ['a1', 'a2', 'a3', 'a4']) {
      await $.agent.spawn({ prompt: 'x', description: `job ${id}`, subagentType: 'Explore' } as never)
    }
    agents = ['a1', 'a2', 'a3', 'a4'].map(id => info({ id, description: `job ${id}` }))
    await $.turn.complete(turnEnd())
    const unlockToasts = () => w.toasts.filter(t => t.startsWith('✨ Unlocked'))
    expect(unlockToasts()).toEqual([expect.stringMatching(/Mini UFO.*4 agents working/)])
    expect(w.stored.unlocks).toEqual(['crew-4'])
    await $.turn.complete(turnEnd())
    await $.turn.complete(turnEnd())
    // A reload reads the store again; nothing new, nothing toasted.
    await $.session.start(start(surface))
    expect(unlockToasts().length).toBe(1)

    const ui = await $.ui.mount(room(surface))
    await ui.press({ key: 'tab-pet' })
    expect(await labelOf(ui, 'tile-scifi-ufo')).toMatch(/Mini UFO ✨/)
    await ui.press({ key: 'tile-scifi-ufo' })
    await ui.press({ key: 'save' })
    expect(savedStyles(w).Explore!.look!.pet).toBe('scifi-ufo')
    await ui.unmount()
  })

  test(`an unlock saved in an earlier session never toasts again on ${surface}`, async ($, on) => {
    const agents = ['a1', 'a2', 'a3', 'a4'].map(id => info({ id, description: `job ${id}` }))
    const w = engine(on, () => agents, { unlocks: ['crew-4'] })
    await $.session.start(start(surface))
    await $.turn.complete(turnEnd())
    expect(w.toasts.filter(t => t.startsWith('✨'))).toEqual([])
    expect(w.stored.unlocks).toEqual(['crew-4'])
  })

  test(`ten finished Explorer runs in the history unlock the golden idol on ${surface}`, async ($, on) => {
    const entry = (n: number) => ({
      id: `h${n}`, name: 'Scout', role: 'Explore', type: 'Explore', description: 'x', status: 'completed',
      model: 'claude-haiku-5-5', effort: '', steps: 1, tokensIn: 1, tokensOut: 1, costUsd: 0, startedAt: 1, endedAt: 2 + n,
    })
    const w = engine(on, () => [], { history: Array.from({ length: 10 }, (_, n) => entry(n)) })
    await $.session.start(start(surface))
    expect(w.toasts.filter(t => /Golden idol/.test(t)).length).toBe(1)
    await $.session.start(start(surface))
    expect(w.toasts.filter(t => /Golden idol/.test(t)).length).toBe(1)
  })

  test(`presets save, apply and delete on ${surface}`, async ($, on) => {
    const w = engine(on, () => [])
    await $.session.start(start(surface))
    const ui = await $.ui.mount(room(surface))
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'screen-presets' })
    await ui.input({ key: 'preset-name', text: '  Wizardly ' })
    expect((w.stored.presets as Record<string, { hat: string }>).Wizardly!.hat).toBe('fantasy-wizard-hat')
    expect(await ui.find({ type: 'Text', text: 'Wizardly' })).toBeTruthy()
    await ui.input({ key: 'preset-name', text: '' })
    expect(w.toasts.some(t => /1 to 24 characters/.test(t))).toBe(true)

    await ui.press({ key: 'back' })
    await ui.press({ key: 'tab-hat' })
    await ui.press({ key: 'tile-fantasy-crown' })
    await ui.press({ key: 'screen-presets' })
    await ui.press({ key: 'preset-apply-Wizardly' })
    // The screen says there is something to save; Save is in the locker.
    expect(await ui.find({ type: 'Text', text: '● Unsaved' })).toBeTruthy()
    await ui.press({ key: 'back' })
    await ui.press({ key: 'save' })
    await ui.press({ key: 'screen-presets' })
    expect(savedStyles(w).Explore!.look!.hat).toBe('fantasy-wizard-hat')
    await ui.press({ key: 'preset-del-Wizardly' })
    expect(w.stored.presets).toEqual({})
    expect(await ui.find({ type: 'Text', text: 'Wizardly' })).toBe(undefined)
    await ui.unmount()
  })

  test(`share codes copy and paste back, and bad codes say so, on ${surface}`, async ($, on) => {
    const w = engine(on, () => [])
    await $.session.start(start(surface))
    const ui = await $.ui.mount(room(surface))
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'screen-presets' })
    await ui.press({ key: 'copy-code' })
    expect(w.copied.length).toBe(1)
    expect(w.copied[0]).toMatch(/^CREW1-/)
    expect(await ui.find({ type: 'Text', text: 'Copied!' })).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: /^CREW1-/ }))?.text).toBe(w.copied[0])

    await ui.press({ key: 'back' })
    await ui.select({ key: 'role', value: 'Plan' })
    await ui.press({ key: 'screen-presets' })
    await ui.input({ key: 'paste-code', text: `  ${w.copied[0]}\n` })
    expect(await ui.find({ type: 'Text', text: 'Code applied! Press Save to keep it.' })).toBeTruthy()
    expect(savedStyles(w)?.Plan).toBe(undefined)
    // One Save keeps both roles' drafts: Explore's wizard hat and Plan's pasted look.
    await ui.press({ key: 'back' })
    await ui.press({ key: 'save' })
    await ui.press({ key: 'screen-presets' })
    const plan = savedStyles(w).Plan!
    expect(plan.look).toEqual(savedStyles(w).Explore!.look)
    expect(savedStyles(w).Explore!.look!.hat).toBe('fantasy-wizard-hat')
    expect(plan.color).toBe('#3BA37A')
    expect(plan.label).toBe('Explorer')

    await ui.input({ key: 'paste-code', text: 'hello there' })
    expect(await ui.find({ type: 'Text', text: /doesn't look like an Agent Crew code/ })).toBeTruthy()
    await ui.unmount()
  })

  test(`mix-ins are picked from the Role screen on the locker's tiles and removed there on ${surface}`, async ($, on) => {
    const w = engine(on, () => [])
    await $.session.start(start(surface))
    const ui = await $.ui.mount(room(surface))
    // Picked from the Role screen: the locker's tiles then add or remove mix-ins.
    await ui.press({ key: 'screen-role' })
    await ui.press({ key: 'mixin-mode' })
    expect(await ui.find({ type: 'Button', key: 'tab-hat' })).toBeTruthy()
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    await ui.press({ key: 'save' })
    expect(savedStyles(w).Explore!.mixins).toContain('fantasy-wizard-hat')
    expect(savedStyles(w).Explore!.look!.hat).toBe('adventure-pith')
    expect(await ui.find({ type: 'Button', text: /◇ .*Wizard hat/ })).toBeTruthy()
    // Finish picking: back to the Role screen, where they are listed.
    await ui.press({ key: 'mixin-mode' })
    await ui.press({ key: 'mixin-del-fantasy-wizard-hat' })
    expect(savedStyles(w).Explore!.mixins).toContain('fantasy-wizard-hat')
    await ui.press({ key: 'back' })
    await ui.press({ key: 'save' })
    expect(savedStyles(w).Explore!.mixins).not.toContain('fantasy-wizard-hat')
    await ui.press({ key: 'screen-role' })
    await ui.press({ key: 'variety' })
    expect(await ui.find({ type: 'Button', text: 'Variety: off' })).toBeTruthy()
    await ui.unmount()
  })

  test(`the Role screen's cost alert still works on ${surface}`, async ($, on) => {
    const w = engine(on, () => [])
    await $.session.start(start(surface))
    const ui = await $.ui.mount(room(surface))
    await ui.press({ key: 'screen-role' })
    await ui.input({ key: 'cost-Explore', text: 'abc' })
    expect(w.toasts.some(t => /dollar amount/.test(t))).toBe(true)
    await ui.input({ key: 'cost-Explore', text: '$0.25' })
    expect(savedStyles(w).Explore!.costLimitUsd).toBe(0.25)
    expect(await ui.find({ type: 'Text', text: /passes \$0\.25/ })).toBeTruthy()
    await ui.input({ key: 'cost-Explore', text: '' })
    expect(savedStyles(w).Explore!.costLimitUsd).toBe(undefined)
    await ui.unmount()
  })

  test(`a style saved before the dressing room (hat only) still renders on ${surface}`, async ($, on) => {
    let agents: AgentInfo[] = []
    const legacy = { Explore: { label: 'Explorer', hat: 'wizard', color: '#3BA37A', names: ['Merlin'] } }
    engine(on, () => agents, { styles: legacy })
    await $.session.start(start(surface))
    await $.agent.spawn(spawn)
    agents = [info({})]
    await $.turn.complete(turnEnd())

    const crew = await $.ui.mount(crewPane(surface))
    expect(await crew.find({ type: 'Text', text: 'Merlin' })).toBeTruthy()
    const critter = await critterOf(crew as never, surface)
    if (surface === 'terminal') expect(critter).toBe('🧙')
    else expect(critter).toMatch(/^<svg/)
    await crew.unmount()

    const ui = await $.ui.mount(room(surface))
    expect(await hasButton(ui, /✓ .*Wizard hat/)).toBe(true)
    await ui.unmount()
  })
}
