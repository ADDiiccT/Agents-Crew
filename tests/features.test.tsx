import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'
import { held, put, putAsMod } from './sealed'

const paneProps = {
  title: 'Agent Crew',
  isFocused: false,
  bodyColumns: 60,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 1000 },
  view: {},
} as const

const CREW = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew', props: paneProps } as const
const HISTORY = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-history', props: paneProps } as const
const EDITOR = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style', props: paneProps } as const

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

// What the mod last wrote to each store key: the kit's engine has no `$.store`.
type Stored = Record<string, unknown>

function engine(on: On, agents: () => AgentInfo[], entries?: Record<string, unknown>): Stored {
  // An in-memory store with versions, as the engine keeps one; the test reads
  // `stored` for what the mod last wrote.
  const stored: Stored = { ...entries }
  const versions: Record<string, number> = {}
  for (const key of Object.keys(stored)) versions[key] = 1
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) =>
    e.isVersioned ? ({ value: held(stored, e.key), version: versions[e.key] ?? 0 }) as never : { value: held(stored, e.key) },
  )
  on('store.set', (_, e) => {
    const version = versions[e.key] ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
    put(stored, e.key, e.value)
    versions[e.key] = version + 1

    return { value: { isSet: true, version: version + 1 } }
  })
  on('store.keys', () => ({ value: Object.keys(stored) }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: agents() }))

  return stored
}

const usage = [{ model: 'claude-haiku-5-5', input_tokens: 1200, output_tokens: 340, cache_read_input_tokens: 800, cache_creation_input_tokens: 0 } as never]
const turnEnd = { answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: 'a1' } as never
const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const
const spawn = { prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore' } as never

test('Compact toggles cards to one-row view and saves the choice', async ($, on) => {
  let agents: AgentInfo[] = []
  let stored: unknown
  engine(on, () => agents)
  on('state.set', ($, e, next) => {
    if ((e as { key?: string }).key === 'compact') stored = (e as { value?: unknown }).value

    return next(e)
  })

  await $.session.start(start)
  await $.agent.spawn(spawn)
  agents = [info({ usage, cost: { usd: 0.03 }, lastRequest: { at: 1, model: 'claude-haiku-5-5', effort: 'high' } })]
  await $.turn.complete(turnEnd)

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /effort/ })).toBeTruthy()
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew', key: 'compact' })
  expect(await ui.find({ type: 'Text', text: /effort/ })).toBeFalsy()
  expect(await ui.find({ type: 'Text', text: /^◆ Haiku 5\.5 · $/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /\d+% · 2\.3k · \$0\.03/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: 'Scout Juniper' })).toBeTruthy()
  expect(await ui.find({ type: 'Button', text: 'Cards' })).toBeTruthy()
  expect(stored).toBe(true)

  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew', key: 'compact' })
  expect(await ui.find({ type: 'Text', text: /effort/ })).toBeTruthy()
  expect(stored).toBe(false)
  await ui.unmount()
})

test('a cost alert toasts once when the agent passes the role limit', async ($, on) => {
  let agents: AgentInfo[] = []
  const toasts: string[] = []
  engine(on, () => agents)
  on('ui.toast', ($, e, next) => {
    toasts.push((e as { text: string }).text)

    return next(e)
  })

  await $.session.start(start)
  const ed = await $.ui.mount({ ...EDITOR, surface: 'desktop' })
  // The cost alert lives on the dressing room's Role screen.
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'screen-role' })
  await $.ui.input({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'cost-Explore', text: 'abc' })
  expect(toasts.length).toBe(1)
  expect(toasts[0]).toMatch(/dollar amount/)
  await $.ui.input({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'cost-Explore', text: '$0.10' })
  expect(toasts.length).toBe(1)
  expect(await ed.find({ type: 'Text', text: /passes \$0\.10/ })).toBeTruthy()
  await ed.unmount()

  await $.agent.spawn(spawn)
  agents = [info({ usage, cost: { usd: 0.05 } })]
  await $.turn.complete(turnEnd)
  expect(toasts.length).toBe(1)

  agents = [info({ usage, cost: { usd: 0.2 } })]
  await $.turn.complete(turnEnd)
  expect(toasts.length).toBe(2)
  expect(toasts[1]).toMatch(/passed its \$0\.10 cost alert/)

  agents = [info({ usage, cost: { usd: 0.4 } })]
  await $.turn.complete(turnEnd)
  await $.turn.complete(turnEnd)
  expect(toasts.length).toBe(2)
})

