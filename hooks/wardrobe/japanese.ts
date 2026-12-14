// Japanese wardrobe: samurai, ninja and traditional clothing. Canvas 26×20,
// see canvas.ts. Backgrounds are muted and low contrast so the critter stays
// the focus; the petal effect keeps clear of the face (x 8-17, y 9-12), the
// status badge (x 20-24, y 1-6) and the held prop (x 20-24, y 8-14).
import type { Item, Px, Tier } from './canvas'

/** A small sprite at (x, row). */
const at = (x: number, row: number, palette: Px['palette'], lines: string[]): Px => ({ x, row, palette, lines })

/** A full-canvas layer, one palette character per cell from `f`. */
const paint = (f: (x: number, y: number) => string): string[] =>
  Array.from({ length: 20 }, (_, y) => Array.from({ length: 26 }, (_, x) => f(x, y)).join(''))

// Shared colors
const LACQUER = { K: '#2A2530', k: '#1A161E', L: '#4A4456' }
const GOLD = { G: '#F2C14E', g: '#B8862A' }
const PAPER = { P: '#F4ECD8', p: '#D8CCB0' }

// ── Effect sprites ───────────────────────────────────────────────────────
const PETAL = { P: '#F4B6C8', p: '#E58AA6', w: '#FFF0F4', y: '#F2C14E' }
const petal = (x: number, y: number): Px => at(x, y, PETAL, ['Pp'])
const petalTilt = (x: number, y: number): Px => at(x, y, PETAL, ['.P', 'p.'])
const speck = (x: number, y: number): Px => at(x, y, PETAL, ['w'])
const blossom = (x: number, y: number): Px => at(x - 1, y - 1, PETAL, ['.P.', 'PyP', '.p.'])

