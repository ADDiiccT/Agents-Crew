import { expect, test } from 'claude-code/testing'

import {
  agentLook,
  decodeLook,
  encodeLook,
  hashString,
  isUnlocked,
  lookOf,
  mulberry32,
  normalizeLook,
  presetName,
  randomLook,
  shiftLightness,
  SLOT_LABELS,
  THEME_LABELS,
} from '../hooks/looks'
import { earned, itemsUnlockedBy, newlyEarned, progressText, UNLOCKS } from '../hooks/unlocks'
import type { Item, Slot, Theme, UnlockId } from '../hooks/wardrobe/canvas'
import { SLOTS } from '../hooks/wardrobe/canvas'
import { BASE_LOOK, lookFromHat } from '../hooks/wardrobe/legacy'
import type { CrewAgent, HistoryEntry, Look, RoleStyle } from '../types'

// A small fake wardrobe, so these tests don't depend on the theme files.
const item = (id: string, slot: Slot, theme: Theme, unlock?: UnlockId): Item => ({
  id,
  slot,
  theme,
  label: id,
  emoji: '*',
  layers: [],
  ...(unlock ? { unlock } : {}),
})
const ITEMS: Item[] = [
  item('basic-clay', 'body', 'basic'),
  item('basic-mint', 'body', 'basic'),
  item('basic-eyes-dot', 'eyes', 'basic'),
  item('basic-eyes-wide', 'eyes', 'basic'),
  item('basic-smile', 'mouth', 'basic'),
  item('basic-glasses', 'face', 'basic'),
  item('basic-party-hat', 'hat', 'basic'),
  item('adventure-pith', 'hat', 'adventure'),
  item('adventure-vest', 'outfit', 'adventure'),
  item('adventure-backpack', 'back', 'adventure'),
  item('adventure-map', 'prop', 'adventure'),
  item('adventure-dog', 'pet', 'adventure'),
  item('fantasy-wizard-hat', 'hat', 'fantasy'),
  item('fantasy-crown', 'hat', 'fantasy', 'first-opus'),
  item('fantasy-robe', 'outfit', 'fantasy'),
  item('fantasy-staff', 'prop', 'fantasy', 'runs-100'),
  item('fantasy-sparkles', 'effect', 'fantasy'),
  item('scifi-helmet', 'hat', 'scifi'),
  item('cozy-beanie', 'hat', 'cozy'),
  item('cozy-fireplace', 'background', 'cozy'),
]

const style = (extra: Partial<RoleStyle> = {}): RoleStyle => ({
  label: 'Explorer',
  hat: 'pith',
  color: '#3BA37A',
  names: ['Scout'],
  ...extra,
})

const isValid = (look: Look, items = ITEMS): boolean =>
  SLOTS.every(slot => {
    const id = look[slot]
    if (id === 'none') return slot !== 'body' && slot !== 'eyes'

    return items.some(i => i.id === id && i.slot === slot) || id === BASE_LOOK[slot]
  })

// ---- normalizeLook / lookOf / isUnlocked ----

test('normalizeLook turns garbage into the base look', async () => {
  for (const junk of [undefined, null, 42, 'hat', [], [1, 2]]) expect(normalizeLook(junk, ITEMS)).toEqual(BASE_LOOK)
  expect(normalizeLook({ hat: 7, body: null, eyes: {} }, ITEMS)).toEqual(BASE_LOOK)
})

test('normalizeLook drops unknown and wrong-slot ids, keeps good ones', async () => {
  const look = normalizeLook(
    { hat: 'adventure-vest', outfit: 'adventure-vest', prop: 'nope', body: 'none', eyes: 'basic-eyes-wide', pet: 'none' },
    ITEMS,
  )
  expect(look.hat).toBe('none')
  expect(look.outfit).toBe('adventure-vest')
  expect(look.prop).toBe('none')
  expect(look.body).toBe('basic-clay')
  expect(look.eyes).toBe('basic-eyes-wide')
  expect(look.pet).toBe('none')
  expect(Object.keys(look).sort()).toEqual([...SLOTS].sort())
})

test('normalizeLook fills slots missing from old saved data', async () => {
  const look = normalizeLook({ body: 'basic-mint', hat: 'fantasy-wizard-hat', extra: 'x' }, ITEMS)
  expect(look).toEqual({ ...BASE_LOOK, body: 'basic-mint', hat: 'fantasy-wizard-hat' })
  expect('extra' in look).toBe(false)
})

