import { expect, test } from 'claude-code/testing'

import { itemSvg } from '../hooks/art'
import {
  CREW_HERO_WIDE,
  GOLD,
  PAGE_DOTS_HEIGHT,
  ROLE_CHIP_HEIGHT,
  TROPHY,
  UNLOCK_CARD_HEIGHT,
  crestTier,
  crewEmblemSvg,
  crewHeroHeight,
  crewHeroSvg,
  groupDigits,
  pageDotsSvg,
  rankPips,
  roleLevelSvg,
  trophiesPerRow,
  trophyHeight,
  trophySvg,
  unlockCardSvg,
} from '../hooks/goals-art'
import type { Tier } from '../hooks/wardrobe'

const LIMIT = 131072
const TIERS: Tier[] = ['common', 'rare', 'epic', 'legendary']
const REDUCED = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'
const NASTY = `A<&B"'>`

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

/** The root element's width and height attributes. */
function size(svg: string): { w: number; h: number } {
  const head = svg.slice(0, svg.indexOf('>'))
  return { w: Number(/\swidth="(\d+)"/.exec(head)?.[1]), h: Number(/\sheight="(\d+)"/.exec(head)?.[1]) }
}

const thumb = itemSvg('fantasy-baby-dragon', 2)
const hero = (extra: Partial<Parameters<typeof crewHeroSvg>[0]> = {}): string =>
  crewHeroSvg({ level: 6, progress: 0.5, into: 1203, needed: 2348, rank: 'Veteran', ...extra })
const card = (extra: Partial<Parameters<typeof unlockCardSvg>[0]> = {}): string =>
  unlockCardSvg({ itemThumb: thumb, tier: 'legendary', name: 'Baby dragon', requirement: 'Finish 100 agents in all (77 / 100)', progress: 0.77, ...extra })
const trophy = (extra: Partial<Parameters<typeof trophySvg>[0]> = {}): string =>
  trophySvg({ earned: false, progress: 0.4, itemThumb: thumb, label: 'Centurion', ...extra })

function every(): string[] {
  return [
    crewEmblemSvg({ level: 1, progress: 0 }),
    crewEmblemSvg({ level: 12, progress: 0.85, size: 120 }),
    crewEmblemSvg({ level: 5000, progress: 1, size: 240 }),
    hero(),
    hero({ stats: [{ label: 'Milestones', value: '6 / 17' }, { label: 'Streak', value: '4 days' }] }),
    hero({ width: 600, stats: [{ label: 'A', value: '1' }] }),
    hero({ width: 600, rank: undefined, needed: 0 }),
    ...TIERS.flatMap(tier => [card({ tier }), card({ tier, highlight: true, width: 140, progress: 0 })]),
    trophy(),
    trophy({ earned: true }),
    trophy({ itemThumb: undefined }),
    trophy({ earned: true, itemThumb: undefined, width: 60, detail: '100 / 100' }),
    trophy({ itemThumb: itemSvg('scene-sunrise', 2) }),
    roleLevelSvg({ level: 7, label: 'Explorer', progress: 0.4, color: '#3DDC97' }),
    roleLevelSvg({ level: 1500, label: 'Planner', progress: 0, width: 200 }),
    pageDotsSvg({ pages: 3, page: 1 }),
  ]
}

test('every piece is one well-formed SVG document under the size limit', async () => {
  for (const svg of every()) {
    expect(wellFormed(svg)).toBe(true)
    expect(svg.length < LIMIT).toBe(true)
  }
})

test('output is deterministic', async () => {
  expect(every().join('\n')).toBe(every().join('\n'))
})

