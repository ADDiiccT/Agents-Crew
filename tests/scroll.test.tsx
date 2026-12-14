// The dressing room must stay scrollable: a minimized desktop widget (which
// clicks and the wheel may not reach) gets a glance instead of the whole
// locker, and the terminal marks the part under the header as the scroller.
import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { held, put, putAsMod } from './sealed'

const props = (placement: 'dock' | 'widget') =>
  ({
    title: 'Agent Crew · Dressing room',
    isFocused: false,
    bodyColumns: 80,
    placement,
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  }) as const
const EDITOR = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style' } as const
const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const

function engine(on: On) {
  const stored: Record<string, unknown> = {}
  const versions: Record<string, number> = {}
  mock.clock(on, { now: 10_000 })
  on('store.get', (_, e) => (e.isVersioned ? ({ value: held(stored, e.key), version: versions[e.key] ?? 0 }) as never : { value: held(stored, e.key) }))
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
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] }))
}

test('a minimized dressing room draws a glance, not the whole locker', async ($, on) => {
  engine(on)
  await $.session.start(start)
  const ui = await $.ui.mount({ ...EDITOR, props: props('widget'), surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /expand to edit/ })).toBeTruthy()
  expect(await ui.find({ type: 'Button', key: 'tab-hat' })).toBe(undefined)
  expect((await ui.findAll({ type: 'Button' })).length).toBe(0)
  await ui.unmount()

  const docked = await $.ui.mount({ ...EDITOR, props: props('dock'), surface: 'desktop' })
  expect(await docked.find({ type: 'Button', key: 'tab-hat' })).toBeTruthy()
  await docked.unmount()
})

test('in the terminal everything under the header scrolls', async ($, on) => {
  engine(on)
  await $.session.start(start)
  const ui = await $.ui.mount({ ...EDITOR, props: props('dock'), surface: 'terminal' })
  const body = await ui.find({ type: 'Box', key: 'locker-body' })
  expect(body?.props.overflowY).toBe('scroll')
  expect(await ui.find({ type: 'Button', key: 'tab-hat' })).toBeTruthy()
  await ui.unmount()
})
