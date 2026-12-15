// Cyberpunk wardrobe: neon visors, implants, holograms, rain-soaked alleys.
// Drawn on the shared 26×20 canvas (see canvas.ts for landmarks). Gear is dark
// gunmetal with one neon color each, so the glow reads at small size; the two
// scenes stay dim and hazy so the critter stays the focus.
import type { Item, Px, Tier } from './canvas'

// ── Shared colors ────────────────────────────────────────────────────────
const INK = '#1C1E2E'
const GUN = '#3A3F58'
const GUN_D = '#2A2E42'
const GUN_L = '#565C7A'
const CHROME = '#CBD3DE'
const CHROME_D = '#8A94A6'
const WHITE = '#FFFFFF'
const PINK = '#FF3FA4'
const PINK_D = '#B8237A'
const PINK_L = '#FFA8DA'
const CYAN = '#3FF0FF'
const CYAN_D = '#1FA0C0'
const CYAN_L = '#C8FCFF'
const LIME = '#9DFF5A'
const LIME_D = '#4FB83A'
const YEL = '#FFE14A'

/** A small sprite at (x, row). */
const at = (x: number, row: number, palette: Px['palette'], lines: string[]): Px => ({ x, row, palette, lines })

/** A full 26×20 grid filled with `fill`, a setter, and a way to read it back as Px lines. */
function grid(fill: (x: number, y: number) => string) {
  const rows: string[][] = []
  for (let y = 0; y < 20; y++) rows.push(Array.from({ length: 26 }, (_, x) => fill(x, y)))
  const set = (x: number, y: number, c: string) => {
    const r = rows[y]
    if (r && x >= 0 && x < 26) r[x] = c
  }
  const stamp = (x: number, y: number, lines: string[]) =>
    lines.forEach((line, dy) => [...line].forEach((c, dx) => c !== '.' && set(x + dx, y + dy, c)))
  return { set, stamp, lines: () => rows.map(r => r.join('')) }
}

// ── Background: a rainy back alley ───────────────────────────────────────
function rainyAlley(): string[] {
  // walls at the sides, the alley's far end in the middle (lighter low down,
  // where the fog sits), wet ground
  const g = grid((x, y) => (y >= 18 ? (y === 18 ? 'f' : 'F') : x <= 3 || x >= 22 ? 'w' : y >= 12 ? 'A' : 'a'))
  // wall edges, a touch darker where they meet the alley
  for (let y = 0; y < 18; y++) {
    g.set(4, y, 'W')
    g.set(21, y, 'W')
  }
  // brick seams on the walls
  for (const [x, y] of [[1, 1], [2, 7], [0, 10], [1, 15], [23, 1], [25, 9], [23, 12], [24, 16]] as const) g.set(x, y, 'b')
  // a dim vertical neon sign on the left wall, a pipe on the right
  g.stamp(1, 2, ['pP', 'PP', 'pP', 'PP', 'pP'])
  for (let y = 0; y < 18; y++) g.set(24, y, 'v')
  g.stamp(23, 5, ['vvv'])
  // a doorway and its lamp at the far end of the alley
  g.stamp(11, 3, ['.ll.', 'dddd', 'dDDd', 'dDDd', 'dDDd'])
  // rain: short slanted drops, sparse
  for (const [x, y] of [[7, 1], [17, 0], [9, 6], [19, 4], [6, 10], [15, 8], [2, 13], [19, 13], [23, 15], [13, 0], [6, 15], [20, 9]] as const) {
    g.set(x, y, 'r')
    g.set(x - 1, y + 1, 'r')
  }
  // puddle reflections on the ground
  g.stamp(1, 19, ['qq'])
  g.stamp(19, 19, ['ccc'])
  g.stamp(11, 18, ['.l'])
  return g.lines()
}

// ── Background: a hazy neon skyline ──────────────────────────────────────
function neonSkyline(): string[] {
  const g = grid((_x, y) => (y >= 18 ? (y === 18 ? 'f' : 'F') : y < 6 ? 'n' : y < 12 ? 'N' : 'h'))
  /** Towers as [x, width, top], filled with `c` and a lit edge `e` on the left. */
  const towers = (list: [number, number, number][], c: string, e: string) => {
    for (const [x0, w, top] of list) for (let x = x0; x < x0 + w; x++) for (let y = top; y < 18; y++) g.set(x, y, x === x0 ? e : c)
  }
  // far towers in haze, then the near ones in silhouette
  towers([[2, 4, 5], [9, 3, 2], [15, 4, 6], [20, 4, 3]], 'm', 'M')
  towers([[0, 3, 9], [6, 3, 7], [12, 3, 10], [18, 3, 8], [23, 3, 6]], 'B', 'b')
  // a far antenna and its warning light
  g.set(10, 1, 'm')
  g.set(10, 0, 'R')
  // windows, sparse and dim
  for (const [x, y] of [[1, 11], [7, 9], [8, 13], [13, 12], [19, 10], [20, 14], [24, 8], [25, 12], [1, 15]] as const) g.set(x, y, 'y')
  for (const [x, y] of [[3, 7], [11, 4], [16, 8], [22, 5]] as const) g.set(x, y, 'c')
  // neon signs, muted: a vertical pink one and a cyan bar
  g.stamp(7, 8, ['p', 'p', 'p'])
  g.stamp(23, 10, ['ttt'])
  // haze over the street
  for (let x = 0; x < 26; x++) if (x % 3 !== 1) g.set(x, 17, 'H')
  // street glints
  g.stamp(6, 19, ['pp'])
  g.stamp(21, 19, ['tt'])
  return g.lines()
}

