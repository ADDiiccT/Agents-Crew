// Sci-fi wardrobe: space helmets, suits, jetpacks, ray guns and robot pals.
// Drawn on the shared 26×20 canvas (see canvas.ts for landmarks).

import type { Item } from './canvas'

// Shared colors.
const GLASS = '#A9DCF2'
const GLASS_D = '#6FB8DA'
const WHITE = '#FFFFFF'
const STEEL = '#C8CFD8'
const STEEL_D = '#8A94A3'
const SLATE = '#4A5260'
const SLATE_D = '#333944'
const CYAN = '#5FE3F0'
const CYAN_D = '#2BA8B8'
const CYAN_L = '#D8FDFF'
const GOLD = '#F2C230'
const GOLD_D = '#B8860B'
const GOLD_L = '#FFE98A'

// Background: a quiet starfield, a dim ringed planet and a deck strip.
function starfield(): string[] {
  const rows: string[][] = []
  for (let y = 0; y < 20; y++) rows.push(Array(26).fill(y >= 18 ? (y === 18 ? 'g' : 'G') : 'N'))
  const set = (x: number, y: number, c: string) => {
    const r = rows[y]
    if (r) r[x] = c
  }
  // stars (sparse, low contrast)
  const stars: [number, number, string][] = [
    [9, 1, 's'], [14, 3, 'S'], [19, 1, 's'], [24, 4, 's'], [22, 9, 'S'], [1, 9, 's'],
    [6, 6, 's'], [17, 6, 's'], [3, 14, 's'], [24, 14, 'S'], [12, 0, 's'], [21, 16, 's'],
  ]
  for (const [x, y, c] of stars) set(x, y, c)
  // planet, top-left, with a ring
  const planet = ['..PP..', '.PPPp.', 'rrrrrr', '.Pppp.', '..pp..']
  planet.forEach((line, dy) =>
    [...line].forEach((c, dx) => {
      if (c !== '.') set(1 + dx, 1 + dy, c)
    }),
  )
  // deck light seams
  for (const x of [2, 7, 12, 17, 22]) set(x, 19, 'l')
  return rows.map(r => r.join(''))
}

