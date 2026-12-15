// Task text in the crew history: the level (full / short / hidden) applies
// when a run is saved, so hidden text is never written; it also masks what the
// History pane and the CSV show of runs saved before; Erase task text only
// strips the text from every kept run, signed again by the mod (no Modded
// badge), with the runs, day totals and XP kept; and the level is saved.
import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

import { open } from '../hooks/seal'
import { SHORT_TASK, runsCsv, taskText } from '../hooks/history/stats'
import { held, put, putAsMod } from './sealed'

type Found = { type: string; key: string | undefined; props: Record<string, unknown>; text: string }
type Query = { type?: string; key?: string; text?: string | RegExp }
type UI = {
  find: (q: Query) => Promise<Found | undefined>
  findAll: (q: Query) => Promise<Found[]>
  press: (t: { key: string }) => Promise<unknown>
  unmount: () => Promise<void>
}
type Run = { id: string; description: string } & Record<string, unknown>

const NOW = new Date(2026, 11, 15, 12, 0, 0).getTime()
const LONG = 'Find every place the login form posts the password and list them all'
const SHORT = `${LONG.slice(0, SHORT_TASK).trimEnd()}…`

const HISTORY = 'agent-crew-history'
const pane = (surface: 'desktop' | 'terminal', requestId = HISTORY) =>
  ({
    plugin: 'agent-crew',
    component: 'Pane',
    requestId,
    surface,
    props: { title: 'Agent Crew', isFocused: false, bodyColumns: 140, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} },
  }) as never
const start = (surface: 'desktop' | 'terminal' = 'desktop') => ({ cwd: '/work/demo', surface, isInteractive: true }) as const

function sampleRuns(count = 6): Run[] {
  return Array.from({ length: count }, (_, i) => {
    const endedAt = NOW - i * 3_600_000 - 60_000
    return {
      id: `r${i}`,
      name: `Agent ${i}`,
      role: 'Explore',
      type: 'Explore',
      description: i === 0 ? LONG : `Task number ${i}`,
      status: 'completed',
      model: 'claude-haiku-5-5',
      effort: '',
      steps: 3,
      tokensIn: 10_000,
      tokensOut: 1_000,
      cacheRead: 0,
      cacheWrite: 0,
      costUsd: 0.05,
      project: 'demo',
      startedAt: endedAt - 30_000,
      endedAt,
    }
  })
}

function info(over: Partial<AgentInfo>): AgentInfo {
  return {
    id: 'a1',
    description: LONG,
    type: 'Explore',
    status: 'running',
    kind: 'local_agent',
    taskStatus: 'running',
    label: LONG,
    startTime: NOW,
    cwd: '/',
    tokenCount: 0,
    tokenSamples: [],
    hasRow: true,
    ...over,
  }
}

/** The engine beneath the mod: a store that keeps signed envelopes, the clock, the agents. */
function engine(on: On, seed: Record<string, unknown> = {}, agents: () => AgentInfo[] = () => []) {
  const world = { stored: {} as Record<string, unknown>, toasts: [] as string[], writes: [] as { path: string; text: string }[] }
  for (const [key, value] of Object.entries(seed)) putAsMod(world.stored, key, value)
  mock.clock(on, { now: NOW })
  on('store.get', (_, e) => (e.isVersioned ? ({ value: held(world.stored, e.key), version: 1 }) as never : { value: held(world.stored, e.key) }))
  on('store.set', (_, e) => {
    put(world.stored, e.key, e.value)
    return { value: { isSet: true, version: 2 } }
  })
  on('store.keys', () => ({ value: Object.keys(world.stored) }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', (_, e) => {
    world.toasts.push(String((e as { text?: string }).text ?? ''))
    return { value: undefined } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.root', () => ({ value: '/work/demo' }) as never)
  on('fs.write', (_, e) => {
    world.writes.push({ path: e.path, text: e.text })
    return { value: undefined } as never
  })
  on('turn.complete', () => ({ text: '' }) as never)
  on('agent.spawn', () => ({ model: 'claude-haiku-5-5', agentId: 'a1' }))
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: agents() }))
  return world
}

const PROGRESS = { awards: { x: { role: 'Explore', xp: 900, at: 1, why: [] } }, firsts: [], streak: { day: '', count: 0 } }
const runRowText = async (ui: UI, id: string): Promise<string> => {
  const row = await ui.findAll({ type: 'Text' })
  // The row's first line holds the name and the task.
  return row.map(t => t.text).find(t => t.includes(`Agent ${id.slice(1)}`)) ?? ''
}

// ---------------------------------------------------------------- the pure rule