test('an ended agent lands once in history and is saved to the store', async ($, on) => {
  let agents: AgentInfo[] = []
  const stored = engine(on, () => agents)
  await $.session.start(start)
  await $.agent.spawn(spawn)
  agents = [info({ usage, cost: { usd: 0.03 } })]
  await $.turn.complete(turnEnd)

  const h = await $.ui.mount({ ...HISTORY, surface: 'desktop' })
  expect(await h.find({ type: 'Text', text: /No finished agents yet/ })).toBeTruthy()

  agents = [info({ status: 'completed', taskStatus: 'completed', usage, cost: { usd: 0.03 } })]
  await $.turn.complete(turnEnd)
  await $.turn.complete(turnEnd)
  // One history row for the agent, however many times it was synced.
  expect((await h.findAll({ type: 'Box', key: 'h-a1' })).length).toBe(1)
  // The Overview's tiles count it: one finished task, its tokens.
  const alts = (await h.findAll({ type: 'Svg' })).map(s => String(s.props.alt))
  expect(alts).toContain('Finished tasks: 1, of 1 run')
  expect(alts.some(a => a.startsWith('Tokens: 2.3k'))).toBe(true)
  expect(stored.history).toEqual([expect.objectContaining({ id: 'a1', status: 'completed', name: 'Scout Juniper' })])
  await h.unmount()
})

test('history saved in a previous session shows after session.start', async ($, on) => {
  const old = {
    id: 'old1', name: 'Scout Olive', role: 'Explore', type: 'Explore', description: 'Old mapping job', status: 'completed',
    model: 'claude-haiku-5-5', effort: '', steps: 4, tokensIn: 1000, tokensOut: 100, costUsd: 0.02, startedAt: 100, endedAt: 900,
  }
  engine(on, () => [], { history: [old] })
  await $.session.start(start)
  const h = await $.ui.mount({ ...HISTORY, surface: 'desktop' })
  expect(await h.find({ type: 'Text', text: /Old mapping job/ })).toBeTruthy()
  expect(await h.find({ type: 'Text', text: 'Scout Olive' })).toBeTruthy()
  await h.unmount()
})

test('Clear history asks first; Keep it keeps, Yes empties and saves', async ($, on) => {
  const old = {
    id: 'old1', name: 'Scout Olive', role: 'Explore', type: 'Explore', description: 'Old mapping job', status: 'completed',
    model: 'claude-haiku-5-5', effort: '', steps: 4, tokensIn: 1000, tokensOut: 100, costUsd: 0.02, startedAt: 100, endedAt: 900,
  }
  const stored = engine(on, () => [], { history: [old] })
  await $.session.start(start)
  const h = await $.ui.mount({ ...HISTORY, surface: 'desktop' })
  const P = { plugin: 'agent-crew', requestId: 'agent-crew-history' }

  await $.ui.press({ ...P, key: 'clear-ask' })
  expect(await h.find({ type: 'Button', text: 'Yes, clear history' })).toBeTruthy()
  await $.ui.press({ ...P, key: 'clear-no' })
  expect(await h.find({ type: 'Text', text: /Old mapping job/ })).toBeTruthy()
  expect(await h.find({ type: 'Button', text: 'Clear history' })).toBeTruthy()
  expect((stored.history as unknown[]).length).toBe(1)

  await $.ui.press({ ...P, key: 'clear-ask' })
  await $.ui.press({ ...P, key: 'clear-yes' })
  expect(await h.find({ type: 'Text', text: /No finished agents yet/ })).toBeTruthy()
  expect(stored.history).toEqual([])
  await h.unmount()
})

