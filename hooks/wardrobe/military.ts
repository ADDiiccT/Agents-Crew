// Military theme: helmets, uniforms, ranks and field kit. Friendly in tone:
// gear, insignia and ceremony rather than weapons.
// Drawn on the shared 26×20 canvas (see canvas.ts for the landmarks).
import type { Item, Px, Tier } from './canvas'

const OLIVE = '#66733F'
const OLIVE_DARK = '#4B5530'
const OLIVE_DEEP = '#363E22'
const TAN = '#9C8A5C'
const TAN_DARK = '#76683F'
const NAVY = '#2C3A5E'
const NAVY_DARK = '#1E2843'
const GOLD = '#E5B83A'
const GOLD_DARK = '#B8862A'
const GOLD_LIGHT = '#FFE58A'
const STEEL = '#C3C9CF'
const STEEL_DARK = '#868E96'
const INK = '#26282A'

/** `n` full-width rows of one palette character. */
const band = (ch: string, n: number): string[] => Array(n).fill(ch.repeat(26))

/** A small sprite at (x, row). */
const at = (x: number, row: number, palette: Px['palette'], lines: string[]): Px => ({ x, row, palette, lines })

// ── Effect sprites ───────────────────────────────────────────────────────
const SHINE = { W: '#FFF6CC', G: GOLD, g: GOLD_DARK, d: '#F5CF5A', A: '$accent', a: '$accentDark' }
const star = (x: number, y: number): Px => at(x - 1, y - 1, SHINE, ['.G.', 'GWG', '.G.'])
const bigStar = (x: number, y: number): Px => at(x - 2, y - 2, SHINE, ['..g..', '..G..', 'gGWGg', '..G..', '..g..'])
const mote = (x: number, y: number): Px => at(x, y, SHINE, ['d'])
const medal = (x: number, y: number): Px => at(x, y, SHINE, ['AaA', '.A.', 'GWG', 'gGg'])