test('lookOf uses the saved look, else the legacy hat', async () => {
  expect(lookOf(style(), ITEMS)).toEqual(lookFromHat('pith'))
  expect(lookOf(style({ hat: 'wizard' }), ITEMS).hat).toBe('fantasy-wizard-hat')
  const saved = { ...BASE_LOOK, hat: 'scifi-helmet', prop: 'bogus' }
  expect(lookOf(style({ look: saved }), ITEMS)).toEqual({ ...BASE_LOOK, hat: 'scifi-helmet' })
})

test('isUnlocked: plain items and none always, rare ones once earned', async () => {
  expect(isUnlocked('none', [], ITEMS)).toBe(true)
  expect(isUnlocked('adventure-pith', [], ITEMS)).toBe(true)
  expect(isUnlocked('fantasy-crown', [], ITEMS)).toBe(false)
  expect(isUnlocked('fantasy-crown', ['runs-25'], ITEMS)).toBe(false)
  expect(isUnlocked('fantasy-crown', ['first-opus'], ITEMS)).toBe(true)
  expect(isUnlocked('does-not-exist', [], ITEMS)).toBe(false)
})

test('labels cover every slot and theme', async () => {
  for (const slot of SLOTS) expect(SLOT_LABELS[slot].length > 0).toBe(true)
  expect(SLOT_LABELS.body).toBe('Color')
  expect(THEME_LABELS.scifi).toBe('Sci-fi')
  expect(THEME_LABELS.basic).toBe('Basics')
})

// ---- randomness helpers ----

test('hash and PRNG are deterministic', async () => {
  expect(hashString('agent-1')).toBe(hashString('agent-1'))
  expect(hashString('agent-1') === hashString('agent-2')).toBe(false)
  const a = mulberry32(42)
  const b = mulberry32(42)
  for (let i = 0; i < 20; i++) {
    const x = a()
    expect(x).toBe(b())
    expect(x >= 0 && x < 1).toBe(true)
  }
})

