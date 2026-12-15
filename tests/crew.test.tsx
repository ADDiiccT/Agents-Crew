import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

const paneProps = {
  title: 'Agent Crew',
  isFocused: false,
  bodyColumns: 60,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 1000 },
  view: {},
} as const

const CREW = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew', props: paneProps } as const
const EDITOR = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style', props: { ...paneProps, title: 'Agent Crew · Dressing room' } } as const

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

// Stand-ins for the engine beneath the mod.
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

test('a spawned Explore agent gets a scout name, its activity and tokens', async ($, on) => {
  let agents: AgentInfo[] = []
  engine(on, () => agents)

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/README.md', agentId: 'a1' } as never)
  await $.tool.call({ tool: 'Grep', pattern: 'login', agentId: 'a1' } as never)

  agents = [
    info({
      usage: [{ model: 'claude-haiku-5-5', input_tokens: 1200, output_tokens: 340, cache_read_input_tokens: 800, cache_creation_input_tokens: 0 } as never],
      cost: { usd: 0.03 },
      lastRequest: { at: 1, model: 'claude-haiku-5-5', effort: 'high' },
    }),
  ]
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: 'a1' } as never)

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...CREW, surface })
    expect((await ui.find({ type: 'Text', text: 'Scout Juniper' }))?.text).toBe('Scout Juniper')
    expect(await ui.find({ type: 'Text', text: /Searching for "login"/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /2\.0k in · ↓ 340 out · \$0\.03/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^◆ Haiku 5\.5 · effort ▮▮▮▯▯ high$/ })).toBeTruthy()
    expect(await ui.find({ type: 'Text', text: /^◆ Haiku 1 · 2\.3k · \$0\.03$/ })).toBeTruthy()
    await ui.unmount()
  }

  const band = await $.ui.mount({ plugin: 'agent-crew', component: 'AbovePrompt', surface: 'desktop', props: {} as never })
  expect(await band.find({ type: 'Text', text: /Scout Juniper/ })).toBeTruthy()
  await band.unmount()
})

test('a finished agent shows done at 100% and the band goes quiet', async ($, on) => {
  let agents: AgentInfo[] = []
  engine(on, () => agents)
  // Stands for the engine's own drawing: the band hands its row back when idle.
  let quiet = false
  on('ui.render', ($, e) => {
    quiet = true
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/a.ts', agentId: 'a1' } as never)
  agents = [info({ status: 'completed', taskStatus: 'completed' })]
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: 'a1' } as never)

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: '✓ Finished' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /^100% · 1 step$/ })).toBeTruthy()
  await ui.unmount()

  quiet = false
  const band = await $.ui.mount({ plugin: 'agent-crew', component: 'AbovePrompt', surface: 'desktop', props: {} as never })
  expect(quiet).toBe(true)
  await band.unmount()
})

test('the dressing room changes a role hat and names, used by the next agent', async ($, on) => {
  engine(on, () => [])
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...EDITOR, surface: 'desktop' })
  // The desktop draws the name in the character card's Svg alt.
  expect((await ui.findAll({ type: 'Svg' })).some(s => /Scout Juniper/.test(String(s.props.alt)))).toBe(true)
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'tile-fantasy-wizard-hat' })
  // Tiles are card Buttons: their label says what is worn.
  expect((await ui.find({ type: 'Button', key: 'tile-fantasy-wizard-hat' }))?.props.label).toBe('✓ Wizard hat')
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'screen-role' })
  await $.ui.input({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'names-Explore', text: 'Merlin, Morgana' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'back' })
  expect((await ui.findAll({ type: 'Svg' })).some(s => /Merlin/.test(String(s.props.alt)))).toBe(true)
  await ui.unmount()

  await $.agent.spawn({ prompt: 'look', description: 'Map the repo', subagentType: 'Explore' } as never)
  const crew = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await crew.find({ type: 'Text', text: 'Merlin' })).toBeTruthy()
  await crew.unmount()
})

test('an update with nothing new writes nothing, so the pane does not redraw', async ($, on) => {
  const agents = [info({ cost: { usd: 0.01 }, lastRequest: { at: 1, model: 'claude-haiku-5-5' } })]
  engine(on, () => agents)
  let crewWrites = 0
  on('state.set', ($, e, next) => {
    if ((e as { key?: string }).key === 'crew') crewWrites += 1

    return next(e)
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.agent.spawn({ prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore' } as never)
  const turnEnd = { answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: 'a1' } as never
  await $.turn.complete(turnEnd)
  const settled = crewWrites
  await $.turn.complete(turnEnd)
  await $.turn.complete(turnEnd)

  expect(settled).toBeGreaterThan(0)
  expect(crewWrites).toBe(settled)
})
