// Corporate wardrobe: suits, ties, briefcases, watches and the corner office.
// Drawn on the shared 26×20 canvas (see canvas.ts for landmarks).
import type { Item, Px, Tier } from './canvas'

// ── Shared colors ────────────────────────────────────────────────────────
const SHIRT = '#F2F4F7'
const SHIRT_D = '#C3CAD4'
const CHAR = '#3A404C' // charcoal suit
const CHAR_D = '#2A2F38'
const CHAR_L = '#555D6B'
const INK = '#23262D' // black hats, shoes
const INK_D = '#15171C'
const INK_L = '#464B57'
const GOLD = '#F2C230'
const GOLD_D = '#B8860B'
const GOLD_L = '#FFEC9A'
const WHITE = '#FFFFFF'
const LEATHER = '#8A5A34'
const LEATHER_D = '#5E3B20'
const LEATHER_L = '#A8744A'
const CASH = '#5FAE62'
const CASH_D = '#3D7E45'
const CASH_L = '#A6DCA0'

/** A small sprite at (x, row). */
const at = (x: number, row: number, palette: Px['palette'], lines: string[]): Px => ({ x, row, palette, lines })

/** Trousers and shoes for the suit outfits: legs are x 8,10 and 15,17, rows 17-18. */
const legs = (cloth: string): Px => at(8, 17, { P: cloth, S: INK }, ['P.P....P.P', 'S.S....S.S'])

// ── Backgrounds ──────────────────────────────────────────────────────────
type Set = (x: number, y: number, c: string) => void

/** A full 26×20 grid: each row filled with `fill(y)`, then painted by `paint`. */
function grid(fill: (y: number) => string, paint: (set: Set) => void): string[] {
  const rows: string[][] = []
  for (let y = 0; y < 20; y++) rows.push(Array(26).fill(fill(y)))
  const set: Set = (x, y, c) => {
    const r = rows[y]
    if (r && x >= 0 && x < 26) r[x] = c
  }
  paint(set)
  return rows.map(r => r.join(''))
}
const sprite = (set: Set, x: number, y: number, lines: string[]) =>
  lines.forEach((line, dy) => [...line].forEach((c, dx) => c !== '.' && set(x + dx, y + dy, c)))

/** A quiet office: a window with blinds, a wall clock, cubicle walls and carpet. */
const office = (): string[] =>
  grid(
    y => (y >= 18 ? 'f' : y === 17 ? 'b' : 'w'),
    set => {
      // window with blinds, top left
      sprite(set, 1, 2, ['FFFFFFF', 'FsSsSsF', 'FSSSSSF', 'FsSsSsF', 'FSSSSSF', 'FsSsSsF', 'FSSSSSF', 'FFFFFFF', '...c...'])
      // wall clock above the head
      sprite(set, 11, 2, ['.kkk.', 'kCCCk', 'kChCk', 'kCChk', '.kkk.'])
      // cubicle walls at both sides
      sprite(set, 0, 12, ['DDDDD', 'ddddd', 'ddddd', 'ddddd', 'ddddd'])
      sprite(set, 21, 12, ['DDDDD', 'ddddd', 'ddddd', 'ddddd', 'ddddd'])
      // carpet flecks
      for (const x of [3, 9, 14, 21, 24]) set(x, 19, 'g')
    },
  )