test('shiftLightness keeps a valid #RRGGBB and leaves bad input alone', async () => {
  expect(shiftLightness('#3BA37A', 0)).toBe('#3BA37A')
  expect(/^#[0-9A-F]{6}$/.test(shiftLightness('#3BA37A', 0.1))).toBe(true)
  expect(shiftLightness('#3BA37A', 0.1) === '#3BA37A').toBe(false)
  expect(shiftLightness('#FFFFFF', 0.1)).toBe('#FFFFFF')
  expect(shiftLightness('#000000', -0.1)).toBe('#000000')
  expect(shiftLightness('red', 0.1)).toBe('red')
})

// ---- agentLook ----

test('agentLook is the same for the same agent id', async () => {
  const s = style({ look: { ...BASE_LOOK, hat: 'adventure-pith' }, mixins: ['scifi-helmet', 'cozy-beanie', 'adventure-map'] })
  expect(agentLook(s, 'abc', ITEMS)).toEqual(agentLook(s, 'abc', ITEMS))
})

test('agentLook varies accent and mixes in items across agents', async () => {
  const s = style({ look: { ...BASE_LOOK, hat: 'adventure-pith' }, mixins: ['scifi-helmet', 'cozy-beanie', 'missing-item'] })
  const hats = new Set<string>()
  const accents = new Set<string>()
  for (let i = 0; i < 60; i++) {
    const { look, accent } = agentLook(s, `agent-${i}`, ITEMS)
    hats.add(look.hat)
    accents.add(accent)
    expect(/^#[0-9A-F]{6}$/.test(accent)).toBe(true)
    expect(look.outfit).toBe('none')
  }
  expect([...hats].sort()).toEqual(['adventure-pith', 'cozy-beanie', 'scifi-helmet'])
  expect(accents.size > 5).toBe(true)
})

test('agentLook with variety off is the look as is', async () => {
  const s = style({ variety: false, look: { ...BASE_LOOK, hat: 'adventure-pith' }, mixins: ['scifi-helmet'] })
  for (const id of ['a', 'b', 'c', 'd']) {
    const r = agentLook(s, id, ITEMS)
    expect(r.accent).toBe('#3BA37A')
    expect(r.look.hat).toBe('adventure-pith')
  }
})

// ---- randomLook ----

test('randomLook keeps locked slots and gives valid looks', async () => {
  const current = { ...BASE_LOOK, hat: 'fantasy-wizard-hat', body: 'basic-mint', pet: 'adventure-dog' }
  const rng = mulberry32(7)
  for (let i = 0; i < 200; i++) {
    const look = randomLook({ current, locks: ['hat', 'body', 'pet'], unlocked: [], rng, items: ITEMS })
    expect(look.hat).toBe('fantasy-wizard-hat')
    expect(look.body).toBe('basic-mint')
    expect(look.pet).toBe('adventure-dog')
    expect(isValid(look)).toBe(true)
  }
})

test('randomLook never picks a locked-away item, but may once earned', async () => {
  const rng = mulberry32(99)
  let sawCrown = false
  for (let i = 0; i < 400; i++) {
    const look = randomLook({ current: BASE_LOOK, locks: [], unlocked: [], rng, items: ITEMS, theme: 'fantasy' })
    expect(look.hat === 'fantasy-crown').toBe(false)
    expect(look.prop === 'fantasy-staff').toBe(false)
  }
  for (let i = 0; i < 400; i++) {
    const look = randomLook({ current: BASE_LOOK, locks: [], unlocked: ['first-opus'], rng, items: ITEMS, theme: 'fantasy' })
    if (look.hat === 'fantasy-crown') sawCrown = true
  }
  expect(sawCrown).toBe(true)
})

test('randomLook stays in a chosen theme, falling back where it has nothing', async () => {
  const rng = mulberry32(3)
  for (let i = 0; i < 200; i++) {
    const look = randomLook({ current: BASE_LOOK, locks: [], unlocked: [], rng, items: ITEMS, theme: 'cozy' })
    expect(['none', 'cozy-beanie'].includes(look.hat)).toBe(true)
    expect(['none', 'cozy-fireplace'].includes(look.background)).toBe(true)
    // cozy has no outfit: any theme's outfit may come up
    expect(['none', 'adventure-vest', 'fantasy-robe'].includes(look.outfit)).toBe(true)
    expect(['basic-clay', 'basic-mint'].includes(look.body)).toBe(true)
  }
})

test('randomLook fills slots at roughly the documented odds', async () => {
  const rng = mulberry32(12345)
  const n = 2000
  let hats = 0
  let effects = 0
  for (let i = 0; i < n; i++) {
    const look = randomLook({ current: BASE_LOOK, locks: [], unlocked: [], rng, items: ITEMS })
    if (look.hat !== 'none') hats++
    if (look.effect !== 'none') effects++
  }
  expect(hats / n > 0.85 && hats / n < 0.95).toBe(true)
  expect(effects / n > 0.1 && effects / n < 0.2).toBe(true)
})

test('randomLook works with an empty wardrobe', async () => {
  const look = randomLook({ current: BASE_LOOK, locks: [], unlocked: [], rng: () => 0, items: [] })
  expect(look).toEqual(BASE_LOOK)
  const real = randomLook({ current: BASE_LOOK, locks: ['hat'], unlocked: [] })
  expect(real.hat).toBe('none')
  expect(real.body.length > 0 && real.eyes.length > 0).toBe(true)
})

// ---- share codes ----

test('share codes round-trip, with color and an emoji label', async () => {
  const look = { ...BASE_LOOK, body: 'basic-mint', hat: 'fantasy-wizard-hat', prop: 'adventure-map', effect: 'fantasy-sparkles' }
  const code = encodeLook(look, { color: '#E84C8B', label: 'Wizard 🧙 Zoë' })
  expect(code.startsWith('CREW1-')).toBe(true)
  expect(/^CREW1-[A-Za-z0-9_-]+$/.test(code)).toBe(true)
  const back = decodeLook(code, ITEMS)
  expect(back).toEqual({ ok: true, look, color: '#E84C8B', label: 'Wizard 🧙 Zoë', dropped: 0 })
})

test('share codes leave out empty slots and work without extras', async () => {
  const plain = encodeLook(BASE_LOOK)
  const other = encodeLook({ ...BASE_LOOK, hat: 'cozy-beanie' })
  expect(plain.length < other.length).toBe(true)
  const back = decodeLook(plain, ITEMS)
  expect(back.ok && back.look).toEqual(BASE_LOOK)
  expect(back.ok && 'color' in back).toBe(false)
  expect(back.ok && 'label' in back).toBe(false)
})

test('decodeLook tolerates whitespace, quotes and the prefix case or absence', async () => {
  const look = { ...BASE_LOOK, hat: 'scifi-helmet' }
  const code = encodeLook(look)
  const payload = code.slice('CREW1-'.length)
  for (const pasted of [`  ${code}\n`, `"${code}"`, `'${code}'`, `“${code}”`, `crew1-${payload}`, payload, ` \`${code}\` `]) {
    const r = decodeLook(pasted, ITEMS)
    expect(r.ok && r.look.hat).toBe('scifi-helmet')
  }
})

test('decodeLook rejects garbage kindly', async () => {
  for (const junk of ['', '   ', 'CREW1-', 'hello world', 'CREW1-!!!!', 'CREW1-aGVsbG8', 'CREW1-W10', 'CREW1-eyJ6IjoxfQ', '42']) {
    const r = decodeLook(junk, ITEMS)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error).toBe("That doesn't look like an Agent Crew code")
  }
})

test('decodeLook drops unknown ids and counts them; bad colors ignored; long labels trimmed', async () => {
  const code = encodeLook(
    { ...BASE_LOOK, hat: 'future-hat', prop: 'adventure-vest', pet: 'adventure-dog', body: 'mystery-body' },
    { color: 'pink', label: `   ${'x'.repeat(40)}   ` },
  )
  const r = decodeLook(code, ITEMS)
  expect(r.ok).toBe(true)
  if (!r.ok) return
  expect(r.dropped).toBe(3)
  expect(r.look).toEqual({ ...BASE_LOOK, pet: 'adventure-dog' })
  expect(r.color).toBe(undefined)
  expect(r.label).toBe('x'.repeat(24))
})

test('decodeLook keeps emoji whole when trimming labels', async () => {
  const r = decodeLook(encodeLook(BASE_LOOK, { label: '🐱'.repeat(30) }), ITEMS)
  expect(r.ok && r.label).toBe('🐱'.repeat(24))
})

test('presetName trims and bounds names', async () => {
  expect(presetName('  Party time ')).toBe('Party time')
  expect(presetName('')).toBe(undefined)
  expect(presetName('    ')).toBe(undefined)
  expect(presetName('x'.repeat(24))).toBe('x'.repeat(24))
  expect(presetName('x'.repeat(25))).toBe(undefined)
  expect(presetName('🧙'.repeat(24))).toBe('🧙'.repeat(24))
})

// ---- unlocks ----

let seq = 0
const entry = (extra: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id: `h${seq++}`,
  name: 'x',
  role: 'other',
  type: 'custom',
  description: '',
  status: 'completed',
  model: 'claude-haiku-5-5',
  effort: '',
  steps: 1,
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
  startedAt: new Date(2026, 5, 1, 12, 0).getTime(),
  endedAt: new Date(2026, 5, 1, 12, 5).getTime(),
  ...extra,
})
const agent = (status: CrewAgent['status']): CrewAgent =>
  ({ id: `a${seq++}`, status, tokensIn: 0, tokensOut: 0 }) as unknown as CrewAgent
