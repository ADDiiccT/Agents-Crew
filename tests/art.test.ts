import { expect, test } from 'claude-code/testing'

import { cacheSize, critterSvg, hatEmoji, itemSvg, lookEmoji, lookSvg } from '../hooks/art'
import type { Mood } from '../hooks/art'
import { ALL_ITEMS, ITEM_BY_ID, SLOTS, itemsFor } from '../hooks/wardrobe'
import type { Item, Slot } from '../hooks/wardrobe'
import { BASE_LOOK, lookFromHat } from '../hooks/wardrobe/legacy'
import type { Look } from '../types'

const LIMIT = 131072
const log = (msg: string): void => (globalThis as { console?: { log: (m: string) => void } }).console?.log(msg)
const MOODS: Mood[] = ['working', 'waiting', 'done', 'failed']

/** Tags balance, every attribute is quoted, and it is one <svg> document. */
function wellFormed(svg: string): boolean {
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') || !svg.endsWith('</svg>')) return false
  const stack: string[] = []
  const tag = /<(\/?)([a-zA-Z]+)((?:\s+[a-zA-Z-:]+="[^"<>]*")*)\s*(\/?)>/g
  let last = 0
  for (let m = tag.exec(svg); m; m = tag.exec(svg)) {
    if (svg.slice(last, m.index).includes('<')) return false
    last = tag.lastIndex
    const [, close, name, , self] = m
    if (self) continue
    if (close) {
      if (stack.pop() !== name) return false
    } else stack.push(name!)
  }
  return stack.length === 0 && !svg.slice(last).includes('<')
}

test('looks are well-formed SVG that scales with size', async () => {
  for (const mood of MOODS) {
    const svg = lookSvg(BASE_LOOK, mood)
    expect(wellFormed(svg)).toBe(true)
    expect(svg).toContain('viewBox="0 0 26 20"')
    expect(svg).toContain('width="104" height="80"')
  }
  expect(lookSvg(BASE_LOOK, 'working', 2)).toContain('width="52" height="40"')
  expect(lookSvg(BASE_LOOK, 'working', 6)).toContain('width="156" height="120"')
  expect(lookSvg(BASE_LOOK, 'working')).toContain('shape-rendering="crispEdges"')
})

test('animation is CSS, off under reduced motion, and absent when still', async () => {
  const live = lookSvg(BASE_LOOK, 'working')
  expect(live).toContain('@media (prefers-reduced-motion:reduce){*{animation:none!important}}')
  expect(live).toContain('class="bob"')
  expect(live).toContain('class="eye"')
  const still = lookSvg(BASE_LOOK, 'working', 4, { still: true })
  expect(still.includes('animation')).toBe(false)
  expect(still.includes('class=')).toBe(false)
})

test('each mood draws differently', async () => {
  const drawn = MOODS.map(mood => lookSvg(BASE_LOOK, mood))
  expect(new Set(drawn).size).toBe(4)
  expect(drawn[1]).toContain('opacity="0.65"')
  expect(drawn[1]).toContain('>z</text>')
  expect(drawn[2]).toContain('#2E9E5B')
  expect(drawn[2]).toContain('class="cel')
  expect(drawn[3]).toContain('#5DADE2')
})

test('unknown ids fall back to the plain critter', async () => {
  const odd: Look = { ...BASE_LOOK, body: 'nope', eyes: 'nope', hat: 'nope', pet: 'basic-clay', background: '' }
  expect(lookSvg(odd, 'working')).toBe(lookSvg(BASE_LOOK, 'working'))
  expect(itemSvg('no-such-item')).toBe(itemSvg('basic-clay'))
  expect(lookEmoji(odd)).toBe('🟧')
})

test('body colors and accents fill the palette tokens', async () => {
  expect(lookSvg({ ...BASE_LOOK, body: 'basic-mint' }, 'working')).toContain('#7CC6A4')
  expect(lookSvg(BASE_LOOK, 'working')).toContain('#D97757')
  // A bad accent cannot break out of the attribute.
  const svg = lookSvg(BASE_LOOK, 'working', 4, { accent: '"><script>' })
  expect(wellFormed(svg)).toBe(true)
})

test('every wardrobe item renders as a small thumbnail', async () => {
  let max = 0
  for (const item of ALL_ITEMS) {
    const svg = itemSvg(item.id, 3, { accent: '#3B82F6' })
    expect(wellFormed(svg)).toBe(true)
    max = Math.max(max, svg.length)
    for (const mood of MOODS) expect(wellFormed(lookSvg({ ...BASE_LOOK, [item.slot]: item.id }, mood, 4, { accent: '#3B82F6' }))).toBe(true)
  }
  log(`items: ${ALL_ITEMS.length}, largest thumbnail: ${max} chars`)
  expect(max).toBeLessThan(20000)
})

test('a fully dressed look stays far under the Svg source limit', async () => {
  // The densest real item per slot…
  const look: Look = { ...BASE_LOOK }
  for (const slot of SLOTS) {
    const dense = itemsFor(slot).sort((a, b) => weight(b) - weight(a))[0]
    if (dense) look[slot] = dense.id
  }
  let real = 0
  for (const mood of MOODS) real = Math.max(real, lookSvg(look, mood, 4, { accent: '#3B82F6' }).length)
  // …and a pathological one: every slot a full-canvas checkerboard of two colors.
  const byId = ITEM_BY_ID as Map<string, Item>
  const worst: Look = { ...BASE_LOOK }
  const lines = Array.from({ length: 20 }, (_, y) => (y % 2 ? 'ab' : 'ba').repeat(13))
  for (const slot of SLOTS) {
    if (slot === 'body' || slot === 'eyes') continue
    const id = `test-worst-${slot}`
    byId.set(id, { id, slot, theme: 'basic', label: id, emoji: '🧪', anim: 'twinkle', layers: [{ row: 0, lines, palette: { a: '$accent', b: '#123456' } }] })
    worst[slot as Exclude<Slot, 'body' | 'eyes'>] = id
  }
  let pathological = 0
  for (const mood of MOODS) {
    const svg = lookSvg(worst, mood, 4, { accent: '#3B82F6' })
    expect(wellFormed(svg)).toBe(true)
    pathological = Math.max(pathological, svg.length)
  }
  for (const slot of SLOTS) byId.delete(`test-worst-${slot}`)
  log(`max SVG length: dressed ${real}, pathological ${pathological}`)
  expect(real).toBeLessThan(LIMIT / 4)
  expect(pathological).toBeLessThan(LIMIT)
})

const weight = (item: Item): number => item.layers.reduce((n, l) => n + l.lines.join('').replace(/\./g, '').length, 0)

test('the cache stays bounded', async () => {
  for (let size = 1; size <= 900; size++) lookSvg(BASE_LOOK, 'done', size / 10)
  expect(cacheSize()).toBeLessThanOrEqual(400)
  expect(cacheSize()).toBeGreaterThan(0)
})

test('legacy hats still draw and pick their emoji', async () => {
  expect(critterSvg('pith', 'working', 4)).toBe(lookSvg(lookFromHat('pith'), 'working', 4))
  expect(wellFormed(critterSvg('wig', 'done', 5))).toBe(true)
  expect(critterSvg('party', 'working')).toContain('#E84C8B')
  expect(hatEmoji('crown')).toBe('👑')
  expect(lookEmoji(lookFromHat('wig'))).toBe('⚖️')
})

test('a body color with a sheen adds soft wisps and twinkling glints', async () => {
  const byId = ITEM_BY_ID as Map<string, Item>
  const id = 'test-sheen-color'
  byId.set(id, { id, slot: 'body', theme: 'basic', label: id, emoji: '🧪', layers: [], tint: { body: '#204060', shade: '#102030', sheen: '#FFEEAA' } })
  const look: Look = { ...BASE_LOOK, body: id }
  const live = lookSvg(look, 'working')
  expect(wellFormed(live)).toBe(true)
  expect(live).toContain('#FFEEAA')
  expect(live).toContain('class="a a-twinkle"')
  const still = lookSvg(look, 'working', 4, { still: true })
  expect(still).toContain('#FFEEAA')
  expect(still.includes('class=')).toBe(false)
  // Colors without one draw exactly as before, and a bad sheen is ignored.
  expect(lookSvg({ ...BASE_LOOK, body: 'basic-mint' }, 'working').includes('class="a a-twinkle"')).toBe(false)
  byId.set(id, { id, slot: 'body', theme: 'basic', label: id, emoji: '🧪', layers: [], tint: { body: '#204060', shade: '#102030', sheen: '"><x' } })
  const bad = lookSvg(look, 'done', 3)
  expect(wellFormed(bad)).toBe(true)
  expect(bad.includes('class="a a-twinkle"')).toBe(false)
  byId.delete(id)
  // The legendary Nebula uses it.
  expect(ITEM_BY_ID.get('color-nebula')?.tint?.sheen).toBeTruthy()
})