test('a max-effort agent card shows the effort warning', async ($, on) => {
  let agents: AgentInfo[] = []
  engine(on, () => agents)
  await $.session.start(start)
  await $.agent.spawn(spawn)
  agents = [info({ usage, cost: { usd: 0.03 }, lastRequest: { at: 1, model: 'claude-haiku-5-5', effort: 'max' } })]
  await $.turn.complete(turnEnd)

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /⚠ effort/ })).toBeTruthy()
  await ui.unmount()
})

// ---------- Fixes from the code review ----------

test('Clear finished keeps cleared agents off the crew, though the engine still lists them', async ($, on) => {
  let agents: AgentInfo[] = []
  engine(on, () => agents)
  await $.session.start(start)
  await $.agent.spawn(spawn)
  agents = [info({ status: 'completed', taskStatus: 'completed' })]
  await $.turn.complete(turnEnd)

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: 'Scout Juniper' })).toBeTruthy()
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew', key: 'clear' })
  await $.turn.complete(turnEnd)
  await $.turn.complete(turnEnd)
  expect(await ui.find({ type: 'Text', text: /Scout Juniper/ })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /No agents yet/ })).toBeTruthy()
  await ui.unmount()
})

test('an agent the engine stops listing while it ran is kept as stopped, not as a success', async ($, on) => {
  let agents: AgentInfo[] = []
  const stored = engine(on, () => agents)
  await $.session.start(start)
  await $.agent.spawn(spawn)
  agents = [info({})]
  await $.turn.complete(turnEnd)
  agents = [info({ id: 'other', status: 'running' })]
  await $.turn.complete(turnEnd)

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: '✗ Stopped' })).toBeTruthy()
  await ui.unmount()
  expect(stored.history).toEqual([expect.objectContaining({ id: 'a1', status: 'killed' })])
})

test('archiving keeps what another session already saved to the history', async ($, on) => {
  const elsewhere = {
    id: 'b9', name: 'Judge Quill', role: 'reviewer', type: 'code-reviewer', description: 'Review in another window', status: 'completed',
    model: 'claude-opus-5-5', effort: 'high', steps: 7, tokensIn: 5000, tokensOut: 400, costUsd: 0.2, startedAt: 1, endedAt: 2,
  }
  let agents: AgentInfo[] = []
  const stored = engine(on, () => agents)
  await $.session.start(start)
  // Another session saves its entry after this one started.
  stored.history = [elsewhere]
  await $.agent.spawn(spawn)
  agents = [info({ status: 'completed', taskStatus: 'completed' })]
  await $.turn.complete(turnEnd)

  expect((stored.history as { id: string }[]).map(entry => entry.id).sort()).toEqual(['a1', 'b9'])
  const h = await $.ui.mount({ ...HISTORY, surface: 'desktop' })
  expect(await h.find({ type: 'Text', text: 'Judge Quill' })).toBeTruthy()
  await h.unmount()
})

test('reopening the history pane drops a pending clear confirmation', async ($, on) => {
  const old = {
    id: 'old1', name: 'Scout Olive', role: 'Explore', type: 'Explore', description: 'Old mapping job', status: 'completed',
    model: 'claude-haiku-5-5', effort: '', steps: 4, tokensIn: 1000, tokensOut: 100, costUsd: 0.02, startedAt: 100, endedAt: 900,
  }
  engine(on, () => [], { history: [old] })
  await $.session.start(start)
  const h = await $.ui.mount({ ...HISTORY, surface: 'desktop' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-history', key: 'clear-ask' })
  expect(await h.find({ type: 'Button', text: 'Yes, clear history' })).toBeTruthy()
  await $.command.run({ command: 'crew-history', args: '' } as never)
  expect(await h.find({ type: 'Button', text: 'Yes, clear history' })).toBe(undefined)
  expect(await h.find({ type: 'Button', text: 'Clear history' })).toBeTruthy()
  await h.unmount()
})
