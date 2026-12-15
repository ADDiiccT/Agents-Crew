// Draws one wardrobe theme as a contact sheet: every item worn by the critter
// (on a plain look), with its tier, slot and label, so a pack can be checked by eye.
//
//   node --import ./docs/art/register.mjs docs/art/pack-sheet.mjs <theme>
//
// Writes previews/packs/<theme>.svg, then a PNG of it next to it (macOS Quick Look).

import { execFileSync } from 'node:child_process'
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const theme = process.argv[2]
if (!theme) throw new Error('usage: pack-sheet.mjs <theme>')
const { lookSvg } = await import(join(root, 'hooks/art.ts'))
const { TIER_COLORS } = await import(join(root, 'hooks/ui-art.ts'))
const { ALL_ITEMS } = await import(join(root, 'hooks/wardrobe/index.ts'))
const { BASE_LOOK } = await import(join(root, 'hooks/wardrobe/legacy.ts'))
const { tierOf } = await import(join(root, 'hooks/xp.ts'))

const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const nest = (svg, x, y, w, h) => {
  const open = svg.slice(0, svg.indexOf('>') + 1)
  return open.replace(/\s(width|height|x|y)="[^"]*"/g, '').replace(/^<svg/, `<svg x="${x}" y="${y}" width="${w}" height="${h}"`) + svg.slice(open.length)
}
const ORDER = { common: 0, rare: 1, epic: 2, legendary: 3 }
const items = ALL_ITEMS.filter(i => i.theme === theme).sort((a, b) => ORDER[tierOf(a.id)] - ORDER[tierOf(b.id)])
const COLS = 5, CW = 200, CH = 230
const rows = Math.max(1, Math.ceil(items.length / COLS))
let body = ''
items.forEach((item, i) => {
  const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH
  const tier = tierOf(item.id), c = TIER_COLORS[tier]
  const look = { ...BASE_LOOK, [item.slot]: item.id }
  body += `<rect x="${x + 6}" y="${y + 6}" width="${CW - 12}" height="${CH - 12}" rx="10" fill="#111827" stroke="${c.main}" stroke-width="2"/>`
  body += nest(lookSvg(look, 'working', 6, { accent: '#4A90D9' }), x + 22, y + 14, 156, 120)
  body += `<text x="${x + CW / 2}" y="${y + 160}" fill="#fff" font-size="15" font-weight="700" text-anchor="middle">${esc(item.emoji)} ${esc(item.label)}</text>`
  body += `<text x="${x + CW / 2}" y="${y + 182}" fill="${c.glow}" font-size="12" font-weight="700" text-anchor="middle">${tier.toUpperCase()} · ${item.slot}</text>`
  body += `<text x="${x + CW / 2}" y="${y + 202}" fill="#8b93a7" font-size="10" text-anchor="middle">${esc(item.id)}${item.unlock ? ' · ' + item.unlock : ''}</text>`
})
// Square, because Quick Look thumbnails are square and crop anything else.
const W = Math.max(COLS * CW, rows * CH), H = W
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui,sans-serif"><rect width="${W}" height="${H}" fill="#0B1020"/>${body}</svg>`
const out = join(root, 'previews/packs')
mkdirSync(out, { recursive: true })
const file = join(out, `${theme}.svg`)
writeFileSync(file, svg)
try {
  execFileSync('qlmanage', ['-t', '-s', String(Math.max(W, H)), '-o', out, file], { stdio: 'ignore' })
  renameSync(`${file}.png`, join(out, `${theme}.png`))
  console.log(`wrote ${join(out, theme + '.png')} (${items.length} items)`)
} catch {
  console.log(`wrote ${file} (${items.length} items; no PNG)`)
}
