// Medieval wardrobe: kings, knights and the royal court. Canvas 26×20, see
// canvas.ts. Distinct from fantasy (which has the knight helmet, breastplate,
// kite shield and plain crown): this pack is court and tourney, with gold,
// ermine and heraldry in the role's accent color.
import type { Item, Px, Tier } from './canvas'

/** A sprite at (x, row). */
const at = (x: number, row: number, palette: Px['palette'], lines: string[]): Px => ({ x, row, palette, lines })

/** `n` full-width rows of one palette character. */
const band = (ch: string, n: number): string[] => Array(n).fill(ch.repeat(26))

// Shared colors
const GOLD = { G: '#E5B83A', g: '#B8892A', w: '#FFF2B8' }
const STEEL = { S: '#B9C2CC', s: '#7F8A96', L: '#E4E9EE' }
const MAIL = { M: '#9AA3AD', m: '#6E7781' }
const ERMINE = { E: '#F4F1EA', k: '#26222A' }
const WOOD = { B: '#8A5A34', b: '#5E3D22' }

// ── Effect sprites ────────────────────────────────────────────────────────
const EMBER = { y: '#FFD84A', o: '#F28A2E', r: '#D8402A' }
const ember = (x: number, y: number, c = 'o'): Px => at(x, y, EMBER, [c])
const PETAL = { p: '#E0607E', P: '#B83A5A', l: '#F4A6B8' }
const petal = (x: number, y: number, lines: string[]): Px => at(x, y, PETAL, lines)