/** The corner office: a tall window over a dusk skyline, a sill and a dark floor. */
const skyline = (): string[] =>
  grid(
    y => (y < 4 ? '1' : y < 8 ? '2' : y < 12 ? '3' : y < 15 ? '4' : y === 15 ? 'L' : y === 16 ? 'l' : 'f'),
    set => {
      // far towers
      sprite(set, 0, 8, [
        '.....................a....',
        '.....................b....',
        '...bb....bbb........bb....',
        '...bb....bbb...bb..bbbb...',
        'b.bbbb...bbb..bbbb.bbbb..b',
        'bbbbbbb.bbbbb.bbbbbbbbbbbb',
        'bbbbbbbbbbbbbbbbbbbbbbbbbb',
      ])
      // nearer towers with a few lit windows
      sprite(set, 0, 10, [
        '.......................T..',
        'TT....................TTT.',
        'TyT......T........T...TyT.',
        'TTTT....TTT..T...TTT.TTTTT',
        'TyTT...TTyTTTTT.TTyTTTyTTT',
      ])
      // mullions: the window frame
      for (let y = 0; y < 15; y++) {
        set(0, y, 'M')
        set(12, y, 'M')
        set(25, y, 'M')
      }
      for (let x = 0; x < 26; x++) set(x, 0, 'M')
      // a few early stars
      for (const [x, y] of [[4, 2], [9, 1], [17, 3], [21, 5]] as const) set(x, y, 's')
      // floor seams
      for (const x of [4, 11, 18, 23]) set(x, 18, 'g')
    },
  )

// ── Effect sprites ───────────────────────────────────────────────────────
const MONEY = { G: CASH, g: CASH_D, l: CASH_L, Y: GOLD, y: GOLD_D, w: GOLD_L }
const bill = (x: number, y: number): Px => at(x, y, MONEY, ['GlG', 'ggg'])
const billTilt = (x: number, y: number): Px => at(x, y, MONEY, ['.GG', 'Gg.'])
const coin = (x: number, y: number): Px => at(x, y, MONEY, ['wY', 'Yy'])
const dot = (x: number, y: number): Px => at(x, y, MONEY, ['Y'])

const SPARK = { w: WHITE, l: GOLD_L }
const sparkle = (x: number, y: number): Px => at(x - 1, y - 1, SPARK, ['.l.', 'lwl', '.l.'])

