// Draws the README's images with the mod's own art code, so they match the app.
//
//   node --import ./docs/art/register.mjs docs/art/make-readme-art.mjs
//
// Writes docs/images/hero.svg, rarity.svg and legendary.svg.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const { lookSvg, itemSvg } = await import(join(root, 'hooks/art.ts'))
const { tileSvg, TIER_COLORS, THEME } = await import(join(root, 'hooks/ui-art.ts'))
const { ALL_ITEMS, ITEM_BY_ID } = await import(join(root, 'hooks/wardrobe/index.ts'))
const { BASE_LOOK } = await import(join(root, 'hooks/wardrobe/legacy.ts'))
const { UNLOCKS } = await import(join(root, 'hooks/unlocks.ts'))
const { tierOf } = await import(join(root, 'hooks/xp.ts'))

const out = join(root, 'docs/images')
mkdirSync(out, { recursive: true })

const NS = 'xmlns="http://www.w3.org/2000/svg"'
const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** An SVG document placed at x, y with size w × h inside another. */
function nest(svg, x, y, w, h) {
  const open = svg.slice(0, svg.indexOf('>') + 1)
  const cleaned = open.replace(/\s(width|height|x|y)="[^"]*"/g, '')
  return cleaned.replace(/^<svg/, `<svg x="${x}" y="${y}" width="${w}" height="${h}"`) + svg.slice(open.length)
}

/** Lines of at most `max` characters, split at spaces. */
function wrap(text, max) {
  const lines = []
  let line = ''
  for (const word of text.split(' ')) {
    if (line && (line + ' ' + word).length > max) {
      lines.push(line)
      line = word
    } else line = line ? line + ' ' + word : word
  }
  if (line) lines.push(line)
  return lines
}

const background = (W, H, id) =>
  `<defs>` +
  `<linearGradient id="${id}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101833"/><stop offset="1" stop-color="${THEME.bg}"/></linearGradient>` +
  `<radialGradient id="${id}glow" cx=".5" cy="0" r=".8"><stop offset="0" stop-color="${THEME.accent}" stop-opacity=".16"/><stop offset="1" stop-color="${THEME.accent}" stop-opacity="0"/></radialGradient>` +
  `</defs>` +
  `<rect width="${W}" height="${H}" rx="18" fill="url(#${id}bg)"/>` +
  `<rect width="${W}" height="${H}" rx="18" fill="url(#${id}glow)"/>` +
  `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="17.5" fill="none" stroke="${THEME.line}"/>`

const look = parts => ({ ...BASE_LOOK, ...parts })

// ---------------------------------------------------------------- hero

