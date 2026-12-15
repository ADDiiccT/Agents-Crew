// Space agency wardrobe: a grounded, generic space-program look. Flight crew
// caps, launch and EVA suits, life-support packs, checklists, rovers and a
// launch pad, no sci-fi gadgets (those live in scifi.ts).
// Drawn on the shared 26×20 canvas (see canvas.ts for landmarks).
import type { Item, Px, Tier } from './canvas'

/** `n` full-width rows of one palette character. */
const band = (ch: string, n: number): string[] => Array(n).fill(ch.repeat(26))

/** A small sprite at (x, row). */
const at = (x: number, row: number, palette: Px['palette'], lines: string[]): Px => ({ x, row, palette, lines })

/** A full 26×20 canvas from base rows, with sprites stamped on top ('.' in a sprite is see-through). */
function scene(base: string[], stamps: [number, number, string[]][]): string[] {
  const rows = base.map(r => [...r])
  for (const [x0, y0, sprite] of stamps)
    sprite.forEach((line, dy) =>
      [...line].forEach((c, dx) => {
        const r = rows[y0 + dy]
        if (c !== '.' && r && x0 + dx < r.length) r[x0 + dx] = c
      }),
    )
  return rows.map(r => r.join(''))
}

// Shared colors.
const WHITE = '#F4F6F8'
const WHITE_D = '#C2C9D3'
const STEEL = '#C8CFD8'
const STEEL_D = '#8A94A3'
const INK = '#2A2F3A'
const GOLD = '#F2C230'
const GOLD_D = '#B8860B'
const GOLD_L = '#FFE98A'
const NAVY = '#2F4A78'
const NAVY_D = '#22385E'
const PANEL = '#3A5A9C'
const PANEL_L = '#6A90D0'

// ── Backgrounds ──────────────────────────────────────────────────────────
function launchPad(): string[] {
  const base = [...band('a', 4), ...band('b', 5), ...band('c', 5), ...band('h', 1), ...band('p', 2), ...band('P', 3)]
  // service tower on the right: a lattice with a beacon on top
  const tower: string[] = ['.r..']
  for (let i = 0; i < 14; i++) tower.push(i % 2 ? 'T..T' : 'TTTT')
  return scene(base, [
    [20, 1, tower],
    // a distant rocket on its own pad, far left
    [1, 5, ['.v.', 'vVv', 'VVv', 'VVv', 'VVv', 'VVv', 'VVv', 'VVv', 'kVk', 'k.k']],
    // pad seams
    [0, 15, ['..l......l......l......l..']],
    [0, 17, ['.....l........l........l..']],
  ])
}

function lunarSurface(): string[] {
  const base = [...band('n', 12), ...band('h', 2), ...band('m', 3), ...band('M', 3)]
  return scene(base, [
    // stars
    [8, 1, ['s']], [13, 0, ['S']], [18, 3, ['s']], [24, 8, ['s']], [7, 6, ['s']], [19, 9, ['S']], [2, 9, ['s']], [23, 0, ['s']],
    // Earthrise, half in shadow
    [1, 1, ['.bBW.', 'bbgBB', 'bbBgB', 'bbBBW', '.bbB.']],
    // far hills
    [0, 11, ['hhh.........hhhh.......hhh']],
    // craters
    [1, 15, ['rccr']], [19, 16, ['.rr.', 'rccr']], [11, 19, ['rcr']],
    // boot prints
    [4, 18, ['f.f']], [21, 19, ['f.f']],
  ])
}