export const ITEMS: Item[] = [
  // ── Hats ────────────────────────────────────────────────────────────────
  {
    id: 'japanese-hachimaki',
    slot: 'hat',
    theme: 'japanese',
    label: 'Hachimaki',
    emoji: '🎌',
    layers: [
      {
        x: 4,
        row: 10,
        palette: { W: '#F2EEE6', w: '#C9C2B4', A: '$accent' },
        lines: [
          '.wwWWWWWAAWWWWw',
          'wW.',
        ],
      },
    ],
  },
  {
    id: 'japanese-straw-kasa',
    slot: 'hat',
    theme: 'japanese',
    label: 'Straw kasa',
    emoji: '👒',
    layers: [
      {
        x: 4,
        row: 5,
        palette: { S: '#D9B56A', s: '#A88444', L: '#EBD08E', l: '#BF9A52', c: '#6B4E2A' },
        lines: [
          '........LS........',
          '......LSSSSs......',
          '....LSSlSSlSSs....',
          '..LSSSlSSSSlSSss..',
          'ssssssssssssssssss',
        ],
      },
    ],
  },
  {
    id: 'japanese-topknot',
    slot: 'hat',
    theme: 'japanese',
    label: 'Topknot',
    emoji: '💈',
    layers: [
      {
        // A chonmage: hair along the sides of the head, a white-tied knot on top
        // and its queue folded forward.
        x: 8,
        row: 6,
        palette: { K: '#463A44', k: '#2A2228', w: '#F2EEE6' },
        lines: [
          '.....KKk..',
          '....wKk...',
          '...kKKk...',
          'KKk....kKK',
          'K........K',
        ],
      },
    ],
  },
  {
    id: 'japanese-ninja-hood',
    slot: 'hat',
    theme: 'japanese',
    label: 'Ninja hood',
    emoji: '🥷',
    layers: [
      {
        x: 6,
        row: 7,
        palette: { H: '#2E3344', h: '#1D2030', L: '#444B62' },
        lines: [
          '...hHHHHHHh...',
          '..HLHHHHHHHh..',
          '.HLHHHHHHHHHh.',
          'hHHHHHHHHHHHh.',
          'hHh........hh.',
          '.HH..HHHH..Hh.',
          '..hhhhhhhhhh..',
        ],
      },
      at(4, 10, { h: '#1D2030', H: '#2E3344' }, ['hH', 'h.']),
    ],
  },
  {
    id: 'japanese-dawn-kabuto',
    slot: 'hat',
    theme: 'japanese',
    label: 'Dawn kabuto',
    emoji: '🌅',
    unlock: 'early-bird',
    anim: 'pulse',
    layers: [
      {
        x: 5,
        row: 1,
        palette: { ...LACQUER, ...GOLD, R: '#D23A2E', r: '#9E2620', A: '$accent', a: '$accentDark', w: '#8A8296' },
        lines: [
          '..G..........G..',
          '..Gg...RR...gG..',
          '...Gg.RRRr.gG...',
          '....GgRRrrgG....',
          '.....gGGGGg.....',
          '....KLKKKKKk....',
          '...KLKKKKKKKk...',
          '..KLKKKKKKKKKk..',
          '.GGGGGGGGGGGGGg.',
          'KKAa........aAKK',
          'kAa..........aAk',
          'Aa............aA',
        ],
      },
    ],
  },

  // ── Face ────────────────────────────────────────────────────────────────
  {
    id: 'japanese-kitsune-mask',
    slot: 'face',
    theme: 'japanese',
    label: 'Kitsune mask',
    emoji: '🦊',
    layers: [
      {
        x: 8,
        row: 7,
        palette: { W: '#F4F1EA', w: '#CFC8BA', R: '#C8323C', r: '#8E2028', G: '#F2C14E' },
        lines: [
          '.W......W.',
          'WRW....WRw',
          'WWWWGGWWWw',
          'WRRWWWWRRw',
          'WW.WWWW.Ww',
          'wW.WrrW.ww',
        ],
      },
    ],
  },
  {
    id: 'japanese-oni-mask',
    slot: 'face',
    theme: 'japanese',
    label: 'Oni mask',
    emoji: '👹',
    layers: [
      {
        x: 7,
        row: 7,
        palette: { R: '#B8342C', r: '#7E2018', H: '#E8DFC8', h: '#B8AC90', k: '#2A1A1A', w: '#F6F2EA' },
        lines: [
          '.H........H.',
          '.Hh......hH.',
          '.RRRRRRRRRR.',
          'rkkRRRRRRkkr',
          'rRR.RRRR.RRr',
          'rRR.wkkw.RRr',
          '.rrrwrrwrrr.',
        ],
      },
    ],
  },
  {
    id: 'japanese-menpo',
    slot: 'face',
    theme: 'japanese',
    label: 'Menpo',
    emoji: '🎭',
    layers: [
      {
        x: 8,
        row: 12,
        palette: { ...LACQUER, w: '#E8E4DC', A: '$accent', a: '$accentDark' },
        lines: [
          'KK.KwwK.Kk',
          '.KLKKKKKk.',
          '..AAAAAA..',
          '..aaaaaa..',
        ],
      },
    ],
  },

  // ── Outfits ─────────────────────────────────────────────────────────────
  {
    id: 'japanese-samurai-armor',
    slot: 'outfit',
    theme: 'japanese',
    label: 'Samurai armor',
    emoji: '⚔️',
    layers: [
      {
        x: 5,
        row: 13,
        palette: { ...LACQUER, ...GOLD, A: '$accent', a: '$accentDark' },
        lines: [
          'KLKgGGGGGGGGgKLK',
          'AAAKLKKKKKKKkAAA',
          'KLkAAAAAAAAAAKLk',
          'aAaKLKGKKGKKkaAa',
          '...kAk.kk.kAk...',
        ],
      },
    ],
  },
  {
    id: 'japanese-kimono',
    slot: 'outfit',
    theme: 'japanese',
    label: 'Kimono',
    emoji: '👘',
    layers: [
      {
        x: 6,
        row: 13,
        palette: { N: '#3A4A7A', n: '#2A365C', p: '#6B7CB0', W: '#F2EEE6', w: '#C9C2B4', A: '$accent', a: '$accentDark', G: '#F2C14E' },
        lines: [
          'NpNNNw..WwNNNN',
          'nNNNNNWwNNpNNn',
          'NnAAAaGGaAAAnN',
          'nnNNNnNNpNNNnn',
          '..nnnnnnnnnn..',
        ],
      },
    ],
  },
  {
    id: 'japanese-haori',
    slot: 'outfit',
    theme: 'japanese',
    label: 'Haori jacket',
    emoji: '🧥',
    layers: [
      {
        x: 6,
        row: 13,
        palette: { H: '#5A6150', h: '#454B3E', k: '#2E3229', m: '#E8E4DC', A: '$accent' },
        lines: [
          'HHHHHk..kHHHHH',
          'hHHmHkAAkHmHHh',
          '..HHHk..kHHH..',
          '..hhhk..khhh..',
        ],
      },
    ],
  },

  // ── Back ────────────────────────────────────────────────────────────────
  {
    id: 'japanese-ninja-scroll',
    slot: 'back',
    theme: 'japanese',
    label: 'Ninja scroll',
    emoji: '📜',
    layers: [
      at(3, 4, { ...PAPER, r: '#9E2620', G: '#F2C14E', A: '$accent' }, ['rr....', 'rGP...', '.PAp..', '..PPp.', '...PPp']),
      at(16, 13, { ...PAPER, r: '#9E2620', G: '#F2C14E' }, ['Pp...', '.PPp.', '..PPp', '...PGr', '....rr']),
    ],
  },

  // ── Props ───────────────────────────────────────────────────────────────
  {
    id: 'japanese-golden-katana',
    slot: 'prop',
    theme: 'japanese',
    label: 'Golden katana',
    emoji: '🗡️',
    unlock: 'speedrun',
    anim: 'flicker',
    layers: [
      {
        x: 18,
        row: 3,
        palette: { ...GOLD, W: '#FFFFFF', L: '#E8EEF2', R: '#C8323C', k: '#1A161E', A: '$accent', a: '$accentDark' },
        lines: [
          '...G..',
          '..WG..',
          '..LG..',
          '..LG..',
          '..LG..',
          '..WG..',
          '..LG..',
          '..LG..',
          '..GG..',
          'gGGGGg',
          '..Rk..',
          '..kRA.',
          '..RkA.',
          '..Gga.',
        ],
      },
    ],
  },
  {
    id: 'japanese-bokken',
    slot: 'prop',
    theme: 'japanese',
    label: 'Bokken',
    emoji: '🪵',
    layers: [
      {
        x: 19,
        row: 6,
        palette: { W: '#D8B47A', b: '#A9804C', k: '#6B4A2C' },
        lines: [
          '......W',
          '.....Wb',
          '....Wb.',
          '...Wb..',
          '..Wb...',
          '.Wb....',
          '.kk....',
          'kk.....',
          'k......',
        ],
      },
    ],
  },
  {
    id: 'japanese-sensu-fan',
    slot: 'prop',
    theme: 'japanese',
    label: 'Sensu fan',
    emoji: '🪭',
    layers: [
      {
        x: 18,
        row: 9,
        palette: { ...PAPER, A: '$accent', R: '#C8323C', k: '#3A2A22' },
        lines: [
          '..AAAAA',
          '.APPRPPA',
          '.APpRpPA',
          '..PpPpP.',
          '...PpP..',
          '.kkkk...',
        ],
      },
    ],
  },
  {
    id: 'japanese-paper-lantern',
    slot: 'prop',
    theme: 'japanese',
    label: 'Paper lantern',
    emoji: '🏮',
    anim: 'sway',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { b: '#8A6A44', k: '#2A2228', R: '#D4483A', r: '#9E2E24', W: '#F6C77A', y: '#F2C14E' },
        lines: [
          'bbbb..',
          'b..k..',
          'b.kkk.',
          'bRWWRr',
          'brrrrr',
          'bRWRRr',
          'brrrrr',
          '..kkk.',
          '...y..',
        ],
      },
    ],
  },
  {
    id: 'japanese-wagasa',
    slot: 'prop',
    theme: 'japanese',
    label: 'Wagasa umbrella',
    emoji: '⛱️',
    layers: [
      {
        x: 13,
        row: 4,
        palette: { R: '#C8463A', r: '#8E2E26', W: '#F2EEE6', b: '#C9A06A', k: '#3A2A22' },
        lines: [
          '......k......',
          '....RRRRR....',
          '..RRWWWWWRR..',
          '.RRRRRRRRRRR.',
          'rrrrrrrrrrrrr',
          '...bbbkbbb...',
          '......k......',
          '......k......',
          '......k......',
          '......k......',
          '......k......',
        ],
      },
    ],
  },

  // ── Pets ────────────────────────────────────────────────────────────────
  {
    id: 'japanese-maneki-neko',
    slot: 'pet',
    theme: 'japanese',
    label: 'Maneki-neko',
    emoji: '🐱',
    layers: [
      {
        x: 0,
        row: 11,
        palette: { W: '#F6F2EA', w: '#CFC8BA', k: '#2A2228', o: '#E89A3C', p: '#E88A9A', R: '#C8323C', G: '#F2C14E' },
        lines: [
          '.W...o',
          'WWWWoo',
          'WWkWkW',
          'wWWpWw',
          '.RRGRR',
          '.WGGWw',
          '.WWWWw',
          '.wW.Ww',
        ],
      },
    ],
  },
  {
    id: 'japanese-shiba',
    slot: 'pet',
    theme: 'japanese',
    label: 'Shiba inu',
    emoji: '🐕',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 12,
        palette: { T: '#D9893E', t: '#A8632A', W: '#F6EEDF', k: '#2A2228' },
        lines: [
          '.T...T',
          '.TTTTT',
          '.TkTkT',
          'TWWkWW',
          'WtTWTt',
          '.tTWTt',
          '..W.W.',
        ],
      },
    ],
  },

  // ── Backgrounds ─────────────────────────────────────────────────────────
  {
    id: 'japanese-bamboo-grove',
    slot: 'background',
    theme: 'japanese',
    label: 'Bamboo grove',
    emoji: '🎋',
    layers: [
      {
        row: 0,
        palette: {
          a: '#4C5C50', b: '#516254', c: '#566858',
          f: '#5E7160', F: '#536656',
          n: '#6A8064', N: '#5C7058', k: '#4A5E46',
          g: '#45513F', G: '#3B4536',
        },
        lines: paint((x, y) => {
          if (y === 18) return 'g'
          if (y === 19) return 'G'
          if (x === 1 || x === 22) return y % 6 === (x === 1 ? 2 : 4) ? 'k' : 'n'
          if (x === 2 || x === 23) return y % 6 === (x === 2 ? 2 : 4) ? 'k' : 'N'
          if ([5, 10, 15, 19, 25].includes(x)) return (x + y) % 5 === 0 ? 'F' : 'f'
          return y < 6 ? 'a' : y < 12 ? 'b' : 'c'
        }),
      },
      // leaves off the stalks
      at(0, 1, { l: '#627A5A' }, ['l...ll', '.l...l', '...l..']),
      at(19, 0, { l: '#627A5A' }, ['.l..l.l', 'l...l..', '.....l.', '..l....']),
      at(3, 9, { l: '#627A5A' }, ['l', '.l']),
      at(24, 11, { l: '#627A5A' }, ['l.', '.l']),
    ],
  },
  {
    id: 'japanese-torii-shrine',
    slot: 'background',
    theme: 'japanese',
    label: 'Torii gate',
    emoji: '⛩️',
    layers: [
      {
        row: 0,
        palette: { a: '#584A5A', b: '#625060', c: '#6C5664', d: '#745C66', s: '#4E4448', S: '#5A5052', T: '#443C40' },
        lines: paint((x, y) => {
          if (y === 19) return 'T'
          if (y >= 17) return x >= 7 && x <= 18 ? 'S' : 's'
          return y < 4 ? 'a' : y < 8 ? 'b' : y < 12 ? 'c' : 'd'
        }),
      },
      // a hazy mountain between the pillars
      at(6, 10, { m: '#7C6470', w: '#8E7680' }, ['......ww......', '.....wmmm.....', '...mmmmmmmmm..', '.mmmmmmmmmmmmm']),
      {
        row: 1,
        palette: { K: '#3A3036', R: '#8C4A42', r: '#6E3A34', G: '#9E8650' },
        lines: [
          'K........................K',
          'KKKKKKKKKKKKKKKKKKKKKKKKKK',
          '.RRRRRRRRRRRRRRRRRRRRRRRR.',
          '...Rr.......KK.......Rr...',
          '...Rr.......GG.......Rr...',
          '.RRRRRRRRRRRRRRRRRRRRRRRR.',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '...Rr................Rr...',
          '..KKKK..............KKKK..',
        ],
      },
    ],
  },

  // ── Effect ──────────────────────────────────────────────────────────────
  {
    id: 'japanese-sakura-petals',
    slot: 'effect',
    theme: 'japanese',
    label: 'Sakura petals',
    emoji: '🌸',
    anim: 'float',
    layers: [
      blossom(3, 2),
      blossom(16, 4),
      blossom(2, 16),
      petal(8, 1),
      petalTilt(12, 0),
      petal(1, 7),
      petalTilt(6, 6),
      petal(18, 1),
      petalTilt(4, 11),
      petal(24, 16),
      petalTilt(21, 17),
      petal(6, 18),
      petalTilt(25, 7),
      speck(11, 3),
      speck(19, 7),
      speck(0, 13),
      speck(13, 19),
      speck(25, 12),
    ],
  },
]

/** This pack's rare and epic items (unlisted = common; items with `unlock` are legendary). */
export const TIERS: Readonly<Record<string, Tier>> = {
  'japanese-samurai-armor': 'epic',
  'japanese-kitsune-mask': 'epic',
  'japanese-sakura-petals': 'epic',
  'japanese-ninja-hood': 'rare',
  'japanese-oni-mask': 'rare',
  'japanese-kimono': 'rare',
  'japanese-wagasa': 'rare',
  'japanese-torii-shrine': 'rare',
  'japanese-shiba': 'rare',
}