export const ITEMS: Item[] = [
  // ── Hats ────────────────────────────────────────────────────────────────
  {
    id: 'medieval-imperial-crown',
    slot: 'hat',
    theme: 'medieval',
    label: 'Imperial crown',
    emoji: '👑',
    unlock: 'first-opus',
    anim: 'pulse',
    layers: [
      at(7, 2, { ...GOLD, ...ERMINE, A: '$accent', a: '$accentDark', r: '#D0342C', b: '#3B6FD0', e: '#3FA45A' }, [
        '.....wG.....',
        '....wwGg....',
        '.....Gg.....',
        '.G..AGgA..G.',
        '.GwAAGgAAaGg',
        '.GGGGGGGGGGg',
        '.GrGGbbGGeGg',
        '.gggggggggg.',
        '.EkEEEEEEkE.',
      ]),
    ],
  },
  {
    id: 'medieval-jester-hat',
    slot: 'hat',
    theme: 'medieval',
    label: 'Jester hat',
    emoji: '🃏',
    layers: [
      at(5, 3, { A: '$accent', a: '$accentDark', C: '#EDE3C8', c: '#BFB08C', Y: '#F7D046', y: '#B8892A' }, [
        '..aA......Cc..',
        '.aAAA....CCCc.',
        'aA.AAA..CCC.Cc',
        'Y...AAAACCC..Y',
        'y...aAAACCCc.y',
        '...yYyYyYyYy..',
      ]),
    ],
  },
  {
    id: 'medieval-great-helm',
    slot: 'hat',
    theme: 'medieval',
    label: 'Great helm',
    emoji: '⚔️',
    layers: [
      at(7, 3, { ...STEEL, ...GOLD, A: '$accent', a: '$accentDark', k: '#2E3238' }, [
        '....aAAa....',
        '.....Aa.....',
        '...SSSSSs...',
        '..SLSSGSSs..',
        '.SLSSSGSSSs.',
        '.SLSSSGSSSs.',
        '.SLGGGGGGGs.',
        '.SL..SG..Ss.',
        '.SL..SG..Ss.',
        '.SLSkSGkSSs.',
        '..ssssssss..',
      ]),
    ],
  },
  {
    id: 'medieval-chainmail-coif',
    slot: 'hat',
    theme: 'medieval',
    label: 'Chainmail coif',
    emoji: '🔗',
    layers: [
      at(7, 7, MAIL, [
        '...MmMmMm...',
        '.MmMmMmMmMm.',
        'MmMmMmMmMmMm',
        'mM........mM',
        'Mm........Mm',
        'mM........mM',
        '.MmMmMmMmMm.',
      ]),
    ],
  },
  {
    id: 'medieval-squire-cap',
    slot: 'hat',
    theme: 'medieval',
    label: 'Squire cap',
    emoji: '🪶',
    layers: [
      at(8, 4, { ...WOOD, l: '#A87650', A: '$accent', a: '$accentDark', w: '$accentLight' }, [
        '..........wA',
        '.........wAa',
        '........wAa.',
        '...BBBBBAa..',
        '..BlBBBBBB..',
        '.BBBBBBBBBB.',
        'bbbbbbbbbbbb',
      ]),
    ],
  },

  // ── Face ────────────────────────────────────────────────────────────────
  {
    id: 'medieval-royal-beard',
    slot: 'face',
    theme: 'medieval',
    label: 'Royal beard',
    emoji: '🧔',
    layers: [
      // A king's white beard: sideburns down the head's edges, a small
      // mustache, and a full beard hanging from the jaw, gold-clasped.
      at(8, 11, { H: '#EEEAE0', h: '#B9B2A2', l: '#FFFFFF', Y: '#F2B53A', y: '#B8860B' }, [
        'H........H',
        'H...hh...H',
        'HHHHllHHHH',
        '.HHHHHHHH.',
        '..hHHHHh..',
        '...yYYy...',
        '....Hh....',
      ]),
    ],
  },
  {
    id: 'medieval-ruff-collar',
    slot: 'face',
    theme: 'medieval',
    label: 'Ruff collar',
    emoji: '🎭',
    layers: [
      at(7, 12, { W: '#F6F3EA', w: '#CFC8B6' }, [
        '..wWwWwWwW..',
        'WwWwWwWwWwWw',
        '.wWwWwWwWwW.',
      ]),
    ],
  },

  // ── Outfits ─────────────────────────────────────────────────────────────
  {
    id: 'medieval-tabard',
    slot: 'outfit',
    theme: 'medieval',
    label: 'Heraldic tabard',
    emoji: '🦁',
    layers: [
      at(6, 13, { ...MAIL, A: '$accent', a: '$accentDark', Y: '#F7D046', y: '#C99A2E', T: '#5E3D22' }, [
        'MmaAAAYYAAAamM',
        'mmaAAYYYYAAamm',
        '..aAAAYYAAAa..',
        '..TTTTyTTTTT..',
        '.....aAAa.....',
      ]),
    ],
  },
  {
    id: 'medieval-plate-armor',
    slot: 'outfit',
    theme: 'medieval',
    label: 'Plate armor',
    emoji: '🛡️',
    layers: [
      at(6, 12, { ...STEEL, ...GOLD, A: '$accent', a: '$accentDark' }, [
        'LS..........Ls',
        'LSGSSSLSSSSGLs',
        'ssGSSSLSSSSGss',
        '..ssssAAssss..',
        '..SLSsSLSSsS..',
        '..s.s....s.s..',
        '..S.S....S.S..',
      ]),
    ],
  },
  {
    id: 'medieval-ermine-robe',
    slot: 'outfit',
    theme: 'medieval',
    label: 'Ermine robe',
    emoji: '🤴',
    layers: [
      at(6, 13, { ...ERMINE, ...GOLD, A: '$accent', a: '$accentDark' }, [
        'AAEkEEEEEEkEAA',
        'aaAAAAEEAAAAaa',
        '..AAAAEkAAAA..',
        '..aaaaEEaaaa..',
        '..aAAAEkAAAa..',
      ]),
    ],
  },

  // ── Back ────────────────────────────────────────────────────────────────
  {
    id: 'medieval-royal-cape',
    slot: 'back',
    theme: 'medieval',
    label: 'Royal mantle',
    emoji: '🏰',
    layers: [
      at(2, 8, { ...ERMINE, A: '$accent', a: '$accentDark', y: '#E5B83A' }, [
        '......................',
        '......................',
        '....EE..........EE....',
        '...EkE..........EkE...',
        '..aAAAAAAAAAAAAAAAAa..',
        '..aAAAAAAAAAAAAAAAAa..',
        '.aAyAAAAAAAAAAAAAAyAa.',
        '.aAAAAAAAAAAAAAAAAAAa.',
        'aAAAyAAAAAAAAAAAAyAAAa',
        'aAAAAAAAAAAAAAAAAAAAAa',
        'EkEEEkEEEEkEEEEkEEEkEE',
        '.EEEEEEEEEEEEEEEEEEEE.',
      ]),
    ],
  },
  {
    id: 'medieval-banner',
    slot: 'back',
    theme: 'medieval',
    label: 'Battle banner',
    emoji: '🚩',
    layers: [
      at(0, 1, { ...WOOD, ...GOLD, A: '$accent', a: '$accentDark', Y: '#F7D046' }, [
        '.......G',
        '.aAAAAAB',
        '..AAYAAB',
        '..AYYYAB',
        '..AAYAAB',
        '.aAAAAAB',
        'aA..aAAB',
        '.......B',
        '.......B',
        '.......b',
        '.......B',
        '.......B',
      ]),
    ],
  },

  // ── Props ───────────────────────────────────────────────────────────────
  {
    id: 'medieval-longsword',
    slot: 'prop',
    theme: 'medieval',
    label: 'Longsword',
    emoji: '🗡️',
    layers: [
      at(19, 6, { ...STEEL, ...GOLD, ...WOOD }, [
        '...L..',
        '..LS..',
        '..LS..',
        '..LS..',
        '..LS..',
        '..LS..',
        'gGGGGg',
        '..BB..',
        '..bB..',
        '..Gg..',
      ]),
    ],
  },
  {
    id: 'medieval-mace',
    slot: 'prop',
    theme: 'medieval',
    label: 'Flanged mace',
    emoji: '🔨',
    layers: [
      at(19, 7, { ...STEEL, ...WOOD, k: '#4A5058' }, [
        '..L..',
        '.SLS.',
        'SLSSs',
        '.SSs.',
        'sSSss',
        '..s..',
        '..B..',
        '..B..',
        '..b..',
        '..B..',
      ]),
    ],
  },
  {
    id: 'medieval-scroll',
    slot: 'prop',
    theme: 'medieval',
    label: 'Royal decree',
    emoji: '📜',
    layers: [
      at(19, 9, { P: '#EFE2BE', p: '#C9B88C', l: '#A8946A', R: '#C0392B', r: '#8E2A20' }, [
        '.pPPp.',
        '.PlPP.',
        '.PPlP.',
        '.PlPP.',
        '.PPRr.',
        '.pPrp.',
        '...r..',
      ]),
    ],
  },
  {
    id: 'medieval-scepter',
    slot: 'prop',
    theme: 'medieval',
    label: 'Scepter',
    emoji: '🪄',
    layers: [
      at(19, 6, { ...GOLD, A: '$accent', a: '$accentDark', W: '#FFFFFF' }, [
        '..G..',
        '.AWA.',
        '.AAa.',
        '.gGg.',
        '..G..',
        '..G..',
        '..g..',
        '..G..',
        '..G..',
        '..G..',
        '.gGg.',
      ]),
    ],
  },
  {
    id: 'medieval-heater-shield',
    slot: 'prop',
    theme: 'medieval',
    label: 'Heater shield',
    emoji: '🛡️',
    layers: [
      at(19, 10, { ...STEEL, A: '$accent', a: '$accentDark', Y: '#F7D046', y: '#C99A2E' }, [
        'LSSSSSs',
        'SAAAYYs',
        'SAAAYys',
        'SYYYaas',
        'SYyyaas',
        '.SYYas.',
        '..Sas..',
        '...s...',
      ]),
    ],
  },
  {
    id: 'medieval-holy-grail',
    slot: 'prop',
    theme: 'medieval',
    label: 'Holy Grail',
    emoji: '🏆',
    unlock: 'streak-7',
    anim: 'float',
    layers: [
      // a glow of light over the cup
      at(19, 6, { W: '#FFFBE6', y: '#FFE9A0' }, [
        '.y.W.y.',
        '..yWy..',
        'y.WWW.y',
      ]),
      at(19, 9, { ...GOLD, r: '#D0342C', b: '#3B6FD0', e: '#3FA45A', W: '#FFFBE6' }, [
        'gGWWWGg',
        'gGGGGGg',
        '.GbGrg.',
        '..GGg..',
        '...G...',
        '..gGg..',
        '.GGGGg.',
      ]),
    ],
  },

  // ── Pet ─────────────────────────────────────────────────────────────────
  {
    id: 'medieval-falcon',
    slot: 'pet',
    theme: 'medieval',
    label: 'Hooded falcon',
    emoji: '🦅',
    anim: 'hop',
    layers: [
      at(0, 10, { ...WOOD, H: '#6B3A2A', A: '$accent', F: '#8C7A64', f: '#5E5040', L: '#E8DCC4', y: '#F2C94C', k: '#1E1A1A' }, [
        '..A..',
        '.HHH.',
        '.HHHy',
        '.FLF.',
        'fFLLF',
        'fFLLF',
        'ffFF.',
        '.f.y.',
        'BBBBB',
      ]),
    ],
  },

  // ── Background ──────────────────────────────────────────────────────────
  {
    id: 'medieval-throne-room',
    slot: 'background',
    theme: 'medieval',
    label: 'Throne room',
    emoji: '🏰',
    layers: [
      // stone wall with faint block lines
      {
        row: 0,
        palette: { w: '#3E3A44', l: '#35323B' },
        lines: [
          ...band('w', 2),
          'llllllllllllllllllllllllll',
          'wwwwlwwwwwwwwlwwwwwwwwlwww',
          'wwwwlwwwwwwwwlwwwwwwwwlwww',
          'llllllllllllllllllllllllll',
          'wlwwwwwwwwlwwwwwwwwwlwwwww',
          'wlwwwwwwwwlwwwwwwwwwlwwwww',
          'llllllllllllllllllllllllll',
          'wwwwlwwwwwwwwlwwwwwwwwlwww',
          'wwwwlwwwwwwwwlwwwwwwwwlwww',
          'llllllllllllllllllllllllll',
          'wlwwwwwwwwlwwwwwwwwwlwwwww',
          'wlwwwwwwwwlwwwwwwwwwlwwwww',
          'llllllllllllllllllllllllll',
          ...band('w', 2),
        ],
      },
      // the throne's tall back behind the critter
      at(6, 2, { T: '#5A3E44', t: '#4A3238', y: '#8A7244' }, [
        '....y....y....',
        '...TTTTTTTT...',
        '..TTtTTTTtTT..',
        '..TtTTTTTTtT..',
        '..TtTTTTTTtT..',
        'yTTtTTTTTTtTTy',
        'TTTtTTTTTTtTTT',
        'TTTtTTTTTTtTTT',
        'TTTTTTTTTTTTTT',
        'TTTTTTTTTTTTTT',
        'TTTTTTTTTTTTTT',
        'tTTTTTTTTTTTTt',
        'tttttttttttttt',
        'tt..........tt',
        'tt..........tt',
      ]),
      // hanging banners at both sides
      at(1, 0, { A: '$accentDark', y: '#8A7244' }, ['yyy', 'AAA', 'AyA', 'AAA', 'AAA', 'A.A']),
      at(22, 0, { A: '$accentDark', y: '#8A7244' }, ['yyy', 'AAA', 'AyA', 'AAA', 'AAA', 'A.A']),
      // floor with a long red carpet
      { row: 17, palette: { f: '#2E2B33', c: '#5E2E34', C: '#6E383C', y: '#7A6440' }, lines: ['ffffffyCCCCCCCCCCCCyffffff', 'fffffyCCCCCCCCCCCCCCyfffff', 'ffffyCCcCCCCCCCCCcCCCyffff'] },
    ],
  },

  // ── Effects ─────────────────────────────────────────────────────────────
  {
    id: 'medieval-torchlight',
    slot: 'effect',
    theme: 'medieval',
    label: 'Torchlight',
    emoji: '🔥',
    anim: 'flicker',
    layers: [
      // a wall torch in the open space at the top left
      at(1, 2, { ...EMBER, ...WOOD, W: '#FFF6CC' }, [
        '.r.',
        'roy',
        'oyo',
        'yWy',
        'BBB',
        '.B.',
        '.b.',
      ]),
      ember(5, 1, 'y'),
      ember(4, 3),
      ember(6, 5, 'r'),
      ember(0, 9, 'y'),
      ember(3, 10),
      ember(17, 2, 'y'),
      ember(23, 17),
      ember(25, 15, 'y'),
      ember(21, 19, 'r'),
    ],
  },
  {
    id: 'medieval-rose-petals',
    slot: 'effect',
    theme: 'medieval',
    label: 'Rose petals',
    emoji: '🌹',
    anim: 'float',
    layers: [
      petal(2, 1, ['pP']),
      petal(7, 3, ['l', 'p']),
      petal(13, 0, ['pP']),
      petal(17, 4, ['p']),
      petal(1, 7, ['Pp']),
      petal(4, 10, ['l']),
      petal(24, 8, ['p', 'P']),
      petal(0, 14, ['p']),
      petal(23, 16, ['Pp']),
      petal(19, 18, ['l']),
      petal(5, 18, ['p']),
      petal(10, 1, ['P']),
    ],
  },
]

/** This pack's rare and epic items (unlisted = common; items with `unlock` are legendary). */
export const TIERS: Readonly<Record<string, Tier>> = {
  'medieval-great-helm': 'epic',
  'medieval-royal-cape': 'epic',
  'medieval-throne-room': 'epic',
  'medieval-jester-hat': 'rare',
  'medieval-plate-armor': 'rare',
  'medieval-ermine-robe': 'rare',
  'medieval-heater-shield': 'rare',
  'medieval-falcon': 'rare',
  'medieval-torchlight': 'rare',
}
