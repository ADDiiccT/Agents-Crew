import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

const paneProps = {
  title: 'Agent Crew',
  isFocused: false,
  bodyColumns: 60,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 40 },
  view: {},
} as const

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const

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

const CREW_AGENTS: AgentInfo[] = [
  info({ id: 'a1', type: 'Explore', description: 'Find auth handlers', lastRequest: { at: 1, model: 'claude-haiku-5-5', effort: 'high' } }),
  info({ id: 'a2', type: 'Plan', description: 'Plan the migration', label: 'Plan the migration', status: 'completed', taskStatus: 'completed', lastRequest: { at: 1, model: 'claude-sonnet-5-5' } }),
  info({ id: 'a3', type: 'general-purpose', description: 'Fix the flaky build', label: 'Fix the flaky build', status: 'failed', taskStatus: 'failed', lastRequest: { at: 1, model: 'claude-opus-5-5', effort: 'max' } }),
]

function engine(on: On, agents: () => AgentInfo[]) {
  mock.clock(on, { now: 10_000 })
  mock.store(on)
  on('turn.complete', () => ({ text: '' }) as never)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: agents() }))
}

async function boot($: any) {
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  for (const a of CREW_AGENTS) {
    await $.agent.spawn({ prompt: 'x', description: a.description, subagentType: a.type } as never)
    await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: a.id } as never)
  }
}

const pane = (requestId: string, surface: (typeof SURFACES)[number], placement = 'dock') =>
  ({ plugin: 'agent-crew', component: 'Pane', requestId, surface, props: { ...paneProps, placement } }) as never

for (const surface of SURFACES) {
  test(`crew pane dock on ${surface}`, async ($, on) => {
    engine(on, () => CREW_AGENTS)
    await boot($)
    const ui = await $.ui.mount(pane('agent-crew', surface))
    expect(await ui.find({ type: 'Text', text: 'Scout Juniper' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: '✓ Finished' })).toBeTruthy()
    await ui.unmount()
  })

  test(`crew pane widget on ${surface}`, async ($, on) => {
    engine(on, () => CREW_AGENTS)
    await boot($)
    const ui = await $.ui.mount(pane('agent-crew', surface, 'widget'))
    // The widget draws only running agents, as a percentage (no names).
    expect(await ui.find({ type: 'Text', text: /^\d+%$/ })).toBeTruthy()
    await ui.unmount()
  })

  test(`crew pane compact on ${surface}`, async ($, on) => {
    engine(on, () => CREW_AGENTS)
    await boot($)
    const ui = await $.ui.mount(pane('agent-crew', surface))
    await ui.press({ key: 'compact' })
    expect(await ui.find({ type: 'Button', text: 'Cards' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /Scout Juniper/ })).toBeTruthy()
    await ui.unmount()
  })

  test(`history pane on ${surface}`, async ($, on) => {
    engine(on, () => CREW_AGENTS)
    await boot($)
    const ui = await $.ui.mount(pane('agent-crew-history', surface))
    // History keeps finished agents only: the running scout is not in it.
    expect(await ui.find({ type: 'Text', text: 'Architect Ada' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'Rover Rook' })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: 'Scout Juniper' })).toBe(undefined)
    await ui.unmount()
  })

  test(`style editor pane on ${surface}`, async ($, on) => {
    engine(on, () => CREW_AGENTS)
    await boot($)
    const ui = await $.ui.mount(pane('agent-crew-style', surface))
    // The terminal writes the name; the others draw it in the hero showcase (an Svg).
    if (surface === 'terminal') expect(await ui.find({ type: 'Text', text: 'Scout Juniper' })).toBeTruthy()
    else expect((await ui.findAll({ type: 'Svg' })).some(s => String(s.props.alt).includes('Scout Juniper'))).toBe(true)
    await ui.unmount()
  })

  test(`above-prompt band on ${surface}`, async ($, on) => {
    engine(on, () => CREW_AGENTS)
    await boot($)
    const band = await $.ui.mount({ plugin: 'agent-crew', component: 'AbovePrompt', surface, props: {} as never })
    expect(await band.find({ type: 'Text', text: /Scout Juniper/ })).toBeTruthy()
    await band.unmount()
  })
}