test('taskText keeps all, the first 40 characters, or nothing; twice is the same as once', () => {
  expect(taskText(LONG, 'off')).toBe(LONG)
  expect(taskText(LONG, 'short')).toBe(SHORT)
  expect(Array.from(taskText(LONG, 'short')).length).toBeLessThanOrEqual(SHORT_TASK + 1)
  expect(taskText(taskText(LONG, 'short'), 'short')).toBe(SHORT)
  expect(taskText('Map the repo', 'short')).toBe('Map the repo')
  expect(taskText(LONG, 'hidden')).toBe('')
  expect(taskText(undefined, 'off')).toBe('')
  // Emoji are never cut in half.
  const emoji = '🦀'.repeat(50)
  expect(taskText(emoji, 'short')).toBe(`${'🦀'.repeat(SHORT_TASK)}…`)
})

test('the CSV keeps its description column, with the task text at the level', () => {
  const runs = sampleRuns() as never[]
  const cells = (csv: string) => csv.split('\r\n').filter(Boolean)
  expect(cells(runsCsv(runs, 'off'))[1]).toContain(LONG)
  expect(cells(runsCsv(runs, 'short'))[1]).toContain(SHORT)
  expect(cells(runsCsv(runs, 'short'))[1]).not.toContain(LONG)
  const hidden = cells(runsCsv(runs, 'hidden'))
  expect(hidden[0]!.endsWith(',description')).toBe(true)
  expect(hidden.slice(1).every(line => line.endsWith(','))).toBe(true)
  expect(hidden.join('\n')).not.toMatch(/Task number|login/)
})

// ---------------------------------------------------------------- at capture

for (const [level, want] of [
  ['off', LONG],
  ['short', SHORT],
  ['hidden', ''],
] as const) {
  test(`a run that ends with task text ${level} saves ${level === 'hidden' ? 'no task text' : level === 'short' ? 'the first 40 characters' : 'the whole task'}`, async ($, on) => {
    let agents: AgentInfo[] = []
    const w = engine(on, level === 'off' ? {} : { taskPrivacy: level }, () => agents)
    await $.session.start(start())
    await $.agent.spawn({ prompt: 'look', description: LONG, subagentType: 'Explore' } as never)
    agents = [info({ status: 'completed', taskStatus: 'completed' })]
    await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: 'a1' } as never)

    const saved = w.stored.history as Run[]
    expect(saved.length).toBe(1)
    expect(saved[0]!.description).toBe(want)
    if (level !== 'off') expect(JSON.stringify(held(w.stored, 'history'))).not.toContain(LONG)
  })
}

// ---------------------------------------------------------------- the pane and the CSV

test('the Runs chip steps full → short → hidden, masking runs saved before at once, and the CSV with them', async ($, on) => {
  const w = engine(on, { history: sampleRuns(), progress: PROGRESS })
  await $.session.start(start())
  const ui = (await $.ui.mount(pane('desktop'))) as unknown as UI
  await ui.press({ key: 'tab-runs' })

  expect((await ui.find({ type: 'Button', key: 'task-privacy' }))?.props.label).toBe('Task text: full')
  expect(await runRowText(ui, 'r0')).toContain(LONG)

  await ui.press({ key: 'task-privacy' })
  expect((await ui.find({ type: 'Button', key: 'task-privacy' }))?.props.label).toBe('Task text: short')
  expect(await runRowText(ui, 'r0')).toContain(SHORT)
  expect(await runRowText(ui, 'r0')).not.toContain(LONG)
  expect(w.toasts.at(-1)).toMatch(/^Task text: short\./)

  await ui.press({ key: 'task-privacy' })
  expect((await ui.find({ type: 'Button', key: 'task-privacy' }))?.props.label).toBe('Task text: hidden')
  expect(await runRowText(ui, 'r0')).toContain('task hidden')
  expect(await ui.find({ type: 'Text', text: /login form|Task number/ })).toBe(undefined)
  // Overview's latest runs are masked too.
  await ui.press({ key: 'tab-overview' })
  expect(await ui.find({ type: 'Text', text: /login form|Task number/ })).toBe(undefined)

  // Saved runs still hold their text (masked, not erased) until Erase.
  expect((w.stored.history as Run[])[0]!.description).toBe(LONG)
  await ui.press({ key: 'export' })
  expect(w.writes.length).toBe(1)
  expect(w.writes[0]!.text).not.toMatch(/login form|Task number/)
  expect(w.writes[0]!.text.split('\r\n').filter(Boolean).length).toBe(7)

  await ui.press({ key: 'tab-runs' })
  await ui.press({ key: 'task-privacy' })
  expect((await ui.find({ type: 'Button', key: 'task-privacy' }))?.props.label).toBe('Task text: full')
  expect(await runRowText(ui, 'r0')).toContain(LONG)
  await ui.unmount()
})

test('the terminal shows the chip and masks the one-line rows', async ($, on) => {
  engine(on, { history: sampleRuns(), taskPrivacy: 'hidden' })
  await $.session.start(start('terminal'))
  const ui = (await $.ui.mount(pane('terminal'))) as unknown as UI
  await ui.press({ key: 'tab-runs' })
  expect((await ui.find({ type: 'Button', key: 'task-privacy' }))?.props.label).toBe('Task text: hidden')
  expect(await ui.find({ type: 'Text', text: /login form|Task number/ })).toBe(undefined)
  expect(await ui.find({ type: 'Text', text: /task hidden/ })).toBeTruthy()
  await ui.unmount()
})

