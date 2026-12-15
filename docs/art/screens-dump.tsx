// Not a test of the suite: docs/art/make-screens.mjs copies this file into a
// scratch copy of the mod as tests/screens.test.tsx, runs it there with
// `claude plugin test`, and reads the render trees it prints between
// @@DUMP@@ and @@END@@. The trees are the mod's real drawings (the same ones
// the app gets), seeded with a mid-game crew.
import { test, mock } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'
import { held, put, putAsMod } from './sealed'
import { xpForLevel } from '../hooks/xp'
import { DEFAULT_STYLES } from '../hooks/roles'

type UI = { press: (t: { key: string }) => Promise<unknown>; input: (t: { key: string; text: string }) => Promise<unknown>; drawn: () => Promise<unknown>; unmount: () => Promise<void> }
const pane = (requestId: string, title: string, surface: string, columns: number, rows: number) =>
  ({ plugin: 'agent-crew', component: 'Pane', requestId, surface, props: { title, isFocused: false, bodyColumns: columns, placement: 'dock', scroll: { offset: 0, bodyRows: rows }, view: {} } }) as never
const room = (surface: string, columns: number, rows: number) => pane('agent-crew-style', 'Agent Crew · Dressing room', surface, columns, rows)
const crew = (surface: string, columns: number, rows: number) => pane('agent-crew', 'Agent Crew', surface, columns, rows)

const DESK: [number, number] = [108, 40]
const SIDE: [number, number] = [84, 30]
const TERM: [number, number] = [96, 30]

function info(over: Partial<AgentInfo>): AgentInfo {
  return { id: 'a1', description: '', type: 'Explore', status: 'running', kind: 'local_agent', taskStatus: 'running', label: '', startTime: 0, cwd: '/', tokenCount: 0, tokenSamples: [], hasRow: true, ...over }
}

function engine(on: On, agents: () => AgentInfo[]) {
  const stored: Record<string, unknown> = {}
  putAsMod(stored, 'progress', {
    awards: {
      a: { role: 'Explore', xp: xpForLevel(7) + 200, at: 1, why: [] },
      e: { role: 'researcher', xp: xpForLevel(3) + 120, at: 1, why: [] },
      b: { role: 'Plan', xp: xpForLevel(5) + 40, at: 1, why: [] },
      c: { role: 'general-purpose', xp: xpForLevel(4), at: 1, why: [] },
      d: { role: 'reviewer', xp: xpForLevel(3), at: 1, why: [] },
    },
    firsts: [],
    streak: { day: '', count: 5 },
  })
  putAsMod(stored, 'unlocks', ['runs-25', 'night-owl', 'first-opus', 'full-crew'])
  const ex = DEFAULT_STYLES.Explore!
  putAsMod(stored, 'styles', {
    Explore: { ...ex, look: { ...ex.look, hat: 'adventure-trail-cap', outfit: 'adventure-khaki-vest', back: 'adventure-backpack', pet: 'adventure-pup', background: 'japanese-bamboo-grove' } },
  })
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) => (e.isVersioned ? ({ value: held(stored, e.key), version: 1 }) as never : { value: held(stored, e.key) }))
  on('store.set', (_, e) => {
    put(stored, e.key, e.value)
    return { value: { isSet: true, version: 2 } }
  })
  on('store.keys', () => ({ value: Object.keys(stored) }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.complete', () => ({ text: '' }) as never)
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: agents() }))
}

const usage = (model: string, i: number, o: number) => [{ model, input_tokens: i, output_tokens: o, cache_read_input_tokens: i * 3, cache_creation_input_tokens: 0 }] as never