export const ITEMS: Item[] = [
  // ── Hats ──────────────────────────────────────────────────────────────
  {
    id: 'military-combat-helmet',
    slot: 'hat',
    theme: 'military',
    label: 'Combat helmet',
    emoji: '🪖',
    layers: [
      {
        x: 7,
        row: 3,
        palette: { O: OLIVE, o: OLIVE_DEEP, n: OLIVE_DARK, h: '#7E8C52' },
        // a dome with a netting cover, and a rolled rim
        lines: [
          '....OOOO....',
          '..OhOnOOnO..',
          '.OhOnOOnOOO.',
          '.OOnOOnOOnO.',
          'OnOOnOOnOOnO',
          'oooooooooooo',
        ],
      },
    ],
  },
  {
    id: 'military-beret',
    slot: 'hat',
    theme: 'military',
    label: 'Beret',
    emoji: '🫡',
    layers: [
      {
        x: 7,
        row: 5,
        palette: { B: '#3E4A30', b: '#2C3522', h: '#55633F', k: '#1E2218', A: '$accent', Y: '$accentLight' },
        // slouched to the right, with a badge over the left eye
        lines: [
          '..hhBBBBB....',
          '.BhBBBBBBBBB.',
          'BBYABBBBBBBBb',
          'kkAAkkkkkkkb.',
        ],
      },
    ],
  },
  {
    id: 'military-pilot-helmet',
    slot: 'hat',
    theme: 'military',
    label: 'Pilot helmet',
    emoji: '✈️',
    layers: [
      {
        x: 7,
        row: 3,
        palette: { H: '#D8DCE0', h: '#A8AEB6', A: '$accent', v: '#3A4A5A', l: '#8EA4B8' },
        // a white flight helmet, role stripe, visor pushed up, ear cups
        lines: [
          '....HAAH....',
          '..HHHAAHHH..',
          '.HHHHAAHHHH.',
          '.HlvvvvvvvH.',
          'HHvvvvvvvvHH',
          'hhhhhhhhhhhh',
          'Hh........hH',
          'Hh........hH',
          '.h........h.',
        ],
      },
    ],
  },
  {
    id: 'military-marshal-cap',
    slot: 'hat',
    theme: 'military',
    label: "Marshal's cap",
    emoji: '⭐',
    unlock: 'flawless-20',
    layers: [
      {
        x: 6,
        row: 2,
        palette: { C: NAVY, c: NAVY_DARK, h: '#3E4E78', G: GOLD, g: GOLD_DARK, Y: GOLD_LIGHT, A: '$accent', k: INK },
        // peaked cap: role-colored crest in a gold wreath, braided band,
        // and gold oak leaves along the visor
        lines: [
          '.CCChCCCCCCCC.',
          'CCChCCCCCCCCCC',
          'cCCCCYAAYCCCCc',
          'cCCCCgAAgCCCCc',
          '.ccccchhccccc.',
          '.YGgGgGgGgGgG.',
          '..kYYkYYkYYk..',
          '...kkkkkkkk...',
        ],
      },
    ],
  },

  // ── Face ──────────────────────────────────────────────────────────────
  {
    id: 'military-aviators',
    slot: 'face',
    theme: 'military',
    label: 'Aviators',
    emoji: '🕶️',
    layers: [
      {
        x: 8,
        row: 10,
        palette: { Y: GOLD, L: '#2E3946', l: '#7C90A6' },
        lines: ['.YYY..YYY.', 'YlLLYYlLLY', '.LL....LL.'],
      },
    ],
  },
  {
    id: 'military-camo-paint',
    slot: 'face',
    theme: 'military',
    label: 'Camo paint',
    emoji: '🌿',
    layers: [
      {
        x: 8,
        row: 10,
        palette: { G: '#4E5A30', g: '#2F3820' },
        // stripes on the brow line and both cheeks, clear of the mouth
        lines: ['GgG.gG.GgG', 'g........g', 'Gg......gG'],
      },
    ],
  },

  // ── Outfits ───────────────────────────────────────────────────────────
  {
    id: 'military-fatigues',
    slot: 'outfit',
    theme: 'military',
    label: 'Camo fatigues',
    emoji: '🥾',
    layers: [
      {
        x: 6,
        row: 13,
        palette: { O: OLIVE, o: OLIVE_DARK, c: OLIVE_DEEP, k: '#8E8A5C', B: '#3A3A2E', Y: GOLD },
        lines: [
          'kOOcOOOOkOOcOO',
          'ooOkOOcOOOkOoo',
          '..OcOOOkOOcO..',
          '..BBBBYYBBBB..',
        ],
      },
    ],
  },
  {
    id: 'military-flak-vest',
    slot: 'outfit',
    theme: 'military',
    label: 'Flak vest',
    emoji: '🦺',
    layers: [
      {
        x: 8,
        row: 13,
        palette: { V: TAN, v: TAN_DARK, f: '#665A36', p: '#887850', A: '$accent' },
        // a name tape in the role's color, and a row of pouches
        lines: ['VAAAVVVVVV', 'VVVVVVVVVV', 'VffVffVffV', 'vppvppvppv'],
      },
    ],
  },
  {
    id: 'military-dog-tags',
    slot: 'outfit',
    theme: 'military',
    label: 'Dog tags',
    emoji: '🏷️',
    layers: [
      {
        x: 10,
        row: 13,
        palette: { c: STEEL_DARK, T: STEEL, t: STEEL_DARK, w: '#F2F4F6' },
        lines: ['c....c', '.c..c.', '..wTt.', '..TTt.'],
      },
    ],
  },
  {
    id: 'military-dress-uniform',
    slot: 'outfit',
    theme: 'military',
    label: 'Dress uniform',
    emoji: '🎖️',
    layers: [
      {
        x: 6,
        row: 13,
        palette: {
          N: NAVY,
          n: NAVY_DARK,
          Y: GOLD,
          y: GOLD_DARK,
          A: '$accent',
          r: '#C0392B',
          w: '#F0F0F0',
          b: '#3B6FB6',
          W: '#E8E8E0',
        },
        // gold epaulettes, role-colored rank stripes on the cuffs, a braided
        // aiguillette, a ribbon bar with two medals, white belt
        lines: [
          'YYNNNNnnNNNNYY',
          'AANNNNYNNrwbAA',
          '..NNNNYNNYNY..',
          '..WWWWYYWWWW..',
        ],
      },
    ],
  },

  // ── Back ──────────────────────────────────────────────────────────────
  {
    id: 'military-radio-pack',
    slot: 'back',
    theme: 'military',
    label: 'Radio pack',
    emoji: '📻',
    layers: [
      {
        x: 3,
        row: 0,
        palette: { A: '$accent', a: INK, R: OLIVE, r: OLIVE_DARK, k: INK, g: '#8FD16A', h: '#7E8C52' },
        // a whip antenna over the left shoulder, dials and a status light
        lines: [
          '..A...',
          '..a...',
          '..a...',
          '..a...',
          '..a...',
          '..a...',
          '..a...',
          '.Rak..',
          'hRRRRR',
          'hkRgRR',
          'RRRRRR',
          'RkkkRR',
          'RRRRRR',
          'rRRRRR',
          'rRR...',
          'rrrrrr',
          'rrrrrr',
        ],
      },
    ],
  },
  {
    id: 'military-parachute',
    slot: 'back',
    theme: 'military',
    label: 'Parachute',
    emoji: '🪂',
    anim: 'float',
    layers: [
      {
        x: 6,
        row: 0,
        palette: { A: '$accent', a: '$accentDark', W: '#F2F2EE', w: '#C8CCD0' },
        lines: [
          '....AAWWAA....',
          '..WWAAWWAAWW..',
          '.AWWAAWWAAWWA.',
          'AAWWAAWWAAWWAA',
          'aawwaawwaawwaa',
        ],
      },
      {
        x: 6,
        row: 5,
        palette: { l: '#8A8A80' },
        // shroud lines down to the shoulders
        lines: [
          'l..l......l..l',
          'l..l......l..l',
          'l.l........l.l',
          'l.l........l.l',
          'll..........ll',
          '.l..........l.',
          '.l..........l.',
          '.l..........l.',
        ],
      },
    ],
  },

  // ── Props ─────────────────────────────────────────────────────────────
  {
    id: 'military-walkie-talkie',
    slot: 'prop',
    theme: 'military',
    label: 'Walkie-talkie',
    emoji: '📟',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { a: INK, K: '#4A5038', h: '#646C4C', k: '#30341F', g: '#22261A', A: '$accent' },
        lines: ['.a.', '.a.', 'hKK', 'hAK', 'hgK', 'KKK', 'hgK', 'kkk'],
      },
    ],
  },
  {
    id: 'military-field-glasses',
    slot: 'prop',
    theme: 'military',
    label: 'Field glasses',
    emoji: '🔭',
    layers: [
      {
        x: 20,
        row: 10,
        palette: { O: OLIVE, o: OLIVE_DARK, k: INK, L: '#7FB3D5', l: '#CDE6F5' },
        // two olive barrels on a hinge, lenses facing out
        lines: ['OO.OO', 'OOkOO', 'ooOoo', 'oo.oo', 'lL.lL'],
      },
    ],
  },
  {
    id: 'military-bugle',
    slot: 'prop',
    theme: 'military',
    label: 'Bugle',
    emoji: '🎺',
    layers: [
      {
        x: 20,
        row: 9,
        palette: { B: '#E0B040', b: '#A87A20', w: GOLD_LIGHT, Y: '#F2CC5A', A: '$accent', a: '$accentDark' },
        // a brass bugle, bell up, with a role-colored tassel
        lines: ['.....w', '.BBBBY', 'B...bY', '.BBBB.', 'bAa...', '.A....'],
      },
    ],
  },
  {
    id: 'military-squad-standard',
    slot: 'prop',
    theme: 'military',
    label: 'Squad standard',
    emoji: '🚩',
    unlock: 'squad-6',
    anim: 'sway',
    layers: [
      {
        x: 20,
        row: 7,
        palette: { Y: GOLD_LIGHT, G: GOLD, g: GOLD_DARK, P: '#6A4A2A', A: '$accent', a: '$accentDark', W: '#FFF6CC' },
        // the squad's banner in the role's color, a gold star, gold fringe
        // and finial (kept below the badge corner)
        lines: [
          'Y.....',
          'PAAAAAg',
          'PAAGAaG',
          'PAGWGaG',
          'PAAGAag',
          'PaaaaaG',
          'PGgGgG.',
          'P',
          'P',
          'P',
          'P',
        ],
      },
    ],
  },

  // ── Pets ──────────────────────────────────────────────────────────────
  {
    id: 'military-carrier-pigeon',
    slot: 'pet',
    theme: 'military',
    label: 'Carrier pigeon',
    emoji: '🕊️',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 13,
        palette: { G: '#9AA2AC', g: '#6E7680', w: '#C4CAD2', k: INK, b: '#3A3A3A', p: '#6E9E8A', r: '#D07070', A: '$accent' },
        lines: ['...GG.', '...Gkb', '..ppG.', 'gGGGG.', 'gwwwG.', '..rA..'],
      },
    ],
  },
  {
    id: 'military-guard-dog',
    slot: 'pet',
    theme: 'military',
    label: 'Guard dog',
    emoji: '🐕‍🦺',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 12,
        palette: { T: '#C08A4A', t: '#966A36', K: '#2E2A26', k: INK, A: '$accent' },
        // a shepherd with a dark saddle, ears up, role-colored collar
        lines: ['...K.K', '...TkT', 'K..TTk', '.KKKAT', '.TKKAt', '.T.T..', '.t.t..'],
      },
    ],
  },

  // ── Backgrounds ───────────────────────────────────────────────────────
  {
    id: 'military-base-camp',
    slot: 'background',
    theme: 'military',
    label: 'Base camp',
    emoji: '⛺',
    layers: [
      { row: 0, palette: { a: '#56606A', b: '#5E6872', c: '#667078' }, lines: [...band('a', 4), ...band('b', 3), ...band('c', 4)] },
      // far ridge
      {
        row: 8,
        palette: { m: '#525C4C', n: '#4C5546' },
        lines: ['.....mmm..........mm......', '..mmmmmmmmm.....mmmmmmm...', 'mmmmmmmmmmmmmmmmmmmmmmmmmm', 'nnnnnnnnnnnnnnnnnnnnnnnnnn'],
      },
      // a flag over the camp
      { x: 3, row: 2, palette: { p: '#4A4A44', f: '$accentDark' }, lines: ['pff', 'pff', 'p', 'p', 'p', 'p', 'p', 'p', 'p'] },
      // tents at both sides
      { x: 0, row: 10, palette: { T: '#5E6444', t: '#4E5438', d: '#3A3E2C' }, lines: ['...T...', '..TTt..', '.TTdTt.', 'TTddTTt', 'TTddTTt'] },
      { x: 19, row: 9, palette: { T: '#5E6444', t: '#4E5438', d: '#3A3E2C' }, lines: ['....T...', '...TTt..', '..TTdTt.', '.TTddTTt', 'TTTddTTt', 'TTTddTTt'] },
      // ground with a sandbag wall
      { row: 15, palette: { g: '#625C46', S: '#7A7058', s: '#6A6250' }, lines: ['SsSsSs..............SsSsSs', 'gggggggggggggggggggggggggg'] },
      { row: 17, palette: { g: '#5C5640', h: '#544E3A' }, lines: ['gggggggggggggggggggggggggg', 'hhhhhhhhhhhhhhhhhhhhhhhhhh', 'hhhhhhhhhhhhhhhhhhhhhhhhhh'] },
    ],
  },
  {
    id: 'military-hangar',
    slot: 'background',
    theme: 'military',
    label: 'Hangar',
    emoji: '🛩️',
    layers: [
      // corrugated wall with ribs
      { row: 0, palette: { w: '#4A525A', r: '#424950' }, lines: band('w', 16).map(l => l.split('').map((c, i) => (i % 4 === 0 ? 'r' : c)).join('')) },
      // the arched roof line
      { row: 0, palette: { R: '#3A4048' }, lines: ['R'.repeat(26), 'RRRR..................RRRR', 'RR......................RR'] },
      // the open door: evening sky and a far runway
      {
        x: 5,
        row: 3,
        palette: { s: '#6A7888', t: '#72808E', u: '#7A8794', h: '#5A6456', D: '#363C44' },
        lines: [
          'DDDDDDDDDDDDDDDD',
          'DssssssssssssssD',
          'DssssssssssssssD',
          'DttttttttttttttD',
          'DttttttttttttttD',
          'DuuuuuuuuuuuuuuD',
          'DuuuuuuuuuuuuuuD',
          'DhhhhhhhhhhhhhhD',
          'DhhhhhhhhhhhhhhD',
        ],
      },
      // hanging lamps
      { x: 2, row: 3, palette: { k: '#2E3238', y: '#B8A870' }, lines: ['k', 'k', 'k', 'y'] },
      { x: 23, row: 3, palette: { k: '#2E3238', y: '#B8A870' }, lines: ['k', 'k', 'k', 'y'] },
      // the hangar floor with a taxi line
      { row: 12, palette: { f: '#555C62', F: '#4E545A' }, lines: [...band('f', 4), ...band('F', 4)] },
      { row: 17, palette: { y: '#7E7650' }, lines: ['yyyy..yyyy..yyyy..yyyy..yy'] },
    ],
  },

  // ── Effect ────────────────────────────────────────────────────────────
  {
    id: 'military-medal-shine',
    slot: 'effect',
    theme: 'military',
    label: 'Medal shine',
    emoji: '🏅',
    anim: 'twinkle',
    layers: [
      medal(1, 1),
      medal(21, 15),
      bigStar(4, 7),
      star(17, 2),
      star(2, 13),
      mote(9, 1),
      mote(13, 0),
      mote(6, 3),
      mote(19, 7),
      mote(0, 9),
      mote(25, 15),
      mote(5, 17),
      mote(18, 19),
    ],
  },

  // ── Body color ────────────────────────────────────────────────────────
  {
    id: 'military-olive-drab',
    slot: 'body',
    theme: 'military',
    label: 'Olive drab',
    emoji: '🫒',
    layers: [],
    tint: { body: '#7D8C50', shade: '#5E6B3A' },
  },
]

/** This pack's rare and epic items (unlisted = common; items with `unlock` are legendary). */
export const TIERS: Readonly<Record<string, Tier>> = {
  'military-dress-uniform': 'epic',
  'military-parachute': 'epic',
  'military-medal-shine': 'epic',
  'military-pilot-helmet': 'rare',
  'military-radio-pack': 'rare',
  'military-field-glasses': 'rare',
  'military-bugle': 'rare',
  'military-guard-dog': 'rare',
  'military-hangar': 'rare',
}
