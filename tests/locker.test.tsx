// The locker: XP and levels wired through the crew pane and the dressing room
// (backfill, awards, level-up toasts, role-aware unlocks, try-on, NEW badges,
// the Goals screen, the dice, and progress shared between sessions).
import { expect, mock, test } from 'claude-code/testing'
import type { AgentInfo, On } from 'claude-code'

import type { HistoryEntry, Look } from '../types'
import { randomLook, mulberry32 } from '../hooks/looks'
import { ALL_ITEMS } from '../hooks/wardrobe/index'
import { SLOTS } from '../hooks/wardrobe/canvas'
import { goalsData } from '../hooks/dressing-room'
import { DEFAULT_STYLES } from '../hooks/roles'
import { BASE_LOOK } from '../hooks/wardrobe/legacy'
import {
  agentXpPreview,
  backfill,
  emptyProgress,
  itemAvailable,
  levelInfo,
  nextUnlocks,
  normalizeProgress,
  roleXp,
  tierOf,
  totalXp,
  xpForLevel,
} from '../hooks/xp'
import type { Progress } from '../hooks/xp'
import { held, put, putAsMod } from './sealed'

const SURFACES = ['terminal', 'desktop'] as const
type Surface = (typeof SURFACES)[number]

const paneProps = {
  title: 'Agent Crew',
  isFocused: false,
  bodyColumns: 80,
  placement: 'dock',
  scroll: { offset: 0, bodyRows: 1000 },
  view: {},
} as const
const room = (surface: Surface) => ({ plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew-style', surface, props: paneProps }) as const
const crewPane = (surface: Surface) => ({ plugin: 'agent-crew', component: 'Pane', requestId: 'agent-crew', surface, props: paneProps }) as const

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
  agents: AgentInfo[]
  /** Another session writes a key: its version moves on. */
  bump: (key: string, value: unknown) => void
}

// A versioned in-memory store stands in for $.store; spawns get ids s1, s2, …
function engine(on: On, entries?: Record<string, unknown>): World {
  const versions: Record<string, number> = {}
  const world: World = {
    stored: { ...entries },
    toasts: [],
    agents: [],
    bump: (key, value) => {
      putAsMod(world.stored, key, value)
      versions[key] = (versions[key] ?? 0) + 1
    },
  }
  for (const key of Object.keys(world.stored)) versions[key] = 1
  let spawned = 0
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
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.toast', ($, e, next) => {
    world.toasts.push((e as { text: string }).text)

    return next(e)
  })
  on('ui.copy', () => ({ value: { isCopied: true } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.spawn', (_, e) => {
    spawned += 1
    const id = `s${spawned}`
    const ev = e as unknown as { subagentType: string; description: string }
    world.agents.push(info({ id, type: ev.subagentType, description: ev.description, label: ev.description }))

    return { model: 'claude-haiku-5-5', agentId: id }
  })
  on('tool.call', () => ({ result: {} }))
  on('agent.list', () => ({ value: world.agents }))

  return world
}

const start = (surface: Surface) => ({ cwd: '/', surface, isInteractive: true }) as const
const turnEnd = (agentId: string) => ({ answer: '', durationMs: 1, isAborted: false, turnId: 't', agentId }) as never

/** Spawns an agent of `type` and lets the crew see it. */
async function spawn($: any, w: World, type = 'Explore'): Promise<string> {
  await $.agent.spawn({ prompt: 'x', description: `job ${w.agents.length + 1}`, subagentType: type } as never)
  const id = w.agents[w.agents.length - 1]!.id
  await $.turn.complete(turnEnd(id))

  return id
}

/** Marks an agent completed (with some tokens) and lets the crew sync. */
async function finish($: any, w: World, id: string): Promise<void> {
  w.agents = w.agents.map(a =>
    a.id === id
      ? { ...a, status: 'completed', taskStatus: 'completed', usage: [{ input_tokens: 30_000, output_tokens: 6_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }] }
      : a,
  ) as AgentInfo[]
  await $.turn.complete(turnEnd(id))
}