const many = (n: number, extra: Partial<HistoryEntry> = {}): HistoryEntry[] => Array.from({ length: n }, () => entry(extra))
const has = (history: HistoryEntry[], id: UnlockId, crew: CrewAgent[] = []): boolean =>
  earned({ history, crew }).includes(id)

test('every unlock has a label and a hint', async () => {
  const ids = Object.keys(UNLOCKS)
  expect(ids.length).toBeGreaterThan(0)
  for (const id of ids) {
    const u = UNLOCKS[id as UnlockId]
    expect(u.label.length > 0 && u.hint.length > 0).toBe(true)
  }
})

test('explorer-10: 9 is not enough, 10 is; by role or by type', async () => {
  expect(has(many(9, { role: 'Explore' }), 'explorer-10')).toBe(false)
  expect(has(many(10, { role: 'Explore' }), 'explorer-10')).toBe(true)
  expect(has([...many(5, { role: 'Explore' }), ...many(5, { type: 'Explore' })], 'explorer-10')).toBe(true)
  expect(has(many(10, { role: 'Plan' }), 'explorer-10')).toBe(false)
  expect(progressText('explorer-10', { history: many(7, { role: 'Explore' }), crew: [] })).toBe('7 / 10')
})

test('runs-25 and runs-100 count every finished agent', async () => {
  expect(has(many(24), 'runs-25')).toBe(false)
  expect(has(many(25), 'runs-25')).toBe(true)
  expect(has(many(99), 'runs-100')).toBe(false)
  expect(has(many(100), 'runs-100')).toBe(true)
  expect(progressText('runs-100', { history: many(42), crew: [] })).toBe('42 / 100')
})

