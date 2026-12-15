// Fixes from the pre-publication review: odd agent types, parallel spawns,
// agents the engine hasn't listed yet, workflow agents, bad saved data,
// hostile share codes, and the seal's upgrade and mark rules.

import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'
import { DEFAULT_STYLES, modelColor, parseModel, pickName, prettyEffort, roleOf, styleOf, typicalFor } from '../hooks/roles'
import { decodeLook, encodeLook } from '../hooks/looks'
import { BASE_LOOK } from '../hooks/wardrobe/legacy'
import { isEnvelope, seal } from '../hooks/seal'
import { held, put } from './sealed'

// ---- pure ----

test('agent types named like Object methods are not styles', () => {
  for (const type of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
    const role = roleOf(type, DEFAULT_STYLES)
    expect(role).toBe('other')
    expect(typeof pickName(styleOf(role, DEFAULT_STYLES), 0)).toBe('string')
    expect(typicalFor(type, {})).toBe(12)
  }
  expect(modelColor('claude-constructor-1')).toBe(undefined)
  expect(modelColor('claude-opus-5-5')).toBe('#B04FC4')
})

test('a style saved without its fields still gives a name and label', () => {
  const broken = { Explore: { color: 5 } } as never
  const style = styleOf('Explore', broken)
  expect(style.label).toBe('Explore')
  expect(style.names).toEqual([])
  expect(pickName(style, 0)).toBe('Explore')
})

test('model and effort text survive odd values', () => {
  expect(parseModel(undefined as never)).toBe(undefined)
  expect(parseModel(7 as never)).toBe(undefined)
  expect(prettyEffort('32000')).toBe('32000')
  expect(prettyEffort('high')).toBe('▮▮▮▯▯ high')
})

test('share-code labels lose control and bidi characters, and huge codes are refused fast', () => {
  const code = encodeLook(BASE_LOOK, { label: 'Ev\u001b[31mil‮gnirts\nX' })
  const decoded = decodeLook(code)
  expect(decoded.ok).toBe(true)
  if (decoded.ok) expect(decoded.label).toBe('Ev[31milgnirtsX')

  // Emoji joined by U+200D stay whole.
  const family = decodeLook(encodeLook(BASE_LOOK, { label: '👩‍🚀 crew' }))
  expect(family.ok && family.label).toBe('👩‍🚀 crew')

  const started = performance.now()
  expect(decodeLook('x' + '" '.repeat(100_000) + 'y').ok).toBe(false)
  expect(performance.now() - started).toBeLessThan(200)
})

// ---- in the mod ----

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
const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const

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

type World = { stored: Record<string, unknown>; raw: (key: string) => unknown; clock: { now: number } }

function engine(on: On, agents: () => AgentInfo[], entries: Record<string, unknown> = {}): World {
  const stored: Record<string, unknown> = {}
  const versions: Record<string, number> = {}
  for (const [key, value] of Object.entries(entries)) {
    put(stored, key, value)
    versions[key] = 1
  }
  const clock = { now: 1_765_000_000_000 }
  mock.clock(on, { now: clock.now })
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
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('turn.complete', () => ({ text: '' }) as never)
  let spawned = 0
  on('agent.spawn', () => {
    spawned += 1
    return { model: 'claude-haiku-5-5', agentId: `s${spawned}` }
  })
  on('agent.list', () => ({ value: agents() }))

  return { stored, raw: key => held(stored, key), clock }
}

const spawn = (over: Record<string, unknown> = {}) => ({ prompt: 'look', description: 'Find auth handlers', subagentType: 'Explore', ...over }) as never
const turnEnd = (agentId: string, isAborted = false) => ({ answer: '', durationMs: 1, isAborted, turnId: 't', agentId }) as never