/** Progress where `role` has `xp` XP and every first is already rewarded (so one agent earns a known amount). */
const seeded = (xp: Record<string, number>): Progress => ({
  awards: Object.fromEntries(Object.entries(xp).map(([role, n]) => [`seed-${role}`, { role, xp: n, at: 1, why: [] }])),
  firsts: ['role:Explore', 'role:Plan', 'role:general-purpose', 'model:haiku', 'model:sonnet', 'model:opus'],
  streak: { day: '', count: 0 },
})

const entry = (n: number, role = 'Explore'): HistoryEntry => ({
  id: `h${n}`,
  name: 'Scout',
  role,
  type: role,
  description: 'x',
  status: 'completed',
  model: 'claude-sonnet-5-5',
  effort: '',
  steps: 4,
  tokensIn: 25_000,
  tokensOut: 5_000,
  costUsd: 0.01,
  startedAt: 1,
  endedAt: 86_400_000 * (n % 3) + 1000 * n,
})

type Found = { type: string; key?: string; props: Record<string, unknown>; text: string }
type UI = {
  find: (q: { type?: string; key?: string; text?: string | RegExp }) => Promise<Found | undefined>
  findAll: (q: { type?: string; key?: string; text?: string | RegExp }) => Promise<Found[]>
  press: (t: { key: string }) => Promise<unknown>
  select: (t: { key: string; value: string }) => Promise<unknown>
  unmount: () => Promise<void>
}

/** Whether the room says `text`: in a Text, or in an Svg's alt text (the art on Svg surfaces). */
async function shown(ui: UI, text: RegExp): Promise<boolean> {
  if (await ui.find({ type: 'Text', text })) return true

  return (await ui.findAll({ type: 'Svg' })).some(s => text.test(String(s.props.alt ?? '')))
}

/** A Button's label (a card Button's accessible name), or its text. */
const labelOf = async (ui: UI, key: string): Promise<string> => {
  const b = await ui.find({ type: 'Button', key })

  return b ? String(b.props.label ?? b.text) : ''
}

/** The character card: its Svg alt on desktop, then every text line drawn. */
async function heroText(ui: UI, surface: Surface): Promise<string> {
  const texts = (await ui.findAll({ type: 'Text' })).map(t => t.text).join('\n')
  if (surface === 'desktop') {
    const hero = (await ui.findAll({ type: 'Svg' })).find(s => /; wearing /.test(String(s.props.alt)))

    return `${String(hero?.props.alt ?? '')}\n${texts}`
  }

  return texts
}

const levelToasts = (w: World) => w.toasts.filter(t => t.startsWith('⬆️'))
const savedLook = (w: World, role = 'Explore'): Look | undefined =>
  (w.stored.styles as Record<string, { look?: Look }> | undefined)?.[role]?.look

