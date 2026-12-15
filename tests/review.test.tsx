import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

import { decodeLook, encodeLook } from '../hooks/looks'
import { itemSvg, lookSvg } from '../hooks/art'
import { ALL_ITEMS } from '../hooks/wardrobe/index'
import { SLOTS } from '../hooks/wardrobe/canvas'
import { BASE_LOOK } from '../hooks/wardrobe/legacy'
import type { Look } from '../types'
import { held, put, putAsMod } from './sealed'

const paneProps = {
  title: 'Agent Crew',
  isFocused: false,
  bodyColumns: 60,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 1000 },
  view: {},
} as const
const EDITOR = { plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style', props: paneProps } as const
const start = { cwd: '/', surface: 'desktop', isInteractive: true } as const

// A versioned in-memory store; `bump` writes as another session would.
function engine(on: On, entries: Record<string, unknown> = {}) {
  const stored: Record<string, unknown> = { ...entries }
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
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] }))
  const bump = (key: string, value: unknown) => {
    putAsMod(stored, key, value)
    versions[key] = (versions[key] ?? 0) + 1
  }

  return { stored, bump }
}

test('styling a role keeps a role another session styled meanwhile', async ($, on) => {
  const w = engine(on)
  await $.session.start(start)
  const plan = { label: 'Planner from elsewhere', hat: 'crown', color: '#123456', names: ['Elsewhere'] }
  w.bump('styles', { Plan: plan })

  await $.ui.mount({ ...EDITOR, surface: 'desktop' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'screen-role' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'variety' })

  const saved = w.stored.styles as Record<string, { label: string; variety?: boolean }>
  expect(saved.Plan).toEqual(plan)
  expect(saved.Explore!.variety).toBe(false)
})

test('a share code wrapped over lines (as copied from a terminal) still decodes', () => {
  const look: Look = { ...BASE_LOOK, hat: 'adventure-pith', prop: 'adventure-compass' }
  const code = encodeLook(look, { color: '#3BA37A', label: 'Explorer 🧭 ✨' })
  const wrapped = (code.match(/.{1,20}/g) ?? []).join('\n  ')
  const decoded = decodeLook(`  ${wrapped}\n`)
  expect(decoded.ok).toBe(true)
  if (decoded.ok) {
    expect(decoded.look).toEqual(look)
    expect(decoded.label).toBe('Explorer 🧭 ✨')
  }
})

test('the largest look and every item tile stay under the Svg source limit', () => {
  const longest = {} as Look
  for (const slot of SLOTS) {
    const ofSlot = ALL_ITEMS.filter(item => item.slot === slot)
    let best = BASE_LOOK[slot]
    let size = 0
    for (const item of ofSlot) {
      const n = itemSvg(item.id, 7).length
      if (n > size) [best, size] = [item.id, n]
    }
    longest[slot] = best
  }
  for (const mood of ['working', 'waiting', 'done', 'failed'] as const) {
    expect(lookSvg(longest, mood, 7, { accent: '#3BA37A' }).length).toBeLessThan(131072)
  }
  for (const item of ALL_ITEMS) expect(itemSvg(item.id, 3).length).toBeLessThan(131072)
})

test('an item unlocked in another session can be worn once the dressing room is reopened', async ($, on) => {
  const w = engine(on)
  await $.session.start(start)
  // Another session reaches 4 agents at once and saves the unlock.
  w.bump('unlocks', ['crew-4'])

  await $.command.run({ command: 'crew-style', args: '' } as never)
  await $.ui.mount({ ...EDITOR, surface: 'desktop' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'tab-pet' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'tile-scifi-ufo' })
  await $.ui.press({ plugin: 'agent-crew', requestId: 'agent-crew-style', key: 'save' })

  const saved = w.stored.styles as Record<string, { look?: Look }>
  expect(saved.Explore!.look!.pet).toBe('scifi-ufo')
})
