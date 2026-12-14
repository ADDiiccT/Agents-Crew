// Everyday & cozy wardrobe: comfy clothes, warm drinks, small pets.
// Canvas, landmarks and formats: see ./canvas.ts.

import type { Item } from './canvas'

export const ITEMS: Item[] = [
  // ---------- hats ----------
  {
    id: 'cozy-beanie',
    slot: 'hat',
    theme: 'cozy',
    label: 'Pom-pom beanie',
    emoji: '🧶',
    layers: [
      {
        x: 7,
        row: 3,
        palette: { w: '#F4EFE6', W: '#D6CFC2', A: '$accent', L: '$accentLight', d: '$accentDark' },
        lines: [
          '.....ww.....',
          '.....wW.....',
          '...AAAAAA...',
          '..ALAAAAAA..',
          '.AAAAAAAAAA.',
          '.dAdAdAdAdA.',
          '.dAdAdAdAdA.',
        ],
      },
    ],
  },
  {
    id: 'cozy-backwards-cap',
    slot: 'hat',
    theme: 'cozy',
    label: 'Backwards cap',
    emoji: '🧢',
    layers: [
      {
        x: 4,
        row: 6,
        palette: { C: '#D2453F', c: '#A8302B', b: '#8A2622', w: '#F4EFE6' },
        lines: [
          '......CCCCCC....',
          '.....CCCcCCCC...',
          '....CCCCcCCCCC..',
          'bbbbCCCcwwcCCC..',
        ],
      },
    ],
  },
  {
    id: 'cozy-headphones',
    slot: 'hat',
    theme: 'cozy',
    label: 'Headphones',
    emoji: '🎧',
    layers: [
      {
        x: 6,
        row: 5,
        palette: { B: '#3A3A44', g: '#5A5A66', A: '$accent', a: '$accentDark' },
        lines: [
          '....BgggBB....',
          '..BB......BB..',
          '.B..........B.',
          '.B..........B.',
          'aAA........AAa',
          'aAA........AAa',
          'aAA........AAa',
          '.a..........a.',
        ],
      },
    ],
  },
  {
    id: 'cozy-sun-hat',
    slot: 'hat',
    theme: 'cozy',
    label: 'Sun hat',
    emoji: '👒',
    layers: [
      {
        x: 4,
        row: 5,
        palette: { S: '#E8C97A', s: '#C9A65A', R: '#E07A8B', f: '#F7F0E0', y: '#F2C230' },
        lines: [
          '......SSSSSS......',
          '.....SSsSSSSS.....',
          '.....RRRRRfyf.....',
          'sSSSSSSSSSSfSSSSSs',
          's................s',
        ],
      },
    ],
  },
  {
    id: 'cozy-chef-hat',
    slot: 'hat',
    theme: 'cozy',
    label: 'Chef hat',
    emoji: '👨‍🍳',
    layers: [
      {
        x: 7,
        row: 1,
        palette: { W: '#FAF7F0', w: '#DCD6CA', B: '#E9E3D8' },
        lines: [
          '...WW.WWW...',
          '.WWWWWWWWWW.',
          'WWWwWWWWwWWW',
          'WWWWWWWWWWWW',
          '.WWwWWWWWwW.',
          '..WWwWWwWW..',
          '..WWwWWwWW..',
          '.BwBBwBBwBB.',
          '.BBBBBBBBBB.',
        ],
      },
    ],
  },

  // ---------- outfits ----------
  {
    id: 'cozy-hoodie',
    slot: 'outfit',
    theme: 'cozy',
    label: 'Hoodie',
    emoji: '🧥',
    layers: [
      {
        x: 6,
        row: 10,
        palette: { A: '$accent', a: '$accentDark', w: '#F4EFE6', L: '$accentLight' },
        lines: [
          '.a..........a.',
          '.a..........a.',
          '.a..........a.',
          '.AAAAwAAwAAAA.',
          '.aAAAwAAwAAAa.',
          '..AAaLLLLaAA..',
          '..aaaaaaaaaa..',
        ],
      },
    ],
  },
  {
    id: 'cozy-apron',
    slot: 'outfit',
    theme: 'cozy',
    label: 'Apron',
    emoji: '🥧',
    layers: [
      {
        x: 8,
        row: 13,
        palette: { G: '#F4EFE6', g: '#D6CFC2', R: '#D2453F', r: '#A8302B' },
        lines: [
          '..RGGGGR..',
          '...GGGG...',
          'rRRRRRRRRr',
          '.GGGrrGGG.',
          '..GGGGGG..',
        ],
      },
    ],
  },
  {
    id: 'cozy-scarf',
    slot: 'outfit',
    theme: 'cozy',
    label: 'Knit scarf',
    emoji: '🧣',
    layers: [
      {
        x: 7,
        row: 12,
        palette: { A: '$accent', a: '$accentDark', L: '$accentLight' },
        lines: [
          '.AA......AA.',
          '.AALAALAALA.',
          '.aaaaaAAaaa.',
          '......AA....',
          '......LL....',
          '......AA....',
          '......a.a...',
        ],
      },
    ],
  },
  {
    id: 'cozy-crew-sweater',
    slot: 'outfit',
    theme: 'cozy',
    label: 'Crew sweater',
    emoji: '🌈',
    unlock: 'all-roles',
    layers: [
      {
        x: 7,
        row: 13,
        palette: {
          R: '#E0605A',
          O: '#F0A050',
          Y: '#F2D04A',
          G: '#6CBF7A',
          B: '#5B8FD9',
          P: '#9A6CD0',
          s: '#FFF6C8',
          S: '#E5B83A',
        },
        lines: [
          'RRRRRRRRRRRR',
          'OOOOOSOOOOOO',
          '.YYYSsSYYYY.',
          '.GGGGSGGGGG.',
          '.BBBBPBBBBB.',
        ],
      },
    ],
  },

  // ---------- back ----------
  {
    id: 'cozy-backpack',
    slot: 'back',
    theme: 'cozy',
    label: 'School backpack',
    emoji: '🎒',
    layers: [
      {
        x: 7,
        row: 6,
        palette: { A: '$accent', a: '$accentDark', h: '#3A3A44', y: '#F2C230' },
        lines: [
          '....hhhh....',
          '...h....h...',
          '.AAAAAAAAAA.',
          'aAAAAAAAAAAa',
          'aAAAAAAAAAAa',
          'yAAAAAAAAAAy',
          'aAAAAAAAAAAa',
          'aAAAAAAAAAAa',
          'aAAAAAAAAAAa',
          'aAAAAAAAAAAa',
          'aAAAAAAAAAAa',
        ],
      },
    ],
  },
  {
    id: 'cozy-guitar',
    slot: 'back',
    theme: 'cozy',
    label: 'Guitar',
    emoji: '🎸',
    layers: [
      {
        x: 4,
        row: 2,
        palette: { N: '#5A3A22', p: '#D8D8D8', G: '#C8803E', g: '#8A5428', o: '#3A2414' },
        lines: [
          'pNN.............',
          '.NNp............',
          'p..N............',
          '....N...........',
          '.....N..........',
          '......N.........',
          '.......N........',
          '........N.......',
          '.........N......',
          '..........N.....',
          '...........N.......',
          '............NGG....',
          '............GGGG...',
          '.............GGGGG.',
          '............GGGoGGg',
          '............GGGGGGg',
          '.............gGGgg.',
        ],
      },
    ],
  },

  // ---------- props ----------
  {
    id: 'cozy-mug',
    slot: 'prop',
    theme: 'cozy',
    label: 'Coffee mug',
    emoji: '☕',
    anim: 'float',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { s: '#E8E2D8', A: '$accent', a: '$accentDark', L: '$accentLight', c: '#5A3A22' },
        lines: [
          '.s..s',
          '..s.s',
          '.s.s.',
          'AccA.',
          'ALAAa',
          'AAAAa',
          'aaaa.',
        ],
      },
    ],
  },
  {
    id: 'cozy-laptop',
    slot: 'prop',
    theme: 'cozy',
    label: 'Laptop',
    emoji: '💻',
    layers: [
      {
        x: 19,
        row: 8,
        palette: { F: '#4A4E57', s: '#9FD3E6', c: '#4C93B0', b: '#B8BCC4', d: '$accent' },
        lines: [
          '.FFFFFF',
          '.FsssF',
          '.FccsF',
          '.FscsF',
          '.FFFFF',
          'bbbbbbb',
          '.ddddd.',
        ],
      },
    ],
  },
  {
    id: 'cozy-book',
    slot: 'prop',
    theme: 'cozy',
    label: 'Storybook',
    emoji: '📖',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { W: '#F7F1E3', t: '#D6CFC2', a: '$accentDark', A: '$accent', y: '#F2C230' },
        lines: [
          'aAAAA.',
          'aAAAAW',
          'ayyyAt',
          'aAAAAW',
          'aAyAAt',
          'aAAAAW',
          'aaaaa.',
        ],
      },
    ],
  },
  {
    id: 'cozy-ice-cream',
    slot: 'prop',
    theme: 'cozy',
    label: 'Ice cream',
    emoji: '🍦',
    layers: [
      {
        x: 20,
        row: 8,
        palette: { r: '#D0342C', P: '#F2A3B8', p: '#D97F99', w: '#FCE4EC', C: '#D9A55B', c: '#A87A3A' },
        lines: [
          '..r.',
          '.wP.',
          'PwPP',
          'PPPp',
          'pPpp',
          'CcCc',
          'cCcC',
          '.Cc.',
        ],
      },
    ],
  },
  {
    id: 'cozy-plant',
    slot: 'prop',
    theme: 'cozy',
    label: 'Potted plant',
    emoji: '🪴',
    anim: 'sway',
    layers: [
      {
        x: 19,
        row: 7,
        palette: { L: '#6BB062', l: '#3E7A3E', T: '#C8693E', t: '#9C4A2A' },
        lines: [
          '..L.L',
          '.LLlLL',
          'LLlLl.',
          '..lL..',
          'TTTTT',
          '.TTt.',
          '.TTt.',
          '.ttt.',
        ],
      },
    ],
  },

  // ---------- face ----------
  {
    id: 'cozy-round-glasses',
    slot: 'face',
    theme: 'cozy',
    label: 'Round glasses',
    emoji: '👓',
    layers: [
      {
        x: 8,
        row: 10,
        palette: { F: '#7A4E32', g: '#F4EFE6' },
        lines: [
          '.FFF..FFF.',
          'Fg..FFg..F',
          'F...FF...F',
          '.FFF..FFF.',
        ],
      },
    ],
  },
  {
    id: 'cozy-blush',
    slot: 'face',
    theme: 'cozy',
    label: 'Rosy blush',
    emoji: '😊',
    layers: [
      {
        x: 8,
        row: 11,
        palette: { f: '#A8553A', P: '#F2A0A0' },
        lines: [
          'f........f',
          'PP......PP',
        ],
      },
    ],
  },

  // ---------- pets ----------
  {
    id: 'cozy-cat',
    slot: 'pet',
    theme: 'cozy',
    label: 'Kitty',
    emoji: '🐱',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 12,
        palette: { K: '#7D7A86', k: '#5E5B66', p: '#F2A0A0', e: '#2B1D17', w: '#E8E4EE' },
        lines: [
          'K...K.',
          'KKKKK.',
          'KeKeK.',
          '.KpK..',
          '.kKKk.',
          'KKKKK.K',
          'KKKKKK.',
          'w.w.w..',
        ],
      },
    ],
  },
  {
    id: 'cozy-owl',
    slot: 'pet',
    theme: 'cozy',
    label: 'Night owl',
    emoji: '🦉',
    unlock: 'night-owl',
    anim: 'hop',
    layers: [
      // a little crescent moon and a star over it
      {
        x: 0,
        row: 7,
        palette: { m: '#F4E08A', s: '#FFF6C8' },
        lines: [
          '.mm..s',
          'm.....',
          '.mm...',
        ],
      },
      {
        x: 0,
        row: 12,
        palette: { B: '#7A5A44', b: '#5A4030', Y: '#F2C230', P: '#2B1D17', k: '#E8892E', W: '#E3CFA8', w: '#C4AC82', f: '#E8892E' },
        lines: [
          'b....b',
          'BBBBBB',
          'YPBBPY',
          'YYkkYY',
          'bWWWWb',
          'BWwwWB',
          '.f..f.',
        ],
      },
    ],
  },

  // ---------- background ----------
  {
    id: 'cozy-room',
    slot: 'background',
    theme: 'cozy',
    label: 'Cozy room',
    emoji: '🏠',
    layers: [
      // window with warm glow, top left
      {
        x: 0,
        row: 1,
        palette: { F: '#6B5444', g: '#C9A472', G: '#B08E60' },
        lines: [
          '.FFFFFF',
          '.FgFgGF',
          '.FgFgGF',
          '.FFFFFF',
          '.FGFGGF',
          '.FFFFFF',
        ],
      },
      // hanging lamp, top right
      {
        x: 21,
        row: 0,
        palette: { c: '#5A4A40', L: '#B07A4A', y: '#E8C27A' },
        lines: [
          '..c..',
          '..c..',
          '.LLL.',
          'LLLLL',
          '.yyy.',
        ],
      },
      // wooden floor
      {
        x: 0,
        row: 18,
        palette: { W: '#7A5A42', w: '#6A4C36', d: '#5A3F2C' },
        lines: [
          'WWWWWWWWWWWWWWWWWWWWWWWWWW',
          'wwwwdwwwwwwwwdwwwwwwwwdwww',
        ],
      },
    ],
  },

  // ---------- effect ----------
  {
    id: 'cozy-music-notes',
    slot: 'effect',
    theme: 'cozy',
    label: 'Happy tunes',
    emoji: '🎵',
    anim: 'float',
    layers: [
      {
        x: 2,
        row: 2,
        palette: { N: '$accentLight' },
        lines: [
          '..NN',
          '..N.',
          '..N.',
          'NNN.',
          'NN..',
        ],
      },
      {
        x: 18,
        row: 0,
        palette: { N: '$accentLight', H: '#E87A9A' },
        lines: [
          'H.H....',
          'HHH....',
          '.H.....',
          '.......',
          '.......',
          '.......',
          '......NN',
          '......N.',
          '.....NN.',
        ],
      },
    ],
  },
]