for (const surface of SURFACES) {
  test(`old history turns into levels at start, with no level-up toasts, on ${surface}`, async ($, on) => {
    const history = Array.from({ length: 30 }, (_, n) => entry(n, n % 5 === 0 ? 'Plan' : 'Explore'))
    const w = engine(on, { history })
    await $.session.start(start(surface))

    const want = backfill(emptyProgress(), history)
    const stored = normalizeProgress(w.stored.progress)
    expect(Object.keys(stored.awards).length).toBe(30)
    expect(totalXp(stored)).toBe(totalXp(want))
    const level = levelInfo(roleXp(want, 'Explore')).level
    expect(level).toBeGreaterThan(4)
    expect(levelToasts(w)).toEqual([])
    expect(w.toasts.filter(t => t.startsWith('🏆'))).toEqual([])

    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    const hero = await heroText(ui, surface)
    expect(hero).toMatch(surface === 'desktop' ? new RegExp(`level ${level} `) : new RegExp(`Lv ${level} `))
    await ui.unmount()

    // A second start (a reload) counts nothing twice and writes nothing new.
    const before = JSON.stringify(w.stored.progress)
    await $.session.start(start(surface))
    expect(JSON.stringify(w.stored.progress)).toBe(before)
  })

  test(`a finished agent earns XP, shows +N XP and levels up with one toast, ever, on ${surface}`, async ($, on) => {
    const w = engine(on, { progress: seeded({ Explore: xpForLevel(2) - 10 }) })
    await $.session.start(start(surface))
    const id = await spawn($, w)
    await finish($, w, id)

    expect(levelToasts(w)).toEqual(['⬆️ Explorer reached level 2 — Recruit'])
    const preview = agentXpPreview({ status: 'completed', tokensIn: 30_000, tokensOut: 6_000 })
    const stored = normalizeProgress(w.stored.progress)
    expect(stored.awards[id]?.xp).toBe(preview)

    const crew = (await $.ui.mount(crewPane(surface))) as unknown as UI
    expect(await crew.find({ type: 'Text', text: `+${preview} XP` })).toBeTruthy()
    if (surface === 'terminal') expect(await crew.find({ type: 'Text', text: 'Lv 2' })).toBeTruthy()
    else expect((await crew.findAll({ type: 'Svg' })).some(s => s.props.alt === 'Level 2')).toBe(true)
    expect(await crew.find({ type: 'Text', text: /Crew Lv \d+/ })).toBeTruthy()
    await crew.unmount()

    // More syncs and a reload: the agent is counted once and toasted once.
    await $.turn.complete(turnEnd(id))
    await $.session.start(start(surface))
    await $.turn.complete(turnEnd(id))
    expect(levelToasts(w).length).toBe(1)
    expect(Object.keys(normalizeProgress(w.stored.progress).awards).length).toBe(2)
  })

  test(`a rare item is locked at level 4 and opens at 5 for that role only, on ${surface}`, async ($, on) => {
    const w = engine(on, { progress: seeded({ Explore: xpForLevel(5) - 5 }) })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    expect(await labelOf(ui, 'tile-adventure-fedora')).toMatch(/🔒 .*Explorer fedora.*Reach Explorer level 5 \(now 4\)/)
    await ui.press({ key: 'tile-adventure-fedora' })
    await ui.press({ key: 'save' })
    expect(savedLook(w)?.hat ?? 'adventure-pith').toBe('adventure-pith')

    const id = await spawn($, w)
    await finish($, w, id)
    expect(levelToasts(w)).toEqual([expect.stringMatching(/^⬆️ Explorer reached level 5 — Veteran · Unlocked \d+ rare items: .+/)])
    expect(await labelOf(ui, 'tile-adventure-fedora')).not.toMatch(/🔒/)
    await ui.press({ key: 'tile-adventure-fedora' })
    await ui.press({ key: 'save' })
    expect(savedLook(w)?.hat).toBe('adventure-fedora')

    // Plan has no XP: the fedora is still locked for it.
    await ui.select({ key: 'role', value: 'Plan' })
    expect(await labelOf(ui, 'tile-adventure-fedora')).toMatch(/🔒 .*Reach Architect level 5 \(now 1\)/)
    await ui.press({ key: 'tile-adventure-fedora' })
    await ui.press({ key: 'save' })
    expect(savedLook(w, 'Plan')?.hat).toBe(undefined)
    await ui.unmount()
  })

  test(`trying on a locked item previews it without saving, until another tab, on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'tile-fantasy-knight-helmet' })
    expect(w.stored.styles).toBe(undefined)
    expect(w.toasts).toEqual([])
    const hero = await heroText(ui, surface)
    expect(hero).toContain('PREVIEW')
    expect(hero).toContain('Knight helmet')
    // The detail line says what it is and how to unlock it.
    expect(await ui.find({ type: 'Text', text: /Knight helmet · Epic · 🔒 Reach Explorer level 10 \(now 1\) · preview only, not saved/ })).toBeTruthy()

    await ui.press({ key: 'tab-outfit' })
    expect(await heroText(ui, surface)).not.toContain('PREVIEW')
    await ui.press({ key: 'tab-hat' })
    // Pressing an available item ends a try-on and wears it.
    await ui.press({ key: 'tile-fantasy-knight-helmet' })
    await ui.press({ key: 'tile-fantasy-wizard-hat' })
    expect(await heroText(ui, surface)).not.toContain('PREVIEW')
    expect(w.stored.styles).toBe(undefined)
    await ui.press({ key: 'save' })
    expect(savedLook(w)?.hat).toBe('fantasy-wizard-hat')
    await ui.unmount()
  })

  test(`NEW marks items a level-up opened, until their tab has been viewed, on ${surface}`, async ($, on) => {
    const w = engine(on, { progress: seeded({ Explore: xpForLevel(5) - 5 }) })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    expect(await labelOf(ui, 'tile-adventure-fedora')).not.toMatch(/NEW/)

    const id = await spawn($, w)
    await finish($, w, id)
    expect(await labelOf(ui, 'tile-adventure-fedora')).toMatch(/NEW/)
    if (surface === 'desktop') {
      const tile = (await ui.findAll({ type: 'Svg' })).find(s => s.props.alt === 'Explorer fedora')
      expect(String(tile?.props.source)).toContain('>NEW<')
    }
    // The Outfit tab shows a dot while it holds new items.
    expect(await labelOf(ui, 'tab-outfit')).toMatch(/•/)

    await ui.press({ key: 'tab-outfit' })
    await ui.press({ key: 'tab-hat' })
    expect(await labelOf(ui, 'tile-adventure-fedora')).not.toMatch(/NEW/)
    expect(await labelOf(ui, 'tab-outfit')).not.toMatch(/•/)
    expect(Object.keys(w.stored.seen as object)).toContain('Explore:hat')
    await ui.unmount()

    // Seen is kept across sessions.
    await $.session.start(start(surface))
    const again = (await $.ui.mount(room(surface))) as unknown as UI
    expect(await labelOf(again, 'tile-adventure-fedora')).not.toMatch(/NEW/)
    await again.unmount()
  })

  test(`the Goals screen and its data: levels, the closest unlocks and the collection, on ${surface}`, async ($, on) => {
    const progress = seeded({ Explore: xpForLevel(4) + 30, Plan: xpForLevel(2) })
    const w = engine(on, { progress, history: [entry(1), entry(2)] })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'screen-goals' })
    expect(await ui.find({ type: 'Button', key: 'back' })).toBeTruthy()
    expect(await ui.find({ type: 'Button', key: 'tab-hat' })).toBe(undefined)

    const stored = normalizeProgress(w.stored.progress)
    const unlocked = (w.stored.unlocks ?? []) as string[]
    const roles = ['Explore', 'Plan', 'general-purpose', 'reviewer', 'researcher', 'other']
    const collected = ALL_ITEMS.filter(item => roles.some(r => itemAvailable(item.id, r, { progress: stored, unlocked }))).length
    // The terminal says it in text; the Svg surfaces in the crew hero's art (and its alt text).
    expect(await shown(ui, new RegExp(`Collected ${collected} / ${ALL_ITEMS.length}`))).toBe(true)
    expect(await shown(ui, /Crew level \d+/)).toBe(true)

    // What the Goals screen is drawn from.
    const ctx = { progress: stored, unlocked, history: (w.stored.history ?? []) as never }
    const data = goalsData({ ctx, styles: DEFAULT_STYLES, xpRole: 'Explore', now: 10_000 })
    expect(data.crew.collected).toBe(collected)
    expect(data.roles.some(r => r.label === 'Explorer')).toBe(true)
    // The top closest unlock for the explorer is among the closest.
    const top = nextUnlocks('Explore', { progress: stored, unlocked, history: [entry(1), entry(2)] }, 1)[0]!
    expect(data.closest.map(c => c.itemId)).toContain(top.itemId)
    // Every milestone is listed.
    for (const name of ['Seasoned explorer', 'Centurion', 'Night owl', 'Whole troupe']) {
      expect(data.milestones.some(m => m.label === name)).toBe(true)
    }
    await ui.press({ key: 'back' })
    expect(await ui.find({ type: 'Button', key: 'tab-hat' })).toBeTruthy()
    await ui.unmount()
  })

  test(`the dice never roll an item the role hasn't unlocked on ${surface}`, async ($, on) => {
    const w = engine(on, { progress: seeded({ Explore: xpForLevel(5) + 10 }) })
    await $.session.start(start(surface))
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    const ctx = { progress: normalizeProgress(w.stored.progress), unlocked: [] }
    const seenTiers = new Set<string>()
    for (let i = 0; i < 40; i++) {
      await ui.press({ key: 'dice' })
      await ui.press({ key: 'save' })
      const look = savedLook(w)!
      for (const slot of SLOTS) {
        const id = look[slot]
        expect({ slot, id, ok: itemAvailable(id, 'Explore', ctx) }).toEqual({ slot, id, ok: true })
        seenTiers.add(tierOf(id))
      }
    }
    // Level 5 opens rare items, and the dice use them; epic stays out.
    expect(seenTiers.has('rare')).toBe(true)
    expect(seenTiers.has('epic')).toBe(false)
    expect(seenTiers.has('legendary')).toBe(false)
    await ui.unmount()
  })

  test(`progress merges with another session's without counting an agent twice on ${surface}`, async ($, on) => {
    const w = engine(on)
    await $.session.start(start(surface))
    const first = await spawn($, w)
    await finish($, w, first)
    const mine = normalizeProgress(w.stored.progress)
    expect(Object.keys(mine.awards)).toEqual([first])

    // Another session saves its own agent, and a copy of this session's.
    const other = { role: 'Plan', xp: 55, at: 5_000, why: ['completed +40'] }
    w.bump('progress', { ...mine, awards: { ...mine.awards, elsewhere: other }, firsts: [...mine.firsts, 'role:Plan'] })

    const second = await spawn($, w)
    await finish($, w, second)
    const merged = normalizeProgress(w.stored.progress)
    expect(Object.keys(merged.awards).sort()).toEqual([first, second, 'elsewhere'].sort())
    expect(merged.awards[first]).toEqual(mine.awards[first])
    expect(totalXp(merged)).toBe(mine.awards[first]!.xp + 55 + merged.awards[second]!.xp)
    expect(merged.firsts).toContain('role:Plan')

    // The room reads the merged total.
    const ui = (await $.ui.mount(room(surface))) as unknown as UI
    await ui.press({ key: 'screen-goals' })
    const data = goalsData({ ctx: { progress: merged, unlocked: [] }, styles: DEFAULT_STYLES, xpRole: 'Explore', now: 10_000 })
    expect(data.crew.totalXp).toBe(totalXp(merged))
    expect(await shown(ui, new RegExp(`Crew level ${data.crew.level}\\b`))).toBe(true)
    await ui.unmount()
  })
}

test('randomLook with a role-aware filter never picks an unavailable item over many seeded rolls', () => {
  const ctx = { progress: seeded({ Explore: xpForLevel(5) }), unlocked: ['crew-4'] }
  for (let seed = 1; seed <= 300; seed++) {
    const look = randomLook({ current: BASE_LOOK, locks: [], unlocked: ctx.unlocked, rng: mulberry32(seed), available: id => itemAvailable(id, 'Explore', ctx) })
    for (const slot of SLOTS) expect({ seed, slot, ok: itemAvailable(look[slot], 'Explore', ctx) }).toEqual({ seed, slot, ok: true })
    // Plan is level 1: the same look's rare items are not Plan's.
  }
  const plan = randomLook({ current: BASE_LOOK, locks: [], unlocked: [], rng: mulberry32(7), available: id => itemAvailable(id, 'Plan', ctx) })
  for (const slot of SLOTS) expect(tierOf(plan[slot]) === 'rare' || tierOf(plan[slot]) === 'epic').toBe(false)
})