// ── Effect: digital rain, on the left and top only ───────────────────────
/** One falling streak of glyphs, `n` long, with a bright head at the bottom. */
function streak(x: number, y: number, n: number): Px {
  const lines: string[] = []
  for (let i = 0; i < n - 1; i++) lines.push(i % 2 ? 'g' : 'd')
  lines.push('W')
  return at(x, y, { d: LIME_D, g: LIME, W: '#EAFFD8' }, lines)
}

export const ITEMS: Item[] = [
  // ───── body ─────
  {
    id: 'cyberpunk-chrome',
    slot: 'body',
    theme: 'cyberpunk',
    label: 'Chrome',
    emoji: '🪩',
    layers: [],
    tint: { body: '#B4BFCC', shade: '#7A8698', sheen: '#F4FAFF' },
  },

  // ───── hats ─────
  {
    id: 'cyberpunk-mohawk',
    slot: 'hat',
    theme: 'cyberpunk',
    label: 'Neon mohawk',
    emoji: '🦔',
    layers: [
      at(10, 3, { P: PINK, p: PINK_D, L: PINK_L }, [
        '...L..',
        '..LP.L',
        '.LPPLP',
        'LPPPPp',
        '.PPPpp',
        '.pPPp.',
      ]),
    ],
  },
  {
    id: 'cyberpunk-led-beanie',
    slot: 'hat',
    theme: 'cyberpunk',
    label: 'LED beanie',
    emoji: '🧶',
    layers: [
      at(8, 6, { G: GUN, g: GUN_D, A: '$accent', a: '$accentDark', L: '$accentLight' }, [
        '..GGGGGG..',
        '.GgGGGGgG.',
        'GgGGgGGGgG',
        'aALAaALAaA',
      ]),
    ],
  },
  {
    id: 'cyberpunk-led-hood',
    slot: 'hat',
    theme: 'cyberpunk',
    label: 'LED hood',
    emoji: '🥷',
    layers: [
      at(7, 6, { H: GUN, h: GUN_D, A: '$accent', L: '$accentLight' }, [
        '...HHHHHH...',
        '.HHHHHHHHHH.',
        'HHHhHHHHhHHH',
        'HALLLLLLLLAH',
        'HA........Ah',
        'hA........Ah',
        'hA........Ah',
        'hh........hh',
      ]),
    ],
  },

  // ───── face ─────
  {
    id: 'cyberpunk-mirror-shades',
    slot: 'face',
    theme: 'cyberpunk',
    label: 'Mirror shades',
    emoji: '🕶️',
    layers: [
      at(8, 11, { k: INK, W: WHITE, C: CYAN, P: PINK, p: PINK_D }, ['kWCCkkWCCk', '.PPp..PPp.']),
    ],
  },
  {
    id: 'cyberpunk-implants',
    slot: 'face',
    theme: 'cyberpunk',
    label: 'Face implants',
    emoji: '🔌',
    layers: [
      // a chrome plate on the left temple, a glowing trace across the right cheek
      at(8, 10, { M: CHROME, m: CHROME_D, c: CYAN, w: CYAN_L }, ['Mw', 'mc', '.c']),
      at(16, 10, { c: CYAN, w: CYAN_L }, ['c.', 'cc', '.w']),
    ],
  },
  {
    id: 'cyberpunk-respirator',
    slot: 'face',
    theme: 'cyberpunk',
    label: 'Respirator',
    emoji: '😷',
    layers: [
      at(9, 12, { M: GUN, m: GUN_D, v: GUN_L, A: '$accent', a: '$accentDark' }, ['..MMMM..', 'AMmvvmMA', 'a.mmmm.a']),
    ],
  },
  {
    id: 'cyberpunk-neon-visor',
    slot: 'face',
    theme: 'cyberpunk',
    label: 'Neon visor',
    emoji: '🥽',
    anim: 'flicker',
    layers: [
      // earpiece antenna
      at(18, 8, { A: '$accentLight', k: GUN_D }, ['A', 'k']),
      // dark glass with a neon scan line and the eyes glowing through it
      at(6, 10, { K: INK, k: GUN_D, V: PINK, L: PINK_L, W: WHITE, A: '$accent', d: '#5A2A6A' }, [
        '.K..........K',
        '.KVVWVVVVWVVK',
        '.KkkdkkkkdkkK',
      ]),
    ],
  },

  // ───── outfits ─────
  {
    id: 'cyberpunk-techwear',
    slot: 'outfit',
    theme: 'cyberpunk',
    label: 'Techwear jacket',
    emoji: '🧥',
    layers: [
      at(6, 13, { J: GUN, j: GUN_D, s: GUN_L, A: '$accent', Y: CHROME }, [
        'JJJJAJJJJJJJJJ',
        'jjjjJAJJJJJjjj',
        '..JJJJAYJJJJ..',
        '..jjjjsjAjjj..',
        '..j.j....j.j..',
      ]),
    ],
  },
  {
    id: 'cyberpunk-glow-tattoos',
    slot: 'outfit',
    theme: 'cyberpunk',
    label: 'Glow tattoos',
    emoji: '✳️',
    layers: [
      at(6, 13, { c: CYAN, p: PINK }, [
        'c............c',
        '.c....pp....c',
        '.....p..p',
        '......pp',
      ]),
    ],
  },
  {
    id: 'cyberpunk-cyber-arms',
    slot: 'outfit',
    theme: 'cyberpunk',
    label: 'Cyber arms',
    emoji: '🦾',
    layers: [
      // a heavy chrome arm on the left with glowing claws, a lighter one on the right
      at(4, 12, { M: CHROME, m: CHROME_D, k: GUN_D, A: '$accent', L: '$accentLight' }, [
        '.mMM',
        'MMMMm',
        'mAmmk',
        'L.L',
      ]),
      at(17, 13, { M: CHROME, m: CHROME_D, k: GUN_D, A: '$accent' }, ['mMM', 'kAm']),
    ],
  },

  // ───── back ─────
  {
    id: 'cyberpunk-coolant-pack',
    slot: 'back',
    theme: 'cyberpunk',
    label: 'Coolant pack',
    emoji: '🧪',
    layers: [
      at(4, 7, { T: GUN, t: GUN_D, M: CHROME_D, C: CYAN, c: CYAN_D, w: CYAN_L }, [
        '.M..............M.',
        '.M..............M.',
        'TTT............TTT',
        'TwT............TwT',
        'TCT............TCT',
        'TCT............TCT',
        'TcT............TcT',
        'ttt............ttt',
        '.t..............t.',
      ]),
    ],
  },

  // ───── props ─────
  {
    id: 'cyberpunk-holo-phone',
    slot: 'prop',
    theme: 'cyberpunk',
    label: 'Holo-phone',
    emoji: '📱',
    layers: [
      // the hologram it projects
      at(20, 7, { L: '$accentLight', A: '$accent', l: '$accentDark' }, ['.LL.', 'LAAL', '.LL.', 'l..l']),
      at(20, 11, { K: INK, k: GUN, c: CYAN, w: CYAN_L }, ['kKKk', 'kwck', 'kcck', 'kKKk']),
    ],
  },
  {
    id: 'cyberpunk-noodles',
    slot: 'prop',
    theme: 'cyberpunk',
    label: 'Street noodles',
    emoji: '🍜',
    layers: [
      at(20, 8, { t: '#C89A5A', y: '#F2D27A', W: '#F2F0EA', w: '#BEBAB0', R: PINK }, [
        '..t.t',
        '...tt',
        'yyyyy',
        'WWWWW',
        '.WRW.',
        '.WWW.',
        '.www.',
      ]),
    ],
  },
  {
    id: 'cyberpunk-hacking-deck',
    slot: 'prop',
    theme: 'cyberpunk',
    label: 'Hacking deck',
    emoji: '💻',
    layers: [
      // a cable jacked into the temple
      at(18, 10, { c: GUN_L }, ['c', '.c']),
      at(20, 9, { S: GUN, s: GUN_D, g: LIME, d: LIME_D, K: INK, A: '$accent', k: GUN_L }, [
        'SSSSS',
        'SgdgS',
        'SdggS',
        'sssss',
        'KkAkK',
        'KKKKK',
      ]),
    ],
  },
  {
    id: 'cyberpunk-keytar',
    slot: 'prop',
    theme: 'cyberpunk',
    label: 'Keytar',
    emoji: '🎹',
    layers: [
      at(17, 9, { B: '$accent', b: '$accentDark', W: WHITE, k: INK, n: GUN, N: GUN_L, L: '$accentLight' }, [
        '........L',
        '.......NN',
        '......nn.',
        '.....nn..',
        'BBBBBBB..',
        'BWkWkWB..',
        '.bbbbb...',
      ]),
    ],
  },
  {
    id: 'cyberpunk-neon-katana',
    slot: 'prop',
    theme: 'cyberpunk',
    label: 'Neon katana',
    emoji: '🗡️',
    unlock: 'max-effort',
    anim: 'pulse',
    layers: [
      at(20, 3, { P: PINK, L: PINK_L, w: WHITE, Y: YEL, y: '#B89A2A', K: INK, R: PINK_D }, [
        '...L',
        '..wP',
        '..wP',
        '.wP.',
        '.wP.',
        '.wP.',
        '.wP.',
        '.wP.',
        '.wP.',
        'YYyY',
        'KR..',
        'RK..',
        'KR..',
      ]),
    ],
  },

  // ───── pets ─────
  {
    id: 'cyberpunk-cyber-cat',
    slot: 'pet',
    theme: 'cyberpunk',
    label: 'Cyber cat',
    emoji: '🐈‍⬛',
    layers: [
      at(0, 13, { K: '#666D8C', k: '#4A5070', e: LIME, M: CHROME, A: '$accent' }, [
        '.K.K.',
        '.KKKK',
        '.eKeM',
        '.KKKK',
        'K.AAA',
        'KkKKk',
        '.k..k',
      ]),
    ],
  },
  {
    id: 'cyberpunk-neon-owl',
    slot: 'pet',
    theme: 'cyberpunk',
    label: 'Neon owl',
    emoji: '🦉',
    unlock: 'night-owl',
    anim: 'float',
    layers: [
      at(0, 10, { O: '#7A5CFF', o: '#4A36B0', T: '$accentLight', y: YEL, k: INK, b: '#FFB13F', w: '#C8B8FF', c: CYAN, C: CYAN_L }, [
        'T...T',
        'OOOOO',
        'ykOky',
        'OObOO',
        'OwwwO',
        'oOwOo',
        '.y.y.',
        '.....',
        '.cCc.',
      ]),
    ],
  },

  // ───── backgrounds ─────
  {
    id: 'cyberpunk-rainy-alley',
    slot: 'background',
    theme: 'cyberpunk',
    label: 'Rainy alley',
    emoji: '🌧️',
    layers: [
      at(0, 0, {
        a: '#24273A',
        A: '#2A2D42',
        w: '#2E3146',
        W: '#26293A',
        b: '#373B52',
        p: '#6E3E66',
        P: '#583558',
        v: '#3A3E56',
        l: '#6A6248',
        d: '#1E2030',
        D: '#2C2A36',
        r: '#4A5070',
        f: '#2A2D3E',
        F: '#222433',
        q: '#4E3A58',
        c: '#2E4C5C',
      }, rainyAlley()),
    ],
  },
  {
    id: 'cyberpunk-neon-skyline',
    slot: 'background',
    theme: 'cyberpunk',
    label: 'Neon skyline',
    emoji: '🌆',
    layers: [
      at(0, 0, {
        n: '#1E1A36',
        N: '#272042',
        h: '#33284C',
        m: '#2C2648',
        M: '#352E54',
        B: '#181A2C',
        b: '#22243A',
        y: '#5C5638',
        c: '#3A4A66',
        R: '#8A3A4A',
        p: '#8A3A78',
        t: '#2E7480',
        H: '#3A2E52',
        f: '#22202E',
        F: '#1A1824',
      }, neonSkyline()),
    ],
  },

  // ───── effects ─────
  {
    id: 'cyberpunk-digital-rain',
    slot: 'effect',
    theme: 'cyberpunk',
    label: 'Digital rain',
    emoji: '🟩',
    anim: 'flicker',
    layers: [
      streak(1, 0, 6),
      streak(3, 4, 6),
      streak(5, 0, 3),
      streak(6, 5, 3),
      streak(1, 8, 3),
      streak(18, 0, 4),
      streak(16, 1, 2),
      streak(25, 7, 6),
      streak(23, 15, 3),
      streak(9, 1, 3),
    ],
  },
]

/** Tiers by id; the two milestone items are legendary on their own. */
export const TIERS: Readonly<Record<string, Tier>> = {
  'cyberpunk-led-hood': 'rare',
  'cyberpunk-cyber-arms': 'rare',
  'cyberpunk-coolant-pack': 'rare',
  'cyberpunk-hacking-deck': 'rare',
  'cyberpunk-keytar': 'rare',
  'cyberpunk-cyber-cat': 'rare',
  'cyberpunk-neon-visor': 'epic',
  'cyberpunk-neon-skyline': 'epic',
  'cyberpunk-digital-rain': 'epic',
}
