// Adventure theme: explorers, builders, trackers and the gear they carry.
// Drawn on the shared 26×20 canvas (see canvas.ts for the landmarks).

import type { Item } from './canvas'

const GOLD = '#E5B83A'
const GOLD_DARK = '#B8862A'
const GOLD_LIGHT = '#FFE58A'
const LEATHER = '#7A4E2D'
const LEATHER_DARK = '#5A3820'
const KHAKI = '#D2BA82'
const KHAKI_DARK = '#9C8450'

export const ITEMS: Item[] = [
  // ── Hats ──────────────────────────────────────────────────────────────
  {
    id: 'adventure-pith',
    slot: 'hat',
    theme: 'adventure',
    label: 'Pith helmet',
    emoji: '🧭',
    layers: [
      {
        x: 6,
        row: 3,
        palette: { K: KHAKI, k: KHAKI_DARK, h: '#E6D3A0', B: '$accentDark' },
        lines: [
          '.....KKKK.....',
          '....KhKKKK....',
          '...KhKKKKKK...',
          '...KKKKKKKK...',
          '...BBBBBBBB...',
          'kkkkkkkkkkkkkk',
        ],
      },
    ],
  },
  {
    id: 'adventure-hardhat',
    slot: 'hat',
    theme: 'adventure',
    label: 'Hard hat',
    emoji: '🏗️',
    layers: [
      {
        x: 7,
        row: 4,
        palette: { Y: '#F2C230', y: '#C99A12', h: '#FBE38A' },
        lines: [
          '....YYYY....',
          '...YhyYYY...',
          '..YhYyYYYY..',
          '..YYYyYYYY..',
          'yyyyyyyyyyyy',
        ],
      },
    ],
  },
  {
    id: 'adventure-trail-cap',
    slot: 'hat',
    theme: 'adventure',
    label: 'Trail cap',
    emoji: '🧢',
    layers: [
      {
        x: 8,
        row: 6,
        palette: { C: '$accent', c: '$accentDark', w: '#F4F1E8' },
        lines: ['.CCCCCC.....', 'CCCCwCCC....', 'cccccccccccc'],
      },
    ],
  },
  {
    id: 'adventure-deerstalker',
    slot: 'hat',
    theme: 'adventure',
    label: 'Deerstalker',
    emoji: '🕵️',
    layers: [
      {
        x: 7,
        row: 5,
        palette: { D: '#8B6B4A', d: '#6B4F33' },
        lines: [
          '...DdDdDD...',
          '..DdDdDdDD..',
          '..dDdDdDdD..',
          'DDDDDDDDDDDD',
          '.d........d.',
          '.d........d.',
        ],
      },
    ],
  },
  {
    id: 'adventure-fedora',
    slot: 'hat',
    theme: 'adventure',
    label: 'Explorer fedora',
    emoji: '🤠',
    layers: [
      {
        x: 6,
        row: 5,
        palette: { F: '#8A5A36', f: '#6A4226', A: '$accent', a: '$accentDark' },
        lines: [
          '....FFfFFF....',
          '...FFFFFFFF...',
          '...AAAAAAaA...',
          'ffFFFFFFFFFFff',
        ],
      },
    ],
  },
  {
    // Rare: the legend's own hat, gold band and a long feather.
    id: 'adventure-legend-hat',
    slot: 'hat',
    theme: 'adventure',
    label: "Legend's hat",
    emoji: '🪶',
    unlock: 'runs-25',
    layers: [
      {
        x: 5,
        row: 1,
        palette: { L: '#5A3A22', l: '#3E2716', G: GOLD, g: GOLD_DARK, Y: GOLD_LIGHT, R: '#D0342C', r: '#8E1F1A', W: '#FFFFFF' },
        lines: [
          '..............W.',
          '..............R.',
          '.............Rr.',
          '.............R..',
          '.....LLlLLLLR...',
          '....LLLLLLLLr...',
          '....YGGgGGGG....',
          'llLLLLLLLLLLLLll',
        ],
      },
    ],
  },

  // ── Outfits ───────────────────────────────────────────────────────────
  {
    id: 'adventure-binoculars',
    slot: 'outfit',
    theme: 'adventure',
    label: 'Binoculars',
    emoji: '🔭',
    layers: [
      {
        x: 8,
        row: 13,
        palette: { N: '#2E2E2E', n: '#1A1A1A', s: '#7A4E32', L: '#7FB3D5', l: '#CDE6F5' },
        // a leather neck strap down to the barrels, clear of the mouth (rows 13-14)
        lines: ['s........s', '.s......s.', '..NNnnNN..', '..lL..lL..'],
      },
    ],
  },
  {
    id: 'adventure-khaki-vest',
    slot: 'outfit',
    theme: 'adventure',
    label: 'Khaki vest',
    emoji: '🦺',
    layers: [
      {
        x: 8,
        row: 13,
        palette: { V: KHAKI, v: KHAKI_DARK, p: '#B79E62', A: '$accent' },
        lines: ['VVVV..VVVV', 'VppV..VAVV', 'VppV..VppV', 'vvvv..vvvv'],
      },
    ],
  },
  {
    id: 'adventure-utility-belt',
    slot: 'outfit',
    theme: 'adventure',
    label: 'Utility belt',
    emoji: '🪢',
    layers: [
      {
        x: 8,
        row: 15,
        palette: { B: '$accentDark', G: GOLD, g: GOLD_DARK, P: LEATHER, p: LEATHER_DARK },
        lines: ['BBBBGGBBBB', '.PP.gg.PP.', '.pp....pp.'],
      },
    ],
  },
  {
    id: 'adventure-neckerchief',
    slot: 'outfit',
    theme: 'adventure',
    label: 'Neckerchief',
    emoji: '🧣',
    layers: [
      {
        x: 8,
        row: 13,
        palette: { A: '$accent', a: '$accentDark', w: '$accentLight' },
        lines: ['.AAwAAwAA.', '...AwAa...', '....Aa....'],
      },
    ],
  },

  // ── Back ──────────────────────────────────────────────────────────────
  {
    id: 'adventure-backpack',
    slot: 'back',
    theme: 'adventure',
    label: 'Backpack',
    emoji: '🎒',
    layers: [
      {
        x: 5,
        row: 7,
        palette: { G: '#4E7A3A', g: '#365A28', A: '$accent', a: '$accentDark', R: '#B79E62', r: '#8C7646' },
        lines: [
          '..RRRRRR..',
          '.GGGGGGGG.',
          'GGAGGGGG..',
          'GGAGG.....',
          'GGAGG.....',
          'gGaGG.....',
          'ggggg.....',
          '..........',
          '..ggg.....',
          '..gg......',
        ],
      },
    ],
  },
  {
    id: 'adventure-bedroll',
    slot: 'back',
    theme: 'adventure',
    label: 'Bedroll',
    emoji: '🏕️',
    layers: [
      {
        x: 4,
        row: 14,
        palette: { M: '#A0522D', m: '#7A3E22', s: '#D9A47A', A: '$accent' },
        lines: ['.MMAMM........MMAMM.', 'smmAmm........mmAmms', '.mmAmm........mmAmm.'],
      },
    ],
  },

  // ── Props ─────────────────────────────────────────────────────────────
  {
    id: 'adventure-blueprint',
    slot: 'prop',
    theme: 'adventure',
    label: 'Blueprint',
    emoji: '📐',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { B: '#3B6FB6', b: '#A9C6EE', w: '#E8F1FC' },
        lines: ['wb', 'bB', 'bB', 'wB', 'bB', 'bB', 'wB', 'bb'],
      },
    ],
  },
  {
    id: 'adventure-magnifier',
    slot: 'prop',
    theme: 'adventure',
    label: 'Magnifier',
    emoji: '🔍',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { G: '#6B6B6B', g: '#BFE3F2', w: '#FFFFFF', H: LEATHER },
        lines: ['..GGG.', '.GwggG', '.GgggG', '.GgggG', '..GGG.', '.H....', 'H.....'],
      },
    ],
  },
  {
    id: 'adventure-lantern',
    slot: 'prop',
    theme: 'adventure',
    label: 'Lantern',
    emoji: '🏮',
    anim: 'flicker',
    layers: [
      {
        x: 20,
        row: 13,
        palette: { k: '#3A3A3A', K: '#5C5C5C', Y: '#FFD45A', y: '#FF9F2E' },
        lines: ['.k..', 'KKK.', 'kYk.', 'kyk.', 'KKK.'],
      },
    ],
  },
  {
    id: 'adventure-compass',
    slot: 'prop',
    theme: 'adventure',
    label: 'Compass',
    emoji: '🧭',
    layers: [
      {
        x: 20,
        row: 10,
        palette: { G: GOLD, g: GOLD_DARK, w: '#F4F1E8', r: '#D0342C', k: '#2B2B2B' },
        lines: ['.GGG.', 'GwrwG', 'GwkwG', 'gwwwg', '.ggg.'],
      },
    ],
  },
  {
    id: 'adventure-map',
    slot: 'prop',
    theme: 'adventure',
    label: 'Treasure map',
    emoji: '🗺️',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { M: '#E8D3A0', m: '#C7AD72', d: '#8C6A3A', r: '#C0392B' },
        lines: ['MMmMM', 'MdmMM', 'MMdMM', 'MMmdr', 'MMmMM', 'mmmmm'],
      },
    ],
  },
  {
    // Rare: the golden idol, lifted high.
    id: 'adventure-golden-idol',
    slot: 'prop',
    theme: 'adventure',
    label: 'Golden idol',
    emoji: '🗿',
    unlock: 'explorer-10',
    layers: [
      {
        x: 20,
        row: 6,
        palette: { G: GOLD, g: GOLD_DARK, Y: GOLD_LIGHT, k: '#6B4A12', W: '#FFFFFF' },
        lines: [
          '.....W',
          '.YGG..',
          'YGGGg.',
          'GkGkg.',
          'YGGGg.',
          '.GGg..',
          'YGGGg.',
          '.GGg..',
          'ggggg.',
        ],
      },
    ],
  },

  // ── Face ──────────────────────────────────────────────────────────────
  {
    id: 'adventure-goggles',
    slot: 'face',
    theme: 'adventure',
    label: 'Aviator goggles',
    emoji: '🥽',
    layers: [
      {
        x: 8,
        row: 9,
        palette: { F: '#B08D57', L: '#7FB3D5', l: '#CDE6F5', s: '$accentDark' },
        lines: ['.FFF..FFF.', 'sFlFssFlFs', '.FFF..FFF.'],
      },
    ],
  },
  {
    id: 'adventure-mustache',
    slot: 'face',
    theme: 'adventure',
    label: 'Explorer mustache',
    emoji: '👨',
    layers: [
      {
        x: 10,
        row: 12,
        palette: { M: '#4A2E1A', m: '#6B4630' },
        // narrow on top so flat (failed) eyes on row 12 don't merge into it
        lines: ['..MM..', '.MMMM.', '.m..m.'],
      },
    ],
  },

  // ── Pets ──────────────────────────────────────────────────────────────
  {
    id: 'adventure-parrot',
    slot: 'pet',
    theme: 'adventure',
    label: 'Parrot',
    emoji: '🦜',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 11,
        palette: { R: '#D0342C', r: '#9E2620', Y: '#F2C230', k: '#1A1A1A', G: '#3E9E4F', B: '#2F6DB5', P: LEATHER },
        lines: [
          '..RR.',
          '.RRkY',
          '.RRYY',
          '.RRR.',
          'GGRr.',
          'BGGr.',
          'B.Y..',
          'PPPPP',
        ],
      },
    ],
  },
  {
    id: 'adventure-pup',
    slot: 'pet',
    theme: 'adventure',
    label: 'Trail pup',
    emoji: '🐕',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 14,
        palette: { D: '#B07A4A', d: '#8A5A32', k: '#1A1A1A', A: '$accent' },
        lines: ['...d..', 'd..DkD', '.d.ADk', '.DDDD.', '.d..d.'],
      },
    ],
  },

  // ── Background ────────────────────────────────────────────────────────
  {
    id: 'adventure-desert-dusk',
    slot: 'background',
    theme: 'adventure',
    label: 'Desert dusk',
    emoji: '🏜️',
    layers: [
      {
        row: 0,
        palette: { a: '#3C3450', b: '#4A3A55', c: '#5A4458', s: '#8A5E4E' },
        lines: [
          'aaaaaaaaaaaaaaaaaaaaaaaaaa',
          'bbbbbbbbbbbbbbbbbbbbbbbbbb',
          'ccccccccccccccccccccsscccc',
        ],
      },
      {
        row: 3,
        palette: { d: '#5E4A62', e: '#6C5166', f: '#7A576A', h: '#885D6B' },
        lines: [
          ...Array(4).fill('d'.repeat(26)),
          ...Array(4).fill('e'.repeat(26)),
          ...Array(4).fill('f'.repeat(26)),
          ...Array(3).fill('h'.repeat(26)),
        ],
      },
      {
        row: 14,
        palette: { m: '#4E3B40', n: '#5A4446' },
        lines: ['mm....................mmm.', 'mmm..................nmmmm', 'mmmm................nnmmmm', 'nmmmn..............nnnmmmm'],
      },
      {
        row: 18,
        palette: { g: '#6E5640', h: '#5E4836' },
        lines: ['gggggggggggggggggggggggggg', 'hhhhhhhhhhhhhhhhhhhhhhhhhh'],
      },
    ],
  },

  // ── Effect ────────────────────────────────────────────────────────────
  {
    id: 'adventure-drifting-leaves',
    slot: 'effect',
    theme: 'adventure',
    label: 'Drifting leaves',
    emoji: '🍃',
    anim: 'float',
    layers: [
      {
        row: 2,
        palette: { G: '#5FA052', g: '#3E7A36', O: '#D98A3A' },
        lines: [
          '..Gg......................',
          '..................O.......',
          '...................O......',
          '..........................',
          'O.........................',
          '.O........................',
          '......................gG..',
          '..........................',
          '..........................',
          '........................G.',
          '.......................g..',
        ],
      },
    ],
  },
]