test('agents started together each get their own name', async ($, on) => {
  engine(on, () => [])
  await $.session.start(start)
  await Promise.all([$.agent.spawn(spawn()), $.agent.spawn(spawn()), $.agent.spawn(spawn())])

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  const style = styleOf('Explore', DEFAULT_STYLES)
  const shown: string[] = []
  for (let n = 0; n < 3; n += 1) if (await ui.find({ type: 'Text', text: pickName(style, n) })) shown.push(pickName(style, n))
  await ui.unmount()
  expect(shown.length).toBe(3)
})

test('an agent type named constructor still gets a card, and the crew keeps updating', async ($, on) => {
  let agents: AgentInfo[] = []
  engine(on, () => agents)
  await $.session.start(start)
  await $.agent.spawn(spawn({ subagentType: 'constructor' }))
  await $.agent.spawn(spawn())
  agents = [info({ id: 's1', type: 'constructor' }), info({ id: 's2', status: 'completed' })]
  await $.turn.complete(turnEnd('s2'))

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Done/ })).toBeTruthy()
  await ui.unmount()
})

test('a new agent the engine has not listed yet is not marked stopped', async ($, on) => {
  const w = engine(on, () => [])
  await $.session.start(start)
  await $.agent.spawn(spawn())
  await $.turn.complete(turnEnd('s1'))

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Stopped/ })).toBeFalsy()
  await ui.unmount()
  expect(w.stored.history).toBe(undefined)
})

test("a workflow's agent ends with its own turn, as done, with XP", async ($, on) => {
  const w = engine(on, () => [])
  await $.session.start(start)
  await $.agent.spawn(spawn({ workflow: { runId: 'wf_1' } }))
  await $.turn.complete(turnEnd('s1'))

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /Done/ })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /Stopped/ })).toBeFalsy()
  await ui.unmount()
  expect(w.stored.history).toEqual([expect.objectContaining({ id: 's1', status: 'completed' })])
  expect(Object.keys((w.stored.progress as { awards: object }).awards)).toEqual(['s1'])
})

test('garbage in the saved history, styles and step counts never breaks the panes', async ($, on) => {
  engine(on, () => [], {
    history: [{ id: 'x' }, 5, null, { id: 'y', model: 7, tokensIn: 'lots', costUsd: -3, status: 'weird' }, { noId: true }],
    styles: { Explore: 'nope', Plan: { color: 3 } },
    typical: { Explore: 'many', Plan: -2, constructor: 9 },
  })
  await $.session.start(start)
  for (const target of [HISTORY, CREW]) {
    for (const surface of ['desktop', 'terminal'] as const) {
      const ui = await $.ui.mount({ ...target, surface })
      expect(await ui.find({ type: 'Text' })).toBeTruthy()
      await ui.unmount()
    }
  }
})

test('a session that starts while another is still signing old values marks nothing', async ($, on) => {
  // Another session has signed progress but not yet the rest, nor written sealedSince.
  const w = engine(on, () => [], {
    progress: seal('progress', { awards: {}, firsts: [], streak: { day: '', count: 0 } }),
    unlocks: ['crew-4'],
    history: [],
  })
  await $.session.start(start)

  expect(isEnvelope(w.raw('unlocks')) && (w.raw('unlocks') as { m?: unknown }).m).toBeFalsy()
  expect(typeof w.stored.sealedSince).toBe('number')
  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /MODDED/ })).toBeFalsy()
  await ui.unmount()
})

test('the mark spreads to every saved value, so deleting the edited one keeps it', async ($, on) => {
  const signed = seal('unlocks', ['crew-4'])
  const w = engine(on, () => [], {
    sealedSince: 1,
    unlocks: { ...signed, v: ['crew-4', 'runs-100'] },
    history: seal('history', []),
    styles: seal('styles', {}),
  })
  await $.session.start(start)

  for (const key of ['unlocks', 'history', 'styles']) {
    const env = w.raw(key)
    expect(isEnvelope(env) && env.m?.keys).toContain('unlocks')
  }

  // The edited value deleted: the mark is still in the others.
  delete w.stored.unlocks
  await $.session.start(start)
  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /MODDED/ })).toBeTruthy()
  await ui.unmount()
})