test('screens', async ($, on) => {
  let agents: AgentInfo[] = []
  const models: Record<string, string> = { Explore: 'claude-haiku-5-5', Plan: 'claude-opus-5-5', 'general-purpose': 'claude-sonnet-5-5' }
  let n = 0
  engine(on, () => agents)
  on('agent.spawn', (_, e) => {
    n += 1
    const ev = e as unknown as { subagentType: string }
    return { model: models[ev.subagentType] ?? 'claude-sonnet-5-5', agentId: `a${n}` }
  })
  const out: Record<string, unknown> = {}

  // ---- the dressing room, desktop
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true } as const)
  const ui = (await $.ui.mount(room('desktop', ...DESK))) as unknown as UI
  out.room = await ui.drawn()
  // Three presets, each saved with a different hat tried on.
  for (const [tile, name] of [['tile-fantasy-wizard-hat', 'Wizard'], ['tile-scifi-space-helmet', 'Space scout'], ['tile-cozy-beanie', 'Night shift']]) {
    await ui.press({ key: tile! })
    await ui.press({ key: 'screen-presets' })
    await ui.input({ key: 'preset-name', text: name! })
    await ui.press({ key: 'back' })
  }
  await ui.press({ key: 'screen-goals' })
  out.goals = await ui.drawn()
  await ui.press({ key: 'back' })
  // An unsaved change: the pith helmet tried on over the saved trail cap.
  await ui.press({ key: 'tile-adventure-pith' })
  out.dirty = await ui.drawn()
  await ui.unmount()
  const side = (await $.ui.mount(room('desktop', ...SIDE))) as unknown as UI
  await side.press({ key: 'screen-presets' })
  out.presets = await side.drawn()
  await side.press({ key: 'back' })
  await side.press({ key: 'screen-role' })
  out.role = await side.drawn()
  await side.press({ key: 'back' })
  await side.unmount()

  // ---- a crew at work
  const jobs: [string, string, string][] = [
    ['Explore', 'Find the auth handlers', 'Grep'],
    ['Plan', 'Plan the session refactor', 'Read'],
    ['general-purpose', 'Run the test suite', 'Bash'],
  ]
  for (const [type, description] of jobs) await $.agent.spawn({ prompt: 'x', description, subagentType: type } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/src/auth/session.ts', agentId: 'a1' } as never)
  await $.tool.call({ tool: 'Grep', pattern: 'verifyToken', agentId: 'a1' } as never)
  await $.tool.call({ tool: 'Read', file_path: '/repo/docs/architecture.md', agentId: 'a2' } as never)
  await $.tool.call({ tool: 'Bash', command: 'npm test -- auth', agentId: 'a3' } as never)
  agents = [
    info({ id: 'a1', type: 'Explore', description: jobs[0]![1], label: jobs[0]![1], usage: usage('claude-haiku-5-5', 9200, 1400), cost: { usd: 0.02 }, lastRequest: { at: 1, model: 'claude-haiku-5-5', effort: 'medium' } } as never),
    info({ id: 'a2', type: 'Plan', description: jobs[1]![1], label: jobs[1]![1], usage: usage('claude-opus-5-5', 18400, 3100), cost: { usd: 0.41 }, lastRequest: { at: 1, model: 'claude-opus-5-5', effort: 'high' } } as never),
    info({ id: 'a3', type: 'general-purpose', description: jobs[2]![1], label: jobs[2]![1], status: 'completed', taskStatus: 'completed', usage: usage('claude-sonnet-5-5', 12800, 2200), cost: { usd: 0.09 }, lastRequest: { at: 1, model: 'claude-sonnet-5-5', effort: 'medium' } } as never),
  ]
  for (const id of ['a1', 'a2', 'a3']) await $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId: id } as never)
  const cd = (await $.ui.mount(crew('desktop', 72, 40))) as unknown as UI
  out.crewDesktop = await cd.drawn()
  await cd.unmount()

  // ---- the terminal
  const ct = (await $.ui.mount(crew('terminal', 60, 34))) as unknown as UI
  out.crewTerm = await ct.drawn()
  await ct.unmount()
  const rt = (await $.ui.mount(room('terminal', ...TERM))) as unknown as UI
  out.roomTerm = await rt.drawn()
  await rt.press({ key: 'screen-goals' })
  out.goalsTerm = await rt.drawn()
  await rt.press({ key: 'back' })
  await rt.unmount()

  console.log('@@DUMP@@' + JSON.stringify(out) + '@@END@@')
})