export const ITEMS: Item[] = [
  // ───── hats ─────
  {
    id: 'scifi-space-helmet',
    slot: 'hat',
    theme: 'scifi',
    label: 'Space helmet',
    emoji: '🫧',
    layers: [
      {
        x: 6,
        row: 5,
        palette: { G: GLASS, g: GLASS_D, w: WHITE },
        lines: [
          '.....GGGG.....',
          '...GG....GG...',
          '..Gw.......G..',
          '.Gw.........G.',
          '.G..........G.',
          '.G..........g.',
          '.g..........g.',
          '.g..........g.',
        ],
      },
    ],
  },
  {
    id: 'scifi-antenna-band',
    slot: 'hat',
    theme: 'scifi',
    label: 'Antenna band',
    emoji: '👽',
    layers: [
      {
        x: 8,
        row: 4,
        palette: { B: '$accentLight', S: STEEL_D, A: '$accent', a: '$accentDark' },
        lines: [
          '.B......B.',
          '.S......S.',
          '..S....S..',
          '..S....S..',
          '..S....S..',
          'aAAAAAAAAa',
        ],
      },
    ],
  },
  {
    id: 'scifi-visor-cap',
    slot: 'hat',
    theme: 'scifi',
    label: 'Cyber cap',
    emoji: '🧢',
    layers: [
      {
        x: 8,
        row: 6,
        palette: { C: SLATE, c: SLATE_D, A: '$accent', V: CYAN, v: CYAN_D },
        lines: ['..CCCCCC', '.CCCCCCCC', 'AAAAAAAAAA', 'cccccccvVVVVV'],
      },
    ],
  },
  {
    id: 'scifi-robot-ears',
    slot: 'hat',
    theme: 'scifi',
    label: 'Robot ears',
    emoji: '🔩',
    layers: [
      {
        x: 6,
        row: 5,
        palette: { R: '#FF5A5A', S: STEEL_D, M: STEEL, m: STEEL_D, P: SLATE, A: '$accent' },
        lines: [
          '.......R......',
          '.......S......',
          '.......S......',
          '......PPP.....',
          '....PPPPPP....',
          'MM..........MM',
          'MA..........AM',
          'mm..........mm',
        ],
      },
    ],
  },
  {
    id: 'scifi-gold-helmet',
    slot: 'hat',
    theme: 'scifi',
    label: 'Golden helmet',
    emoji: '🌟',
    unlock: 'tokens-1m',
    anim: 'twinkle',
    layers: [
      {
        x: 6,
        row: 5,
        palette: { Y: GOLD, y: GOLD_D, w: WHITE, l: GOLD_L, A: '$accentLight' },
        lines: [
          '.....YYYY.....',
          '...YYlwYYYY...',
          '..YlwYYYYYYY..',
          '.yYYYYYYYYYYy.',
          '.y..........y.',
          'Yy..........yY',
          'YA..........AY',
          'yy..........yy',
        ],
      },
      // sparkle
      { x: 17, row: 2, palette: { w: WHITE, l: GOLD_L }, lines: ['.l.', 'lwl', '.l.'] },
    ],
  },

  // ───── outfits ─────
  {
    id: 'scifi-space-suit',
    slot: 'outfit',
    theme: 'scifi',
    label: 'Space suit',
    emoji: '🚀',
    layers: [
      {
        x: 6,
        row: 13,
        palette: { W: '#E8ECF2', w: '#B8C0CC', P: SLATE, L: '$accentLight', A: '$accent', G: '#6CFF8C', B: '#7A828E' },
        lines: [
          'WWWWPPPPPPWWWW',
          'wWWWPLAGAPWWWw',
          '..WWWWWWWWWW..',
          '..AAAAAAAAAA..',
          '..W.W....W.W..',
          '..B.B....B.B..',
        ],
      },
    ],
  },
  {
    id: 'scifi-cyber-armor',
    slot: 'outfit',
    theme: 'scifi',
    label: 'Cyber armor',
    emoji: '🦾',
    layers: [
      {
        x: 6,
        row: 13,
        palette: { M: SLATE, m: SLATE_D, A: '$accent', L: '$accentLight' },
        lines: ['MMMAMMMMMMAMMM', 'mmm.MALLAM.mmm', '...MMMAAMMM...', '..mmmmmmmmmm..', '..M.M....M.M..'],
      },
    ],
  },
  {
    id: 'scifi-lab-coat',
    slot: 'outfit',
    theme: 'scifi',
    label: 'Lab coat',
    emoji: '🥼',
    layers: [
      {
        x: 6,
        row: 13,
        palette: { W: '#F4F6F8', w: '#AEB6C2', A: '$accent', b: '#3B6FB6' },
        lines: ['wWWWWWw.wWWWWw', 'wWWWAWWwWWWWWw', '..WWWWwWWbWW..', '..WWWWwWWWWW..', '.wWWWWwWWWWWw.'],
      },
    ],
  },

  // ───── back ─────
  {
    id: 'scifi-jetpack',
    slot: 'back',
    theme: 'scifi',
    label: 'Jetpack',
    emoji: '🔥',
    anim: 'flicker',
    layers: [
      {
        x: 5,
        row: 9,
        palette: { T: STEEL, t: STEEL_D, A: '$accent', N: SLATE_D, F: '#FF8A3D', Y: '#FFE066', R: '#E0442C' },
        lines: [
          '.tT..........Tt.',
          'TTT..........TTT',
          'TAT..........TAT',
          'TAT..........TAT',
          'TTT..........TTT',
          'ttt..........ttt',
          'ttt..........ttt',
          '.N............N.',
          'FYF..........FYF',
          '.F............F.',
          '.R............R.',
        ],
      },
    ],
  },
  {
    id: 'scifi-sat-dish',
    slot: 'back',
    theme: 'scifi',
    label: 'Satellite pack',
    emoji: '📡',
    layers: [
      {
        x: 1,
        row: 2,
        palette: { L: '$accentLight', D: '#D8DEE6', d: '#9AA3AD', s: '#7A828E', A: '$accent', a: '$accentDark' },
        lines: [
          '...L....',
          'D..s..D.',
          'Dd.s.dD.',
          'DddsddD.',
          '.DdddD..',
          '..DDD...',
          '...s....',
          '....s...',
          '.....s..',
          '......aAAAAAAAAAAa',
          '......aAAAAAAAAAAa',
          '......aaaaaaaaaaaa',
          '......aaaaaaaaaaaa',
        ],
      },
    ],
  },

  // ───── props ─────
  {
    id: 'scifi-ray-gun',
    slot: 'prop',
    theme: 'scifi',
    label: 'Ray gun',
    emoji: '🔫',
    layers: [
      {
        x: 20,
        row: 11,
        palette: { S: STEEL, s: STEEL_D, A: '$accent', L: CYAN, g: SLATE_D },
        lines: ['.SS', 'SASAL', 'gss', 'g'],
      },
    ],
  },
  {
    id: 'scifi-laser-wrench',
    slot: 'prop',
    theme: 'scifi',
    label: 'Laser wrench',
    emoji: '🔧',
    layers: [
      {
        x: 19,
        row: 7,
        palette: { W: STEEL, w: STEEL_D, L: '#FF5A5A', A: '$accent', H: SLATE_D },
        lines: ['W.W', 'WLW', 'wWw', '.W', '.A', '.A', '.H', '.H'],
      },
    ],
  },
  {
    id: 'scifi-holo-tablet',
    slot: 'prop',
    theme: 'scifi',
    label: 'Holo-tablet',
    emoji: '📱',
    anim: 'pulse',
    layers: [
      {
        x: 20,
        row: 7,
        palette: { h: '$accentLight', F: SLATE_D, c: '$accentLight', A: '$accent' },
        lines: ['.hh.', 'h..h', '.hh.', 'FFFF', 'FAcF', 'FcAF', 'FAcF', 'FFFF'],
      },
    ],
  },
  {
    id: 'scifi-energy-cell',
    slot: 'prop',
    theme: 'scifi',
    label: 'Energy cell',
    emoji: '🔋',
    layers: [
      {
        x: 20,
        row: 9,
        palette: { c: STEEL_D, M: STEEL, m: STEEL_D, G: '#6CFF8C', g: '#2FBF55', w: WHITE },
        lines: ['.c.', 'MMM', 'MGw', 'MgM', 'MGM', 'mmm'],
      },
    ],
  },
  {
    id: 'scifi-plasma-sword',
    slot: 'prop',
    theme: 'scifi',
    label: 'Plasma sword',
    emoji: '⚡',
    layers: [
      {
        x: 20,
        row: 4,
        palette: { L: '$accentLight', A: '$accent', K: SLATE_D, H: STEEL, h: STEEL_D },
        lines: ['L', 'LA', 'LA', 'LA', 'LA', 'LA', 'LA', 'LA', 'KK', 'Hh', 'Hh'],
      },
    ],
  },

  // ───── face ─────
  {
    id: 'scifi-visor-band',
    slot: 'face',
    theme: 'scifi',
    label: 'Visor band',
    emoji: '🥽',
    layers: [
      {
        x: 7,
        row: 11,
        palette: { V: CYAN, v: CYAN_D, e: CYAN_L, d: SLATE },
        lines: ['dVVeVVVVeVVd', '.vVe....eVv.'],
      },
    ],
  },
  {
    id: 'scifi-cyber-eyepiece',
    slot: 'face',
    theme: 'scifi',
    label: 'Cyber eyepiece',
    emoji: '🧐',
    layers: [
      {
        x: 14,
        row: 10,
        palette: { M: SLATE, m: SLATE_D, R: '#FF4A4A', A: '$accentLight' },
        lines: ['MMMA', 'MRMmm', 'm.m'],
      },
    ],
  },

  // ───── pets ─────
  {
    id: 'scifi-tiny-robot',
    slot: 'pet',
    theme: 'scifi',
    label: 'Tiny robot',
    emoji: '🤖',
    layers: [
      {
        x: 1,
        row: 11,
        palette: { A: '$accent', s: STEEL_D, M: STEEL, m: STEEL_D, e: CYAN, k: SLATE_D },
        lines: ['..A..', '..s..', 'MMMMM', 'MeMeM', 'mMMMm', '.AAA.', '.mmm.', '.k.k.'],
      },
    ],
  },
  {
    id: 'scifi-drone',
    slot: 'pet',
    theme: 'scifi',
    label: 'Hover drone',
    emoji: '🚁',
    anim: 'float',
    layers: [
      {
        x: 1,
        row: 13,
        palette: { r: '#D8DEE6', s: STEEL_D, M: SLATE, e: '#FF5A5A', A: '$accentLight' },
        lines: ['rr.rr', 's.s.s', 'sMMMs', '.MeM.', '..A..'],
      },
    ],
  },
  {
    id: 'scifi-ufo',
    slot: 'pet',
    theme: 'scifi',
    label: 'Mini UFO',
    emoji: '🛸',
    unlock: 'crew-4',
    anim: 'float',
    layers: [
      {
        x: 0,
        row: 10,
        palette: { g: GLASS, w: WHITE, a: '#7BD66B', S: '#D8DEE6', s: STEEL_D, Y: '#FFE066', A: '$accent', b: '#3E6B57' },
        lines: ['.....w', '..gw..', '.gaag.', 'SSSSSS', 'YSAASY', '.ssss.', '..bb..', '.b..b.'],
      },
    ],
  },

  // ───── background ─────
  {
    id: 'scifi-starfield',
    slot: 'background',
    theme: 'scifi',
    label: 'Starfield',
    emoji: '🌌',
    layers: [
      {
        x: 0,
        row: 0,
        palette: {
          N: '#262B45',
          s: '#5A6088',
          S: '#7E85AE',
          P: '#4A4470',
          p: '#3B365C',
          r: '#5E6690',
          G: '#30354F',
          g: '#3D4363',
          l: '#4E5578',
        },
        lines: starfield(),
      },
    ],
  },

  // ───── effect ─────
  {
    id: 'scifi-orbit-sparks',
    slot: 'effect',
    theme: 'scifi',
    label: 'Orbit sparks',
    emoji: '💫',
    anim: 'twinkle',
    layers: [
      {
        x: 0,
        row: 0,
        palette: { L: '$accentLight', w: WHITE, c: CYAN },
        lines: [
          '...................c',
          '..................cLc',
          '....w..............c',
          '',
          '',
          '',
          '..L',
          '',
          '',
          '.......................w',
          '',
          '',
          '',
          '',
          '',
          '',
          '......................L',
        ],
      },
    ],
  },
]