function hero() {
  const W = 1200
  const H = 404
  const crew = [
    { name: 'Scout Juniper', role: 'Explorer', color: '#3DDC97', look: look({ hat: 'adventure-pith', outfit: 'adventure-khaki-vest', back: 'adventure-backpack', prop: 'adventure-compass', pet: 'adventure-pup' }) },
    { name: 'Merlo', role: 'Wizard', color: '#A35CFF', look: look({ hat: 'fantasy-wizard-hat', outfit: 'fantasy-wizard-robe', face: 'fantasy-wizard-beard', prop: 'fantasy-magic-staff', effect: 'fantasy-sparkles' }) },
    { name: 'Kaito', role: 'Shogun', color: '#FF6B7A', look: look({ hat: 'japanese-dawn-kabuto', face: 'japanese-menpo', outfit: 'japanese-samurai-armor', prop: 'japanese-golden-katana', pet: 'japanese-shiba' }) },
    { name: 'Glitch', role: 'Netrunner', color: '#FF4FD8', look: look({ body: 'cyberpunk-chrome', hat: 'cyberpunk-mohawk', face: 'cyberpunk-neon-visor', outfit: 'cyberpunk-techwear', prop: 'cyberpunk-neon-katana', pet: 'cyberpunk-cyber-cat' }) },
    { name: 'Nova', role: 'Moonwalker', color: '#4CC9FF', look: look({ hat: 'space-eva-helmet', outfit: 'space-eva-suit', back: 'space-life-support', prop: 'space-flag', pet: 'space-rover' }) },
    { name: 'Sterling', role: 'Chairman', color: '#7FB2FF', look: look({ hat: 'corporate-top-hat', face: 'corporate-monocle', outfit: 'corporate-power-suit', prop: 'corporate-golden-briefcase', pet: 'corporate-golden-bull' }) },
    { name: 'King Alder', role: 'Monarch', color: '#E8B04B', look: look({ hat: 'medieval-imperial-crown', face: 'medieval-royal-beard', outfit: 'medieval-ermine-robe', back: 'medieval-royal-cape', prop: 'medieval-scepter', pet: 'medieval-falcon' }) },
    { name: 'Maj. Flint', role: 'Marshal', color: '#9DBB6A', look: look({ hat: 'military-marshal-cap', face: 'military-aviators', outfit: 'military-dress-uniform', prop: 'military-squad-standard', pet: 'military-guard-dog' }) },
    { name: 'Mocha', role: 'Barista', color: '#F472B6', look: look({ body: 'basic-rose', hat: 'cozy-beanie', outfit: 'cozy-apron', prop: 'cozy-mug', pet: 'cozy-cat' }) },
    { name: 'Goldie', role: 'Legend', color: '#FFDB8F', look: look({ body: 'basic-gold', hat: 'adventure-legend-hat', outfit: 'cozy-crew-sweater', back: 'back-phoenix-wings', effect: 'fx-golden-aura' }) },
  ]
  for (const c of crew) for (const id of Object.values(c.look)) if (id !== 'none' && !ITEM_BY_ID.has(id)) throw new Error(`hero: no item ${id}`)
  const cellW = 110
  const cellH = Math.round((cellW * 20) / 26)
  const gap = 6
  const rowW = crew.length * cellW + (crew.length - 1) * gap
  const x0 = (W - rowW) / 2
  const floor = 318

  let figures = ''
  crew.forEach((c, i) => {
    const x = x0 + i * (cellW + gap)
    const y = floor - cellH + 6
    const fig = nest(lookSvg(c.look, 'working', 1, { still: true, bare: true, accent: c.color }), 0, 0, cellW, cellH)
    figures +=
      `<ellipse cx="${x + cellW / 2}" cy="${floor + 4}" rx="38" ry="6" fill="${c.color}" opacity=".18"/>` +
      `<g class="bob" style="animation-delay:${(-i * 0.37).toFixed(2)}s"><g transform="translate(${x} ${y})">${fig}</g></g>` +
      `<text x="${x + cellW / 2}" y="${floor + 34}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${THEME.text}">${esc(c.name)}</text>` +
      `<text x="${x + cellW / 2}" y="${floor + 50}" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="1.2" fill="${c.color}">${esc(c.role.toUpperCase())}</text>`
  })

  // Twinkling stars behind the title.
  let stars = ''
  for (let i = 0; i < 46; i += 1) {
    const x = (i * 263) % W
    const y = 18 + ((i * 97) % 150)
    const r = i % 5 === 0 ? 1.6 : 1
    stars += `<circle class="tw" style="animation-delay:${((i * 0.53) % 3).toFixed(2)}s" cx="${x}" cy="${y}" r="${r}" fill="${THEME.glow}"/>`
  }

  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}" role="img" aria-label="Agent Crew: a parade of pixel Claude critters dressed from eleven themes">` +
    `<style>` +
    `@keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}` +
    `@keyframes tw{0%,100%{opacity:.15}50%{opacity:.9}}` +
    `.bob{animation:bob 1.6s ease-in-out infinite}.tw{animation:tw 3s ease-in-out infinite}` +
    `@media (prefers-reduced-motion:reduce){*{animation:none!important}}` +
    `</style>` +
    background(W, H, 'hero') +
    stars +
    `<text x="${W / 2}" y="92" text-anchor="middle" font-size="64" font-weight="800" letter-spacing="6" fill="${THEME.text}">AGENT CREW</text>` +
    `<text x="${W / 2}" y="128" text-anchor="middle" font-size="19" fill="${THEME.textDim}">Your Claude Code agents, as a crew you can watch, dress and level up</text>` +
    `<rect x="${W / 2 - 40}" y="146" width="80" height="3" rx="1.5" fill="${THEME.accent}"/>` +
    `<rect x="40" y="${floor + 2}" width="${W - 80}" height="1" fill="${THEME.line}"/>` +
    figures +
    `</svg>`
  )
}

// ---------------------------------------------------------------- rarity ladder