export const ITEMS: Item[] = [
  // ───── hats ─────
  {
    id: 'corporate-bowler',
    slot: 'hat',
    theme: 'corporate',
    label: 'Bowler hat',
    emoji: '🎩',
    layers: [
      at(7, 5, { K: INK, k: INK_D, h: INK_L, b: '$accentDark' }, [
        '...KKKKKK...',
        '..KhKKKKKk..',
        '..KhKKKKKk..',
        '..bbbbbbbb..',
        'kKKKKKKKKKKk',
      ]),
    ],
  },
  {
    id: 'corporate-slick-hair',
    slot: 'hat',
    theme: 'corporate',
    label: 'Slicked hair',
    emoji: '💇',
    layers: [
      at(8, 7, { H: '#3A2A22', h: '#271B15', l: '#7A5E4C' }, [
        '..HHHHHHh.',
        '.HHlllHHHh',
        'HHlHHHHhHH',
        'H.......hH',
      ]),
    ],
  },
  {
    id: 'corporate-headset',
    slot: 'hat',
    theme: 'corporate',
    label: 'Call headset',
    emoji: '🎧',
    layers: [
      at(6, 8, { S: '#6C7480', C: '#4A505C', c: '$accent', m: '#6C7480', M: '$accent' }, [
        '...SSSSSSSS...',
        '..S........S..',
        'CC..........CC',
        'Cc..........cC',
        '.mm...........',
        '...M..........',
      ]),
    ],
  },
  {
    id: 'corporate-top-hat',
    slot: 'hat',
    theme: 'corporate',
    label: 'Top hat',
    emoji: '🎩',
    layers: [
      at(7, 2, { K: INK, k: INK_D, h: INK_L, A: '$accent', a: '$accentDark' }, [
        '...KKKKKK...',
        '...hKKKKk...',
        '...hKKKKk...',
        '...hKKKKk...',
        '...AAAAAa...',
        '...KKKKKk...',
        'kKKKKKKKKKKk',
        '.kkkkkkkkkk.',
      ]),
    ],
  },

  // ───── face ─────
  {
    id: 'corporate-browline-glasses',
    slot: 'face',
    theme: 'corporate',
    label: 'Browline glasses',
    emoji: '👓',
    layers: [
      at(8, 10, { B: '#4A2E22', f: '#9AA1AC' }, ['.BBBBBBBB.', '.f..ff..f.', '.f..ff..f.', '..ff..ff..']),
    ],
  },
  {
    id: 'corporate-handlebar',
    slot: 'face',
    theme: 'corporate',
    label: 'Handlebar mustache',
    emoji: '👨',
    layers: [at(8, 12, { M: '#4A2E1A', m: '#6B4630' }, ['...MMMM...', 'm.MMMMMM.m', '.MM....MM.'])],
  },
  {
    id: 'corporate-monocle',
    slot: 'face',
    theme: 'corporate',
    label: 'Monocle & chain',
    emoji: '🧐',
    layers: [
      at(13, 10, { G: GOLD, g: GOLD_D, l: GOLD_L, w: '#DDEEFF' }, ['.lGG.', 'G...G', 'Gw..G', '.GGg.', '....g', '...g.', '..g..']),
    ],
  },

  // ───── outfits ─────
  {
    id: 'corporate-shirt-tie',
    slot: 'outfit',
    theme: 'corporate',
    label: 'Shirt & tie',
    emoji: '👔',
    layers: [
      at(6, 13, { W: SHIRT, w: SHIRT_D, C: WHITE, T: '$accent', t: '$accentDark' }, [
        '.WWWWCTTCWWWW.',
        '.wWWWWtTWWWWw.',
        '..WWWWtTWWWW..',
        '..wwwwttwwww..',
      ]),
      legs('#4A505C'),
    ],
  },
  {
    id: 'corporate-lanyard',
    slot: 'outfit',
    theme: 'corporate',
    label: 'ID lanyard',
    emoji: '🪪',
    layers: [
      at(8, 13, { a: '$accent', S: '#AEB6C2', N: '#2C3E5C', W: SHIRT, p: '#B8A48C', L: '#8A919C', w: SHIRT_D }, [
        '.a......a.',
        '..a....a..',
        '...aSSa...',
        '...NNNN...',
        '...WpLW...',
        '...wwww...',
      ]),
    ],
  },
  {
    id: 'corporate-pinstripe-vest',
    slot: 'outfit',
    theme: 'corporate',
    label: 'Pinstripe vest',
    emoji: '🦺',
    layers: [
      at(6, 13, { W: SHIRT, w: SHIRT_D, V: '#4A505C', p: '#5E6573', v: '#353A44', T: '$accent', t: '$accentDark', o: GOLD }, [
        '.WWpVWTTWVpWW.',
        '.wwpVpTtpVpww.',
        '..VpVpVVpVpV..',
        '..vvvvovvvvv..',
      ]),
      legs('#4A505C'),
    ],
  },
  {
    id: 'corporate-power-suit',
    slot: 'outfit',
    theme: 'corporate',
    label: 'Power suit',
    emoji: '🕴️',
    layers: [
      at(6, 13, { J: CHAR, j: CHAR_D, L: CHAR_L, W: WHITE, T: '$accent', t: '$accentDark', g: GOLD, q: '$accentLight', o: '#8A919C' }, [
        '.JJJLWTTWLJJJ.',
        '.jJJJLggLJqJj.',
        '..JJJJLoJJJJ..',
        '..jjjjjjjjjj..',
      ]),
      legs(CHAR_D),
    ],
  },

  // ───── back ─────
  {
    id: 'corporate-exec-chair',
    slot: 'back',
    theme: 'corporate',
    label: 'Executive chair',
    emoji: '💺',
    layers: [
      at(6, 4, { L: '#5C2A2A', h: '#7A3E3A', l: '#401C1C', t: '#33161A', P: '#5A606C', B: INK, c: '#8A919C' }, [
        '..LLLLLLLLLL..',
        '.LhLLLLLLLLLl.',
        '.LhLLLLLLLLLl.',
        '.Lhttttttttll.',
        '.LhLLLLLLLLLl.',
        '.LhLLLLLLLLLl.',
        '.LhLLLLLLLLLl.',
        '.LhLLLLLLLLLl.',
        '.LhLLLLLLLLLl.',
        '.LhLLLLLLLLLl.',
        '.LhLLLLLLLLLl.',
        '.lllllllllll.',
        '..llllllllll..',
        '......PP......',
        '......PP......',
        'cBBBBBBBBBBBBc',
      ]),
    ],
  },

  // ───── props ─────
  {
    id: 'corporate-briefcase',
    slot: 'prop',
    theme: 'corporate',
    label: 'Briefcase',
    emoji: '💼',
    layers: [
      at(18, 13, { H: LEATHER_L, L: LEATHER, l: LEATHER_L, d: LEATHER_D, g: GOLD }, ['.HHH..', '.H.H..', 'lLLLLL', 'dddgdd', 'LLLLLL', 'dddddd']),
    ],
  },
  {
    id: 'corporate-coffee',
    slot: 'prop',
    theme: 'corporate',
    label: 'Coffee to go',
    emoji: '☕',
    layers: [
      at(21, 6, { s: '#C8CED6' }, ['s.', '.s']),
      at(20, 8, { K: '#E8E4DE', k: '#B8B2AA', C: SHIRT, c: SHIRT_D, A: '$accent', a: '$accentDark' }, ['.kk.', 'KKKk', 'CCCc', 'AAAa', 'AAAa', '.Cc.']),
    ],
  },
  {
    id: 'corporate-fountain-pen',
    slot: 'prop',
    theme: 'corporate',
    label: 'Fountain pen',
    emoji: '🖋️',
    layers: [at(20, 7, { n: GOLD_L, N: GOLD, B: INK_L, K: INK, G: GOLD, A: '$accent' }, ['.n', 'nN', 'GG', 'BK', 'BK', 'AA', 'BK', 'GG'])],
  },
  {
    id: 'corporate-pocket-watch',
    slot: 'prop',
    theme: 'corporate',
    label: 'Pocket watch',
    emoji: '⏱️',
    anim: 'sway',
    layers: [
      at(19, 14, { c: GOLD_D, G: GOLD, g: GOLD_D, l: GOLD_L, W: '#FFF8E6', k: INK }, ['.c...', '..c..', '.lGG.', 'GWkWG', 'GWkkG', '.ggg.']),
    ],
  },

  // ───── pets ─────
  {
    id: 'corporate-office-plant',
    slot: 'pet',
    theme: 'corporate',
    label: 'Office plant',
    emoji: '🪴',
    layers: [
      at(0, 11, { L: '#4E8A4A', l: '#7CB06A', d: '#3A6A3A', A: '$accent', a: '$accentDark' }, [
        '..L..',
        '.lL.L',
        '.lLlL',
        'LlLlL',
        'dLdLd',
        'AAAAA',
        '.AAa.',
        '.aaa.',
      ]),
    ],
  },
  {
    id: 'corporate-office-dog',
    slot: 'pet',
    theme: 'corporate',
    label: 'Office frenchie',
    emoji: '🐶',
    layers: [
      // Front-on: big dark bat ears, a squashed dark muzzle, a stocky body, a tiny tie.
      at(0, 9, { F: '#D9B07A', f: '#B08A58', K: '#4A3A30', M: '#6A5242', N: '#1E1814', e: '#1E1814', T: '$accent', t: '$accentDark' }, [
        '.K..K.',
        'KK..KK',
        'KKFFKK',
        'FfFFfF',
        'FeFFeF',
        'FMNNMF',
        'fMMMMf',
        'FFTTFF',
        'FF.tFF',
        'ff..ff',
      ]),
    ],
  },
  {
    id: 'corporate-golden-bull',
    slot: 'pet',
    theme: 'corporate',
    label: 'Golden bull',
    emoji: '🐂',
    unlock: 'runs-100',
    anim: 'hop',
    layers: [
      // Facing out: wide horns, a pale muzzle with a ring, a hump, a tail.
      at(0, 11, { G: GOLD, g: GOLD_D, l: GOLD_L, w: '#FFF6D8', W: '#E9D9A6', e: '#4A3008', m: '#F7DE96', r: '#FFFFFF', n: '#6A4A10', t: GOLD_D }, [
        'w...w...',
        'W...W...',
        '.WGW.lll',
        '.eGeGGGG',
        '.mmmGGGt',
        '.mrmGGgg',
        '.gg..gg.',
        '.nn..nn.',
      ]),
      sparkle(6, 9),
    ],
  },

  // ───── backgrounds ─────
  {
    id: 'corporate-office',
    slot: 'background',
    theme: 'corporate',
    label: 'Office',
    emoji: '🏢',
    layers: [
      at(
        0,
        0,
        {
          w: '#5E6670',
          F: '#4C535C',
          S: '#7C848E',
          s: '#6C747E',
          c: '#4C535C',
          k: '#4C535C',
          C: '#7C848E',
          h: '#3E444C',
          D: '#6E747E',
          d: '#646A74',
          b: '#535962',
          f: '#4A4F58',
          g: '#42464E',
        },
        office(),
      ),
    ],
  },
  {
    id: 'corporate-skyline',
    slot: 'background',
    theme: 'corporate',
    label: 'Corner office',
    emoji: '🌆',
    layers: [
      at(
        0,
        0,
        {
          '1': '#3E4866',
          '2': '#4C5474',
          '3': '#5E5E7C',
          '4': '#74667E',
          a: '#B05A5A',
          b: '#454C68',
          T: '#353B54',
          y: '#9C8A5A',
          s: '#7880A0',
          M: '#2A2E3A',
          L: '#4E4A50',
          l: '#3E3A40',
          f: '#36333A',
          g: '#2E2B32',
        },
        skyline(),
      ),
    ],
  },

  // ───── effects ─────
  {
    id: 'corporate-money-rain',
    slot: 'effect',
    theme: 'corporate',
    label: 'Money rain',
    emoji: '💸',
    anim: 'float',
    layers: [
      bill(1, 1),
      billTilt(6, 4),
      bill(12, 0),
      billTilt(17, 3),
      bill(1, 8),
      billTilt(22, 16),
      coin(2, 12),
      coin(9, 6),
      coin(23, 18),
      dot(15, 6),
      dot(1, 16),
      dot(20, 0),
      dot(25, 15),
    ],
  },
  {
    id: 'corporate-golden-briefcase',
    slot: 'prop',
    theme: 'corporate',
    label: 'Golden briefcase',
    emoji: '💰',
    unlock: 'heavy-lifter',
    anim: 'pulse',
    layers: [
      at(18, 13, { H: GOLD_D, Y: GOLD, y: GOLD_D, l: GOLD_L, w: WHITE, C: INK, G: CASH, g: CASH_D }, [
        '.HHH...',
        '.H.H...',
        'lwYYYY.',
        'yyyCyyG',
        'YYYYYYg',
        'yyyyyy.',
      ]),
      sparkle(23, 11),
      at(19, 11, SPARK, ['l']),
    ],
  },
]

/** This pack's rare and epic items (unlisted = common; items with `unlock` are legendary). */
export const TIERS: Readonly<Record<string, Tier>> = {
  'corporate-power-suit': 'epic',
  'corporate-skyline': 'epic',
  'corporate-money-rain': 'epic',
  'corporate-top-hat': 'rare',
  'corporate-monocle': 'rare',
  'corporate-pinstripe-vest': 'rare',
  'corporate-exec-chair': 'rare',
  'corporate-office-dog': 'rare',
  'corporate-pocket-watch': 'rare',
}