test('every piece declares its size, and the size helpers match it', async () => {
  expect(size(crewEmblemSvg({ level: 3, progress: 0.2 }))).toEqual({ w: 168, h: 168 })
  expect(size(crewEmblemSvg({ level: 3, progress: 0.2, size: 96 }))).toEqual({ w: 96, h: 96 })
  expect(size(hero())).toEqual({ w: 260, h: crewHeroHeight({}) })
  const stats = [{ label: 'x', value: 'y' }]
  expect(size(hero({ stats }))).toEqual({ w: 260, h: crewHeroHeight({ stats }) })
  expect(size(hero({ width: CREW_HERO_WIDE, stats }))).toEqual({ w: CREW_HERO_WIDE, h: crewHeroHeight({ width: CREW_HERO_WIDE, stats }) })
  expect(crewHeroHeight({ width: CREW_HERO_WIDE }) < crewHeroHeight({ width: 260 })).toBe(true)
  expect(size(card())).toEqual({ w: 184, h: UNLOCK_CARD_HEIGHT })
  expect(size(card({ width: 220 }))).toEqual({ w: 220, h: UNLOCK_CARD_HEIGHT })
  expect(size(card({ width: 20 }))).toEqual({ w: 184, h: UNLOCK_CARD_HEIGHT })
  expect(size(trophy())).toEqual({ w: TROPHY.width, h: TROPHY.height })
  expect(size(trophy({ width: 63 }))).toEqual({ w: 63, h: trophyHeight(63) })
  expect(size(roleLevelSvg({ level: 2, label: 'R', progress: 0.1 }))).toEqual({ w: 124, h: ROLE_CHIP_HEIGHT })
  expect(size(pageDotsSvg({ pages: 2, page: 0 })).h).toBe(PAGE_DOTS_HEIGHT)
  for (const bad of [NaN, -5, Infinity, 3]) {
    expect(size(crewEmblemSvg({ level: 1, progress: 0, size: bad })).w).toBe(168)
    expect(size(trophy({ width: bad })).w).toBe(TROPHY.width)
  }
})

test('text is escaped wherever it is embedded', async () => {
  const docs = [
    hero({ rank: NASTY, stats: [{ label: NASTY, value: NASTY }] }),
    hero({ width: 600, rank: NASTY, stats: [{ label: NASTY, value: NASTY }] }),
    card({ name: NASTY, requirement: `${NASTY} and (${NASTY})` }),
    trophy({ label: NASTY, detail: NASTY }),
    trophy({ earned: true, label: NASTY }),
    roleLevelSvg({ level: 3, label: NASTY, progress: 0.5 }),
  ]
  for (const svg of docs) {
    expect(wellFormed(svg)).toBe(true)
    expect(svg.includes('A<&B')).toBe(false)
    expect(svg.includes('A&lt;&amp;B')).toBe(true)
  }
})

test('progress is clamped: out-of-range and non-numbers draw like 0 or 1', async () => {
  expect(crewEmblemSvg({ level: 4, progress: 7 })).toBe(crewEmblemSvg({ level: 4, progress: 1 }))
  expect(crewEmblemSvg({ level: 4, progress: -2 })).toBe(crewEmblemSvg({ level: 4, progress: 0 }))
  expect(crewEmblemSvg({ level: 4, progress: NaN })).toBe(crewEmblemSvg({ level: 4, progress: 0 }))
  expect(card({ progress: 3 })).toBe(card({ progress: 1 }))
  expect(card({ progress: -1 })).toBe(card({ progress: 0 }))
  expect(card({ progress: 3 }).includes('>100%<')).toBe(true)
  expect(card({ progress: -1 }).includes('>0%<')).toBe(true)
  expect(trophy({ progress: 9 })).toBe(trophy({ progress: 1 }))
  expect(trophy({ progress: -9 })).toBe(trophy({ progress: 0 }))
  expect(roleLevelSvg({ level: 2, label: 'R', progress: 5 })).toBe(roleLevelSvg({ level: 2, label: 'R', progress: 1 }))
  expect(hero({ progress: 2 })).toBe(hero({ progress: 1 }))
})

