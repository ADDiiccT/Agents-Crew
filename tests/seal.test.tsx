import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'
import { canonical, isEnvelope, moddedWhat, open, seal, sealingBegun, sha256 } from '../hooks/seal'
import { held, put } from './sealed'

// ---- pure ----

test('sha256 matches the standard test vectors', () => {
  expect(sha256('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  expect(sha256('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
    '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
  )
  // Multi-byte text is hashed as UTF-8.
  expect(sha256('ð')).toBe(sha256('ð'))
})

test('canonical JSON ignores key order and undefined fields', () => {
  expect(canonical({ b: 1, a: [1, { d: 2, c: undefined }] })).toBe(canonical({ a: [1, { d: 2 }], b: 1 }))
})

test('a sealed value opens clean; an edited one is caught', () => {
  const env = seal('unlocks', ['crew-4'])
  expect(isEnvelope(env)).toBe(true)
  expect(open('unlocks', env, true, 5)).toEqual({ value: ['crew-4'], ok: true, modded: undefined })

  const edited = { ...env, v: ['crew-4', 'runs-100'] }
  const o = open('unlocks', edited, true, 5)
  expect(o.ok).toBe(false)
  expect(o.value).toEqual(['crew-4', 'runs-100'])
  expect(o.modded).toEqual({ since: 5, keys: ['unlocks'] })

  // A signature from another key doesn't fit.
  expect(open('styles', env, true, 5).ok).toBe(false)
})

test('the mark travels with the envelope and cannot be dropped quietly', () => {
  const marked = seal('progress', { awards: {} }, { since: 1, keys: ['unlocks'] })
  expect(open('progress', marked, true, 9)).toEqual({ value: { awards: {} }, ok: true, modded: { since: 1, keys: ['unlocks'] } })

  const { m: _dropped, ...unmarked } = marked
  const o = open('progress', unmarked, true, 9)
  expect(o.ok).toBe(false)
  expect(o.modded).toEqual({ since: 9, keys: ['progress'] })
})

test('an unsigned value is trusted only before sealing began', () => {
  expect(open('history', [], false, 3)).toEqual({ value: [], ok: true })
  expect(open('history', [], true, 3)).toEqual({ value: [], ok: false, modded: { since: 3, keys: ['history'] } })
  expect(open('history', undefined, true, 3).ok).toBe(true)
  expect(sealingBegun(undefined, [[], undefined])).toBe(false)
  expect(sealingBegun(undefined, [seal('history', [])])).toBe(true)
  expect(sealingBegun(1, [])).toBe(true)
})

test('moddedWhat names what changed', () => {
  expect(moddedWhat({ since: 0, keys: ['unlocks'] })).toBe('milestone unlocks')
  expect(moddedWhat({ since: 0, keys: ['progress', 'styles', 'unlocks'] })).toBe('XP, role looks and milestone unlocks')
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
const EDITOR = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style', props: paneProps } as const
const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const

function engine(on: On, entries: Record<string, unknown> = {}): { stored: Record<string, unknown>; raw: (key: string) => unknown } {
  const stored: Record<string, unknown> = {}
  const versions: Record<string, number> = {}
  for (const [key, value] of Object.entries(entries)) {
    put(stored, key, value)
    versions[key] = 1
  }
  mock.clock(on, { now: 1_765_000_000_000 })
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
  on('agent.list', () => ({ value: [] }))

  return { stored, raw: key => held(stored, key) }
}

test('values saved before the seal are signed once, with no badge', async ($, on) => {
  const w = engine(on, { unlocks: ['crew-4'], history: [] })
  await $.session.start(start)

  expect(isEnvelope(w.raw('unlocks'))).toBe(true)
  expect(isEnvelope(w.raw('history'))).toBe(true)
  expect(w.stored.unlocks).toEqual(['crew-4'])
  expect(typeof w.stored.sealedSince).toBe('number')

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /MODDED/ })).toBeFalsy()
  await ui.unmount()
})

test('an unlock added by hand keeps working but marks the crew Modded, for good', async ($, on) => {
  // A store the mod sealed, then someone added a legendary milestone by hand.
  const signed = seal('unlocks', ['crew-4'])
  const w = engine(on, { sealedSince: 1, unlocks: { ...signed, v: ['crew-4', 'runs-100'] } })
  await $.session.start(start)

  // The edit is kept (cheating is allowed) …
  expect(w.stored.unlocks).toEqual(['crew-4', 'runs-100'])
  // … and the envelope is signed again with the mark inside it.
  const env = w.raw('unlocks')
  expect(isEnvelope(env) && env.m?.keys).toEqual(['unlocks'])
  expect(open('unlocks', env, true, 0).ok).toBe(true)

  const ui = await $.ui.mount({ ...CREW, surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /MODDED/ })).toBeTruthy()
  await ui.unmount()

  const ed = await $.ui.mount({ ...EDITOR, surface: 'desktop' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'screen-goals' })
  expect(await ed.find({ type: 'Text', text: /Modded since .*milestone unlocks changed outside Agent Crew/ })).toBeTruthy()
  await ed.unmount()
})

test('stripping the envelope off a value is caught too', async ($, on) => {
  const w = engine(on, { sealedSince: 1, styles: seal('styles', {}), history: [{ id: 'fake' }] })
  await $.session.start(start)

  const env = w.raw('history')
  expect(isEnvelope(env) && env.m?.keys).toEqual(['history'])
  const ui = await $.ui.mount({ ...CREW, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /MODDED/ })).toBeTruthy()
  await ui.unmount()
})