export const ITEMS: Item[] = [
  // ── Hats ───────────────────────────────────────────────────────────────
  {
    id: 'space-flight-cap',
    slot: 'hat',
    theme: 'space',
    label: 'Flight crew cap',
    emoji: '🧢',
    layers: [
      at(8, 6, { C: NAVY, c: NAVY_D, A: '$accent', L: '$accentLight', B: '#1A2A48' }, [
        '..CCCCCC..',
        '.CCCALCCC.',
        'CCCCAACCCC',
        'cccccccccBBB',
      ]),
    ],
  },
  {
    id: 'space-headset',
    slot: 'hat',
    theme: 'space',
    label: 'Mission control headset',
    emoji: '🎧',
    layers: [
      at(6, 7, { k: '#3A404C', K: INK, A: '$accent', m: '#5A6272', M: '#1E2228' }, [
        '....kkkkkk....',
        '..kk......kk..',
        '.k..........k.',
        'KK..........KK',
        'KA..........AK',
        'KK..........KK',
        '.m',
        '..mmmM',
      ]),
    ],
  },
  {
    id: 'space-comms-cap',
    slot: 'hat',
    theme: 'space',
    label: 'Comms cap',
    emoji: '🎙️',
    layers: [
      at(7, 7, { W: '#EEF0F2', w: '#C6CBD2', K: '#4A3A30', k: '#382C24', B: INK, m: '#5A6272', M: '#1E2228' }, [
        '....WWWW....',
        '..WWWWWWWW..',
        '.KwWWWWWWwK.',
        'BK........KB',
        'BK........KB',
        '.k........k.',
        '..mM....Mm..',
      ]),
    ],
  },
  {
    id: 'space-eva-helmet',
    slot: 'hat',
    theme: 'space',
    label: 'Gold visor helmet',
    emoji: '👩‍🚀',
    unlock: 'all-models',
    anim: 'pulse',
    layers: [
      at(6, 4, { W: WHITE, w: WHITE_D, A: '$accent', Y: GOLD, y: GOLD_D, l: GOLD_L, g: '#9CC8E0', L: '#FFF7D0' }, [
        '....WWWWWW....',
        '..WWWWAAWWWW..',
        '.WWWWWWWWWWWw.',
        'LWYYYYYYYYYYww',
        'WWYlYYYYYYYyww',
        'WWYYYYYYYYyyww',
        'Wwg..........w',
        'Wg..........gw',
        'Wg..........gw',
        '.ww........ww.',
      ]),
      // glint on the visor
      at(9, 6, { w: '#FFFFFF', l: GOLD_L }, ['.l.', 'lwl', '.l.']),
    ],
  },

  // ── Face ───────────────────────────────────────────────────────────────
  {
    id: 'space-aviators',
    slot: 'face',
    theme: 'space',
    label: 'Aviators',
    emoji: '🕶️',
    layers: [at(8, 11, { G: '#D4A838', L: '#34444C', l: '#7FA4B0' }, ['GLlLGGLlLG', '.LLL..LLL.'])],
  },
  {
    id: 'space-moon-dust',
    slot: 'face',
    theme: 'space',
    label: 'Moon dust',
    emoji: '🌑',
    layers: [at(8, 10, { d: '#A6A29C', D: '#8C8882' }, ['...dD', '', 'd.......dD', 'Dd.......d'])],
  },

  // ── Outfits ────────────────────────────────────────────────────────────
  {
    id: 'space-flight-suit',
    slot: 'outfit',
    theme: 'space',
    label: 'Flight suit',
    emoji: '🧑‍✈️',
    layers: [
      at(6, 13, { S: NAVY, s: NAVY_D, Z: '#8FA6C8', A: '$accent', L: '$accentLight', W: WHITE, k: INK }, [
        'sSSSSSSZSSSSSs',
        'sSSLASSZSSAWSs',
        '..SSSSSZSSSS..',
        '..kkkkkkkkkk..',
        '..S.S....S.S..',
        '..k.k....k.k..',
      ]),
    ],
  },
  {
    id: 'space-flight-jacket',
    slot: 'outfit',
    theme: 'space',
    label: 'Flight jacket',
    emoji: '🧥',
    layers: [
      at(6, 13, { B: '#7A5236', b: '#5C3C26', F: '#E8DCC0', A: '$accent', a: '$accentDark', W: WHITE, R: '#C8453A', k: '#4A3020' }, [
        'BBBBFFFFFFBBBB',
        'bBBAaBBFBBWRBb',
        '..BBBBBkBBBB..',
        '..kkkkkkkkkk..',
      ]),
    ],
  },
  {
    id: 'space-launch-suit',
    slot: 'outfit',
    theme: 'space',
    label: 'Launch suit',
    emoji: '🚀',
    layers: [
      at(6, 13, { O: '#F06A24', o: '#BE4A14', N: STEEL, n: STEEL_D, G: WHITE, A: '$accent', W: WHITE, h: '#5A6272', k: INK }, [
        'GOOONNNNNNOOOG',
        'GAOOOnnnnOOWOG',
        '..OOhOOOOhOO..',
        '..oohoooohoo..',
        '..O.O....O.O..',
        '..k.k....k.k..',
      ]),
    ],
  },
  {
    id: 'space-eva-suit',
    slot: 'outfit',
    theme: 'space',
    label: 'EVA suit',
    emoji: '🧑‍🚀',
    layers: [
      at(6, 13, { W: WHITE, w: WHITE_D, A: '$accent', C: '#7A8494', c: '#5A6272', r: '#E0503A', g: '#5ED67A', b: '#4A8AE0', R: STEEL, d: INK }, [
        'WWWWWCCCCWWWWW',
        'wAWWWCrgCWWWAw',
        '..WbWCddCWrW..',
        '..RRRRRRRRRR..',
        '..A.A....A.A..',
        '..w.w....w.w..',
      ]),
    ],
  },

  // ── Back ───────────────────────────────────────────────────────────────
  {
    id: 'space-life-support',
    slot: 'back',
    theme: 'space',
    label: 'Life-support pack',
    emoji: '🎒',
    layers: [
      at(7, 3, { L: '#FF6A4A', s: STEEL_D, W: WHITE, w: WHITE_D, A: '$accent', a: '$accentDark' }, [
        'L',
        's',
        's',
        's',
        'sWWWWWWWWWw.',
        'WWWAAWWWWWWw',
        'WWWWWWWWWWWw',
        'AWWWWWWWWWWa',
        'AWWWWWWWWWWa',
        'WWWWWWWWWWWw',
        'WWWWWWWWWWWw',
        'WWWWWWWWWWWw',
        'wWWWWWWWWWWw',
        'wwwwwwwwwwww',
      ]),
    ],
  },

  // ── Props ──────────────────────────────────────────────────────────────
  {
    id: 'space-checklist',
    slot: 'prop',
    theme: 'space',
    label: 'Flight checklist',
    emoji: '📋',
    layers: [
      at(20, 8, { B: '#8A6A48', m: STEEL, M: STEEL_D, W: WHITE, g: '#3FAE5A', l: '#9AA4B2' }, [
        '.mM.',
        'BMMB',
        'BWWB',
        'BglB',
        'BglB',
        'BWlB',
        'BBBB',
      ]),
    ],
  },
  {
    id: 'space-flag',
    slot: 'prop',
    theme: 'space',
    label: 'Mission flag',
    emoji: '🚩',
    layers: [
      at(20, 7, { o: GOLD, p: STEEL, P: STEEL_D, A: '$accent', a: '$accentDark', w: '#FFFFFF' }, [
        'o',
        'pAAAA',
        'pAwAA',
        'pAAAa',
        'paaa',
        'p',
        'p',
        'P',
        'P',
        'P',
      ]),
    ],
  },
  {
    id: 'space-model-rocket',
    slot: 'prop',
    theme: 'space',
    label: 'Model rocket',
    emoji: '🚀',
    layers: [
      at(20, 7, { A: '$accent', a: '$accentDark', W: WHITE, w: WHITE_D, k: INK, n: STEEL_D }, [
        '..A',
        '.AAa',
        '.WWw',
        '.kWk',
        '.WWw',
        '.WWw',
        '.AAa',
        'AWWwa',
        'A.n.a',
      ]),
    ],
  },
  {
    id: 'space-moon-rock',
    slot: 'prop',
    theme: 'space',
    label: 'Moon rock',
    emoji: '🪨',
    layers: [
      at(20, 11, { h: '#C2BEB8', R: '#9A9690', r: '#6E6A66', c: '#57534F', A: '$accent' }, ['.hRR.', 'hRcRr', 'RRRcr', '.rrrA']),
    ],
  },
  {
    id: 'space-power-tool',
    slot: 'prop',
    theme: 'space',
    label: 'Pistol-grip tool',
    emoji: '🔩',
    layers: [
      at(20, 11, { Y: '#F2B630', y: '#B8841A', S: STEEL, K: INK, k: '#1E2228', A: '$accent' }, ['YYAYyS', 'YYYYySK', 'Kk', 'Kk', 'kk']),
    ],
  },

  // ── Pets ───────────────────────────────────────────────────────────────
  {
    id: 'space-robo-dog',
    slot: 'pet',
    theme: 'space',
    label: 'Robo-dog',
    emoji: '🐕',
    layers: [
      at(0, 12, { A: '$accent', M: STEEL, m: STEEL_D, e: '#5FD0F0', K: INK, t: STEEL_D }, [
        '....A.',
        '...MMM',
        't..KeM',
        'tMMMMm',
        '.MAAMm',
        '.m..m.',
        '.K..K.',
      ]),
    ],
  },
  {
    id: 'space-rover',
    slot: 'pet',
    theme: 'space',
    label: 'Lunar rover',
    emoji: '🛞',
    layers: [
      at(0, 11, { K: INK, c: '#5FD0F0', p: STEEL_D, B: PANEL, b: PANEL_L, W: WHITE, w: WHITE_D, A: '$accent', k: '#3A404C', h: STEEL }, [
        '.Kc....',
        '.p.....',
        '.p.....',
        'BbBbBbB',
        'WWWAAWw',
        'wwwwwww',
        'kkk.kkk',
        'khk.khk',
      ]),
    ],
  },
  {
    id: 'space-satellite',
    slot: 'pet',
    theme: 'space',
    label: 'Satellite buddy',
    emoji: '🛰️',
    unlock: 'runs-25',
    anim: 'float',
    layers: [
      at(0, 7, { A: '$accentLight', s: STEEL_D, P: PANEL, p: PANEL_L, G: GOLD, g: GOLD_D, l: GOLD_L, w: STEEL, W: WHITE, K: INK }, [
        '...A....',
        '..wWWw..',
        '...ss...',
        'PpslGsPp',
        'pPsGGspP',
        'PpsggsPp',
        '...KK...',
      ]),
    ],
  },

  // ── Backgrounds ────────────────────────────────────────────────────────
  {
    id: 'space-launch-pad',
    slot: 'background',
    theme: 'space',
    label: 'Launch pad',
    emoji: '🏗️',
    layers: [
      {
        row: 0,
        palette: {
          a: '#5A6884',
          b: '#64728C',
          c: '#6E7C94',
          h: '#56627A',
          p: '#6A6C72',
          P: '#606268',
          l: '#56585E',
          T: '#7A5E56',
          r: '#B06A5E',
          v: '#8C909A',
          V: '#7E828C',
          k: '#5E626C',
        },
        lines: launchPad(),
      },
    ],
  },
  {
    id: 'space-earthrise',
    slot: 'background',
    theme: 'space',
    label: 'Earthrise',
    emoji: '🌍',
    layers: [
      {
        row: 0,
        palette: {
          n: '#1E2232',
          s: '#3C4258',
          S: '#4E5670',
          B: '#4E6E9A',
          b: '#2E3C56',
          g: '#5E7E62',
          W: '#8A98AA',
          h: '#3E3E46',
          m: '#585860',
          M: '#505058',
          c: '#46464E',
          r: '#66666E',
          f: '#4A4A52',
        },
        lines: lunarSurface(),
      },
    ],
  },

  // ── Effect ─────────────────────────────────────────────────────────────
  {
    id: 'space-zero-g',
    slot: 'effect',
    theme: 'space',
    label: 'Zero-g',
    emoji: '💧',
    anim: 'float',
    layers: [
      // a floating water bubble, a pen and a bolt, clear of the face, badge corner and prop
      at(1, 3, { b: '#7FC4E8', w: '#E8F6FF', B: '#4E9ACB' }, ['.bb.', 'bwbB', 'bbbB', '.BB.']),
      at(2, 0, { k: INK, A: '$accent' }, ['....kA', '..kk..', 'kk....']),
      at(23, 16, { s: STEEL, S: STEEL_D }, ['sS', 'Ss']),
      at(21, 18, { b: '#7FC4E8' }, ['b']),
      at(6, 7, { b: '#7FC4E8' }, ['b']),
    ],
  },
]

export const TIERS: Readonly<Record<string, Tier>> = {
  // Epic: the full EVA suit, the rover and the Earthrise scene
  'space-eva-suit': 'epic',
  'space-rover': 'epic',
  'space-earthrise': 'epic',
  // Rare
  'space-comms-cap': 'rare',
  'space-launch-suit': 'rare',
  'space-life-support': 'rare',
  'space-model-rocket': 'rare',
  'space-robo-dog': 'rare',
  'space-zero-g': 'rare',
}