test('with no runs yet, the chip shows under the empty state, so the level can be set first', async ($, on) => {
  const w = engine(on)
  await $.session.start(start())
  const ui = (await $.ui.mount(pane('desktop'))) as unknown as UI
  expect(await ui.find({ type: 'Text', text: /No crew stats yet/ })).toBeTruthy()
  await ui.press({ key: 'task-privacy' })
  await ui.press({ key: 'task-privacy' })
  expect(w.stored.taskPrivacy).toBe('hidden')
  await ui.unmount()
})

// ---------------------------------------------------------------- the setting is saved

test('the level is saved in the store and read back by the next session', async ($, on) => {
  const w = engine(on, { history: sampleRuns() })
  await $.session.start(start())
  const ui = (await $.ui.mount(pane('desktop'))) as unknown as UI
  await ui.press({ key: 'tab-runs' })
  await ui.press({ key: 'task-privacy' })
  expect(w.stored.taskPrivacy).toBe('short')
  await ui.unmount()
})

test('a saved level is used from the start of a session; anything unknown reads as full', async ($, on) => {
  engine(on, { history: sampleRuns(), taskPrivacy: 'short' })
  await $.session.start(start())
  const ui = (await $.ui.mount(pane('desktop'))) as unknown as UI
  await ui.press({ key: 'tab-runs' })
  expect((await ui.find({ type: 'Button', key: 'task-privacy' }))?.props.label).toBe('Task text: short')
  expect(await runRowText(ui, 'r0')).toContain(SHORT)
  await ui.unmount()
})

test('a malformed saved level reads as full', async ($, on) => {
  engine(on, { history: sampleRuns(), taskPrivacy: { level: 'weird' } })
  await $.session.start(start())
  const ui = (await $.ui.mount(pane('desktop'))) as unknown as UI
  await ui.press({ key: 'tab-runs' })
  expect((await ui.find({ type: 'Button', key: 'task-privacy' }))?.props.label).toBe('Task text: full')
  await ui.unmount()
})

// ---------------------------------------------------------------- erase

test('Erase task text only strips every kept run, keeps runs, totals and XP, and the seal stays whole', async ($, on) => {
  const w = engine(on, { history: sampleRuns(), progress: PROGRESS, sealedSince: 1 })
  await $.session.start(start())
  const days = JSON.stringify(w.stored.days)
  const progress = JSON.stringify(w.stored.progress)
  expect(days).toContain('"runs":6')

  const ui = (await $.ui.mount(pane('desktop'))) as unknown as UI
  await ui.press({ key: 'clear-ask' })
  expect(await ui.find({ type: 'Button', key: 'erase-tasks' })).toBeTruthy()
  // The clear question's own buttons are unchanged.
  expect((await ui.findAll({ type: 'Button' })).map(b => b.key ?? '').filter(k => k.startsWith('clear-'))).toEqual(['clear-export', 'clear-yes', 'clear-no'])
  await ui.press({ key: 'erase-tasks' })

  const saved = w.stored.history as Run[]
  expect(saved.length).toBe(6)
  expect(saved.every(r => r.description === '')).toBe(true)
  expect(saved.map(r => r.id)).toEqual(sampleRuns().map(r => r.id))
  expect(JSON.stringify(w.stored.days)).toBe(days)
  expect(JSON.stringify(w.stored.progress)).toBe(progress)
  expect(w.toasts.at(-1)).toBe('Task text erased from 6 runs. Runs, totals and XP are kept.')

  // Signed by the mod: it opens clean, with no mark.
  const env = held(w.stored, 'history')
  const opened = open('history', env, true, NOW)
  expect(opened.ok).toBe(true)
  expect(opened.modded).toBe(undefined)

  // Back on the tabs; the pane shows no task text; nothing left to erase.
  expect(await ui.find({ type: 'Button', key: 'tab-overview' })).toBeTruthy()
  expect(await ui.find({ type: 'Text', text: /login form|Task number/ })).toBe(undefined)
  await ui.press({ key: 'clear-ask' })
  expect(await ui.find({ type: 'Button', key: 'erase-tasks' })).toBe(undefined)
  await ui.press({ key: 'clear-no' })
  await ui.unmount()

  // The next start checks every seal: nothing changed outside the mod, so no Modded badge.
  await $.session.start(start())
  expect(open('history', held(w.stored, 'history'), true, NOW).modded).toBe(undefined)
  const crew = (await $.ui.mount(pane('desktop', 'agent-crew'))) as unknown as UI
  expect(await crew.find({ type: 'Text', text: /MODDED/ })).toBe(undefined)
  await crew.unmount()
})