test('animated pieces carry the reduced-motion rule; static ones have no animation', async () => {
  const animated = [crewEmblemSvg({ level: 6, progress: 0.4 }), hero(), card({ tier: 'legendary' }), card({ tier: 'common', highlight: true }), trophy({ earned: true })]
  for (const svg of animated) {
    expect(svg.includes('animation:')).toBe(true)
    expect(svg.includes(REDUCED)).toBe(true)
  }
  const still = [card({ tier: 'common' }), card({ tier: 'rare' }), trophy({ earned: false }), roleLevelSvg({ level: 2, label: 'R', progress: 0.5 }), pageDotsSvg({ pages: 4, page: 2 })]
  for (const svg of still) expect(svg.includes('animation:')).toBe(false)
})

test('earned trophies are gold; locked ones are silhouettes with a progress ring', async () => {
  const won = trophy({ earned: true })
  const locked = trophy({ earned: false, progress: 0.5 })
  expect(won.includes(GOLD.main)).toBe(true)
  expect(won.includes('EARNED')).toBe(true)
  expect(won.includes('feColorMatrix')).toBe(false)
  expect(locked.includes('feColorMatrix')).toBe(true)
  expect(locked.includes('stroke-dasharray')).toBe(true)
  expect(locked.includes('>50%<')).toBe(true)
  // The item art is nested in both.
  expect(won.includes('shape-rendering="crispEdges"')).toBe(true)
  expect(locked.includes('shape-rendering="crispEdges"')).toBe(true)
  // A whole-canvas scene can't make a silhouette: the cup stands in until earned.
  const scene = itemSvg('scene-sunrise', 2)
  expect(trophy({ itemThumb: scene }).includes('crispEdges')).toBe(false)
  expect(trophy({ itemThumb: scene, earned: true }).includes('crispEdges')).toBe(true)
})

test('cards show the tier, the item art, and a NEXT UP tag only when highlighted', async () => {
  const svg = card({ tier: 'epic' })
  expect(svg.includes('>EPIC<')).toBe(true)
  expect(svg.includes('crispEdges')).toBe(true)
  expect(svg.includes('NEXT UP')).toBe(false)
  expect(card({ highlight: true }).includes('NEXT UP')).toBe(true)
  // An unknown tier falls back to common rather than throwing.
  expect(card({ tier: 'mythic' as Tier }).includes('>COMMON<')).toBe(true)
  // The parenthetical count stays together on one line.
  const lines = [...card({ width: 160 }).matchAll(/font-size="11" fill="[^"]+">([^<]*)</g)].map(m => m[1])
  expect(lines.some(l => l === '(77 / 100)' || l?.endsWith('(77 / 100)'))).toBe(true)
})

test('the hero names the level, rank and XP', async () => {
  const svg = hero()
  expect(svg.includes('CREW LEVEL 6')).toBe(true)
  expect(svg.includes('>Veteran<')).toBe(true)
  expect(svg.includes('1,203 / 2,348 XP')).toBe(true)
  expect(svg.includes('1,145 XP to level 7')).toBe(true)
  expect(hero({ rank: '' }).includes('>Level 6<')).toBe(true)
})

test('helpers', async () => {
  expect(groupDigits(1234567)).toBe('1,234,567')
  expect(groupDigits(12)).toBe('12')
  expect(groupDigits(-3)).toBe('0')
  expect(crestTier(1)).toBe('accent')
  expect(crestTier(10)).toBe('epic')
  expect(crestTier(15)).toBe('legendary')
  expect(rankPips(1)).toBe(0)
  expect(rankPips(5)).toBe(2)
  expect(rankPips(99)).toBe(6)
  expect(trophiesPerRow(592, 76, 8)).toBe(7)
  expect(trophiesPerRow(10)).toBe(1)
  expect(trophiesPerRow(NaN)).toBe(1)
  expect(pageDotsSvg({ pages: 1, page: 0 })).toBe('')
  expect(pageDotsSvg({ pages: 3, page: 99 })).toBe(pageDotsSvg({ pages: 3, page: 2 }))
})
