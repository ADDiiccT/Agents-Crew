import { expect, test } from 'claude-code/testing'

import { itemSvg, lookSvg } from '../hooks/art'
import {
  DETAIL_HEIGHT,
  HERO_HEIGHT,
  THEME,
  TIER_COLORS,
  TIER_LABELS,
  detailStripSvg,
  escapeXml,
  heroSvg,
  levelBadgeSvg,
  railIconSvg,
  swatchSvg,
  tabIconSvg,
  tileSvg,
  xpBarHeight,
  xpBarSvg,
} from '../hooks/ui-art'
import type { RailIcon, TabId, TileState } from '../hooks/ui-art'
import { ALL_ITEMS, DRAW_ORDER, SLOTS } from '../hooks/wardrobe'
import type { Tier } from '../hooks/wardrobe'
import { BASE_LOOK } from '../hooks/wardrobe/legacy'
import type { Look } from '../types'

const LIMIT = 131072
const TIERS: Tier[] = ['common', 'rare', 'epic', 'legendary']
const STATES: TileState[] = ['available', 'worn', 'locked', 'new']
const TABS: TabId[] = [...SLOTS, 'role', 'goals', 'presets']
const REDUCED = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'

/** One <svg> document: tags balance, attributes are quoted, no stray '<' or bare '&' in text. */
function wellFormed(svg: string): boolean {
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') || !svg.endsWith('</svg>')) return false
  const stack: string[] = []
  const tag = /<(\/?)([a-zA-Z]+)((?:\s+[a-zA-Z][a-zA-Z0-9:-]*="[^"<>]*")*)\s*(\/?)>/g
  let last = 0
  for (let m = tag.exec(svg); m; m = tag.exec(svg)) {
    const between = svg.slice(last, m.index)
    if (between.includes('<') || /&(?!(?:amp|lt|gt|quot|#\d+);)/.test(between)) return false
    if (/&(?!(?:amp|lt|gt|quot|#\d+);)/.test(m[3] ?? '')) return false
    last = tag.lastIndex
    const [, close, name, , self] = m
    if (self) continue
    if (close) {
      if (stack.pop() !== name) return false
    } else stack.push(name!)
  }
  return stack.length === 0 && svg.slice(last) === ''
}

/** The look whose every slot holds the item that draws the most. */
function largestLook(): Look {
  const look: Look = { ...BASE_LOOK }
  for (const slot of DRAW_ORDER) {
    let best = ''
    let size = -1
    for (const item of ALL_ITEMS.filter(i => i.slot === slot)) {
      const n = lookSvg({ ...BASE_LOOK, [slot]: item.id }, 'done', 1).length
      if (n > size) [best, size] = [item.id, n]
    }
    if (best) look[slot] = best
  }
  return look
}

const hero = (extra: Partial<Parameters<typeof heroSvg>[0]> = {}): string =>
  heroSvg({
    look: BASE_LOOK,
    mood: 'working',
    accent: '#3B82F6',
    name: 'Pip',
    roleLabel: 'Explorer',
    rank: 'Trailblazer',
    level: 7,
    xpProgress: 0.4,
    xpText: '160 / 400 XP',
    ...extra,
  })

test('the palette and tiers are complete hex colors', async () => {
  for (const c of Object.values(THEME)) expect(/^#[0-9A-F]{6}$/i.test(c)).toBe(true)
  for (const tier of TIERS) {
    expect(/^#[0-9A-F]{6}$/i.test(TIER_COLORS[tier].main)).toBe(true)
    expect(/^#[0-9A-F]{6}$/i.test(TIER_COLORS[tier].glow)).toBe(true)
    expect(TIER_COLORS[tier].label).toBe(TIER_LABELS[tier])
  }
  expect(new Set(TIERS.map(t => TIER_COLORS[t].main)).size).toBe(4)
})

test('every piece is one well-formed SVG document', async () => {
  const look = largestLook()
  const all = [
    hero(),
    hero({ look, mood: 'done', locked: true, streak: 5, width: 480 }),
    hero({ look, width: 720, xpProgress: 1 }),
    xpBarSvg({ progress: 0.5 }),
    xpBarSvg({ progress: 0, label: 'Nothing yet', width: 120, height: 6, color: '#A35CFF' }),
    levelBadgeSvg(1),
    levelBadgeSvg(150, 44),
    detailStripSvg({ name: 'Golden idol', tier: 'legendary', slotLabel: 'Prop', status: 'Locked', requirement: 'Finish 25 agents', progress: 0.6 }),
    detailStripSvg({ name: 'Fedora', tier: 'common', slotLabel: 'Hat', status: 'Equipped' }),
    ...TIERS.flatMap(tier => STATES.map(state => tileSvg({ itemThumb: itemSvg('adventure-fedora'), tier, state }))),
    ...TABS.flatMap(tab => [tabIconSvg(tab, true), tabIconSvg(tab, false)]),
  ]
  for (const svg of all) expect(wellFormed(svg)).toBe(true)
})

test('text is escaped wherever it is embedded', async () => {
  expect(escapeXml(`a<b>&"c'`)).toBe('a&lt;b&gt;&amp;&quot;c&#39;')
  const nasty = 'A<&B'
  const docs = [
    hero({ name: nasty, roleLabel: nasty, rank: nasty, xpText: nasty }),
    xpBarSvg({ progress: 0.3, label: nasty }),
    detailStripSvg({ name: nasty, tier: 'epic', slotLabel: nasty, status: nasty, requirement: nasty, progress: 0.2 }),
  ]
  for (const svg of docs) {
    expect(wellFormed(svg)).toBe(true)
    expect(svg).toContain('A&lt;&amp;B')
    expect(svg.includes('A<&B')).toBe(false)
  }
  // Long names are cut to fit, not overflowed.
  const long = hero({ name: 'An extraordinarily long agent name that never ends' })
  expect(long).toContain('…')
})

test('sizes stay well under the Svg limit, even with the largest look', async () => {
  const look = largestLook()
  for (const mood of ['working', 'done', 'waiting', 'failed'] as const) {
    const svg = hero({ look, mood, locked: true, streak: 12 })
    expect(svg.length < LIMIT).toBe(true)
  }
  let biggest = ''
  for (const item of ALL_ITEMS) {
    const t = itemSvg(item.id, 4)
    if (t.length > biggest.length) biggest = t
  }
  for (const tier of TIERS) {
    for (const state of STATES) expect(tileSvg({ itemThumb: biggest, tier, state, selected: true }).length < 12000).toBe(true)
  }
  expect(xpBarSvg({ progress: 0.5, label: 'x' }).length < 4000).toBe(true)
  expect(levelBadgeSvg(99).length < 2000).toBe(true)
  for (const tab of TABS) expect(tabIconSvg(tab, true).length < 2000).toBe(true)
})

test('each tier, state and selection draws a different tile', async () => {
  const thumb = itemSvg('fantasy-shield')
  const seen = new Set<string>()
  for (const tier of TIERS)
    for (const state of STATES)
      for (const selected of [false, true]) seen.add(tileSvg({ itemThumb: thumb, tier, state, selected }))
  expect(seen.size).toBe(TIERS.length * STATES.length * 2)
  expect(tileSvg({ itemThumb: thumb, tier: 'rare', state: 'available', width: 64 })).toContain('width="64" height="64"')
  // Deterministic: the same input draws the same string.
  expect(tileSvg({ itemThumb: thumb, tier: 'epic', state: 'new' })).toBe(tileSvg({ itemThumb: thumb, tier: 'epic', state: 'new' }))
})

test('animated pieces carry the reduced-motion switch; still ones have no animation', async () => {
  for (const svg of [hero(), xpBarSvg({ progress: 0.5 })]) {
    expect(svg).toContain('animation')
    expect(svg).toContain(REDUCED)
  }
  for (const svg of [
    levelBadgeSvg(3),
    tileSvg({ itemThumb: itemSvg('basic-party-hat'), tier: 'rare', state: 'worn' }),
    tabIconSvg('hat', true),
    detailStripSvg({ name: 'x', tier: 'rare', slotLabel: 'Hat', status: 'Available', requirement: 'y', progress: 0.5 }),
  ])
    expect(svg.includes('animation')).toBe(false)
})

test('the hero shows its parts', async () => {
  const plain = hero()
  expect(plain).toContain('width="560" height="220"')
  expect(plain).toContain('LEVEL 7')
  expect(plain).toContain('Trailblazer')
  expect(plain).toContain('EXPLORER')
  expect(plain).toContain('160 / 400 XP')
  expect(plain.includes('PREVIEW')).toBe(false)
  expect(plain.includes('streak')).toBe(false)
  expect(hero({ locked: true })).toContain('PREVIEW')
  expect(hero({ streak: 4 })).toContain('4-day streak')
  expect(hero({ width: 480 })).toContain('width="480" height="220"')
  // The character is nested with its own crisp edges; the hero around it is smooth.
  expect(plain).toContain('shape-rendering="crispEdges"')
  expect(plain.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 220" width="560" height="220">')).toBe(true)
  // A background item becomes the stage's ambience.
  expect(hero({ look: { ...BASE_LOOK, background: 'scifi-starfield' } })).toContain('preserveAspectRatio="xMidYMid slice"')
})

test('tab icons: every tab, active brighter than inactive, on a 16 grid', async () => {
  for (const tab of TABS) {
    const on = tabIconSvg(tab, true)
    const off = tabIconSvg(tab, false)
    expect(on).toContain('viewBox="0 0 16 16"')
    expect(on).toContain(`fill="${THEME.glow}"`)
    expect(off).toContain(`fill="${THEME.textDim}"`)
    for (const m of on.matchAll(/M(\d+) (\d+)h(\d+)/g)) {
      expect(Number(m[1]) >= 0 && Number(m[1]) + Number(m[3]) <= 16).toBe(true)
      expect(Number(m[2]) >= 0 && Number(m[2]) < 16).toBe(true)
    }
  }
  expect(new Set(TABS.map(t => tabIconSvg(t, true))).size).toBe(TABS.length)
  expect(tabIconSvg('goals', true, 24)).toContain('width="24" height="24"')
})

test('badges, bars and the detail strip', async () => {
  expect(levelBadgeSvg(12)).toContain('>12</text>')
  expect(levelBadgeSvg(12)).toContain('width="28" height="28"')
  expect(levelBadgeSvg(-3)).toContain('>0</text>')
  expect(xpBarSvg({ progress: 0.68, label: 'XP' })).toContain('68%')
  expect(xpBarSvg({ progress: 2, label: 'XP' })).toContain('100%')
  expect(xpBarSvg({ progress: Number.NaN, label: 'XP' })).toContain('0%')
  const locked = detailStripSvg({ name: 'Golden idol', tier: 'legendary', slotLabel: 'Prop', status: 'Locked', requirement: 'Finish 25 agents', progress: 0.62 })
  expect(locked).toContain('LEGENDARY')
  expect(locked).toContain('LOCKED')
  expect(locked).toContain('62%')
  expect(locked).toContain(TIER_COLORS.legendary.main)
  const worn = detailStripSvg({ name: 'Fedora', tier: 'common', slotLabel: 'Hat', status: 'Equipped' })
  expect(worn.includes('%')).toBe(false)
  expect(worn).toContain('EQUIPPED')
})

test('the sizes the dressing room gives its Svgs are the ones they draw at', async () => {
  const look = BASE_LOOK
  const hero = heroSvg({ look, mood: 'working', accent: '#3BA37A', name: 'x', roleLabel: 'y', rank: 'z', level: 1, xpProgress: 0.3, xpText: '1 / 2', width: 480 })
  expect(hero).toContain(`height="${HERO_HEIGHT}"`)
  expect(detailStripSvg({ name: 'x', tier: 'rare', slotLabel: 'Hat', status: 'Locked', width: 400 })).toContain(`height="${DETAIL_HEIGHT}"`)
  for (const o of [{}, { label: 'Earned' }, { height: 6 }, { label: 'x', height: 6 }]) {
    expect(xpBarSvg({ progress: 0.5, width: 120, ...o })).toContain(`height="${xpBarHeight(o)}"`)
  }
})

test('the save box art and the color swatches: pixel icons at their sizes', async () => {
  const icons: RailIcon[] = ['save', 'discard', 'dot']
  const drawn = icons.map(icon => railIconSvg(icon, THEME.glow))
  for (const svg of drawn) {
    expect(wellFormed(svg)).toBe(true)
    expect(svg).toContain('shape-rendering="crispEdges"')
    expect(svg).toContain('width="14" height="14"')
  }
  expect(new Set(drawn).size).toBe(icons.length)
  const plain = swatchSvg('#4A86E8')
  const picked = swatchSvg('#4A86E8', true)
  for (const svg of [plain, picked, swatchSvg('not a color', false, 30)]) {
    expect(wellFormed(svg)).toBe(true)
    expect(svg).toContain('shape-rendering="crispEdges"')
  }
  expect(plain).toContain('#4A86E8')
  expect(plain).toContain('width="22" height="22"')
  // Selected: a bright ring.
  expect(picked).toContain(THEME.glow)
  expect(plain).not.toContain(THEME.glow)
})