test('first-opus: any Opus spelling', async () => {
  expect(has([entry({ model: 'claude-sonnet-5-5' })], 'first-opus')).toBe(false)
  expect(has([entry({ model: 'us.anthropic.claude-opus-4-1-20250805-v1:0' })], 'first-opus')).toBe(true)
  expect(has([entry({ model: 'claude-opus-5-5[1m]' })], 'first-opus')).toBe(true)
  expect(progressText('first-opus', { history: [], crew: [] })).toBe('')
})

test('tokens-1m: exactly 1,000,000 counts, in plus out', async () => {
  expect(has([entry({ tokensIn: 600_000, tokensOut: 399_999 })], 'tokens-1m')).toBe(false)
  expect(has([entry({ tokensIn: 600_000, tokensOut: 400_000 })], 'tokens-1m')).toBe(true)
  expect(has([entry({ tokensIn: 500_000 }), entry({ tokensOut: 500_000 })], 'tokens-1m')).toBe(true)
  expect(progressText('tokens-1m', { history: [entry({ tokensIn: 412_345 })], crew: [] })).toBe('412k / 1M')
  expect(progressText('tokens-1m', { history: [entry({ tokensIn: 512 })], crew: [] })).toBe('512 / 1M')
})

test('crew-4: four running at once', async () => {
  const three = [agent('running'), agent('running'), agent('running'), agent('waiting'), agent('completed')]
  expect(has([], 'crew-4', three)).toBe(false)
  expect(has([], 'crew-4', [...three, agent('running')])).toBe(true)
  expect(progressText('crew-4', { history: [], crew: three })).toBe('3 / 4')
})

test('night-owl: 4:59 am counts, 5:00 am does not', async () => {
  const at = (h: number, m: number) => entry({ endedAt: new Date(2026, 5, 2, h, m).getTime() })
  expect(has([at(4, 59)], 'night-owl')).toBe(true)
  expect(has([at(0, 0)], 'night-owl')).toBe(true)
  expect(has([at(5, 0)], 'night-owl')).toBe(false)
  expect(has([at(23, 59)], 'night-owl')).toBe(false)
  expect(progressText('night-owl', { history: [], crew: [] })).toBe('')
})

test('all-roles: Explore, Plan and general-purpose each finished', async () => {
  const two = [entry({ role: 'Explore' }), entry({ type: 'Plan' })]
  expect(has(two, 'all-roles')).toBe(false)
  expect(progressText('all-roles', { history: two, crew: [] })).toBe('2 / 3')
  expect(has([...two, entry({ type: 'claude' })], 'all-roles')).toBe(true)
})

test('newlyEarned leaves out what was already earned', async () => {
  const ctx = { history: [...many(25, { status: 'killed' }), entry({ model: 'claude-opus-5-5', status: 'killed' })], crew: [] }
  expect(earned(ctx).sort()).toEqual(['first-opus', 'runs-25'])
  expect(newlyEarned(ctx, ['runs-25'])).toEqual(['first-opus'])
  expect(newlyEarned(ctx, ['runs-25', 'first-opus'])).toEqual([])
  expect(earned({ history: [], crew: [] })).toEqual([])
})

test('itemsUnlockedBy lists the rare items of a milestone', async () => {
  expect(itemsUnlockedBy('first-opus', ITEMS).map(i => i.id)).toEqual(['fantasy-crown'])
  expect(itemsUnlockedBy('runs-100', ITEMS).map(i => i.id)).toEqual(['fantasy-staff'])
  expect(itemsUnlockedBy('night-owl', ITEMS)).toEqual([])
  for (const i of itemsUnlockedBy('crew-4')) expect(i.unlock).toBe('crew-4')
})