function rarity() {
  const W = 1200
  const H = 330
  const steps = [
    { tier: 'common', item: 'adventure-pith', how: 'Free for every role' },
    { tier: 'rare', item: 'adventure-fedora', how: 'Role reaches level 5' },
    { tier: 'epic', item: 'fantasy-knight-helmet', how: 'Role reaches level 10' },
    { tier: 'legendary', item: 'fantasy-baby-dragon', how: 'Earn a milestone' },
  ]
  const tile = 150
  const colW = 260
  const x0 = (W - steps.length * colW) / 2
  let body = ''
  steps.forEach((s, i) => {
    const t = TIER_COLORS[s.tier]
    const cx = x0 + i * colW + colW / 2
    const item = ITEM_BY_ID.get(s.item)
    body +=
      `<ellipse cx="${cx}" cy="${58 + tile / 2}" rx="${tile * 0.75}" ry="${tile * 0.6}" fill="${t.main}" opacity="${s.tier === 'common' ? 0.05 : 0.13}"/>` +
      nest(tileSvg({ itemThumb: itemSvg(s.item, 3), tier: s.tier, state: 'available', width: tile }), cx - tile / 2, 58, tile, tile) +
      `<text x="${cx}" y="248" text-anchor="middle" font-size="12" font-weight="800" letter-spacing="2" fill="${t.glow}">${t.label.toUpperCase()}</text>` +
      `<text x="${cx}" y="274" text-anchor="middle" font-size="16" font-weight="700" fill="${THEME.text}">${esc(item?.label ?? s.item)}</text>` +
      `<text x="${cx}" y="296" text-anchor="middle" font-size="13" fill="${THEME.textDim}">${esc(s.how)}</text>`
    if (i < steps.length - 1) {
      const ax = x0 + (i + 1) * colW
      body += `<path d="M${ax - 10} ${133} h14 m-6 -6 l6 6 l-6 6" stroke="${THEME.textDim}" stroke-width="2.5" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>`
    }
  })

  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}" role="img" aria-label="Rarity tiers: common, rare at level 5, epic at level 10, legendary from milestones">` +
    background(W, H, 'rar') +
    `<text x="40" y="38" font-size="13" font-weight="800" letter-spacing="2.4" fill="${THEME.textDim}">FROM RECRUIT TO LEGEND</text>` +
    body +
    `</svg>`
  )
}

// ---------------------------------------------------------------- legendary gallery

function legendary() {
  const items = ALL_ITEMS.filter(item => item.unlock && tierOf(item.id) === 'legendary')
  const cols = 6
  const cellW = 190
  const cellH = 222
  const tile = 104
  const W = cols * cellW + 40
  const rows = Math.ceil(items.length / cols)
  const H = 70 + rows * cellH + 10
  const gold = TIER_COLORS.legendary
  let body = ''
  items.forEach((item, i) => {
    const row = Math.floor(i / cols)
    const inRow = Math.min(cols, items.length - row * cols)
    const offset = ((cols - inRow) * cellW) / 2
    const cx = 20 + offset + (i % cols) * cellW + cellW / 2
    const y = 64 + row * cellH
    const u = UNLOCKS[item.unlock]
    body +=
      nest(tileSvg({ itemThumb: itemSvg(item.id, 3), tier: 'legendary', state: 'available', width: tile }), cx - tile / 2, y, tile, tile) +
      `<text x="${cx}" y="${y + tile + 24}" text-anchor="middle" font-size="14" font-weight="700" fill="${THEME.text}">${esc(item.label)}</text>` +
      `<text x="${cx}" y="${y + tile + 42}" text-anchor="middle" font-size="11" font-weight="700" letter-spacing=".6" fill="${gold.glow}">${esc(u.label)}</text>` +
      wrap(u.hint, 26)
        .slice(0, 3)
        .map((line, n) => `<text x="${cx}" y="${y + tile + 60 + n * 15}" text-anchor="middle" font-size="11.5" fill="${THEME.textDim}">${esc(line)}</text>`)
        .join('')
  })

  return (
    `<svg ${NS} viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}" role="img" aria-label="All ${items.length} legendary items and the milestones that unlock them">` +
    background(W, H, 'leg') +
    `<text x="40" y="40" font-size="13" font-weight="800" letter-spacing="2.4" fill="${gold.glow}">${items.length} LEGENDARY ITEMS</text>` +
    `<text x="${W - 40}" y="40" text-anchor="end" font-size="13" fill="${THEME.textDim}">Each unlocks with a milestone, for every role</text>` +
    body +
    `</svg>`
  )
}

for (const [name, make] of [['hero', hero], ['rarity', rarity], ['legendary', legendary]]) {
  const svg = make()
  writeFileSync(join(out, `${name}.svg`), svg)
  console.log(`${name}.svg  ${(svg.length / 1024).toFixed(0)} KB`)
}
