// The look pack: legendary back pieces, new eye styles, a legendary body
// color and four little pets. Canvas coordinates (see canvas.ts): eyes at
// x 10 and x 15, rows 11-12; pets on the left, x 0-5, feet on row 18; back
// pieces are drawn behind the body, so only what sticks out around it shows.
import type { Item, Px, Tier } from './canvas'

const EYE = '#2B1D17'

// Eye lines start at x 8 (the head's left edge) and span the head, x 8-17.
const at = (row: number, lines: string[], palette: Record<string, string>): Px => ({ x: 8, row, lines, palette })

// Mirror a left half across the canvas: left + gap + the left reversed.
const mirror = (left: string, gap: number): string => left + '.'.repeat(gap) + [...left].reverse().join('')

const PHOENIX_LEFT = [
  'W........',
  'YW.......',
  'YYW......',
  'OYYYW....',
  'OOYYYW...',
  'ROOOYYW..',
  'RROOOOYY.',
  'R.RROOOOY',
  '..R.RROOO',
  '....R.RRO',
  '.......RR',
]

const HEART = { P: '#F0607E', p: '#FFB3C3' }
const CAT = { G: '#B7D94A', E: EYE }
const STAR = { Y: '#FFD23F', W: '#FFFBE0' }
const PRISM = { C: '#4FD8E8', M: '#E25BD8', Y: '#FFD23F', W: '#FFFFFF' }

export const ITEMS: Item[] = [
  // ── Back ────────────────────────────────────────────────────────────────
  {
    id: 'back-phoenix-wings',
    slot: 'back',
    theme: 'fantasy',
    label: 'Phoenix wings',
    emoji: '🔥',
    unlock: 'streak-7',
    anim: 'flicker',
    layers: [
      {
        // starts on row 4 so the right wing tip stays clear of the status badge
        x: 0,
        row: 4,
        palette: { W: '#FFF6C2', Y: '#FFD23F', O: '#FF8A1F', R: '#E0402A' },
        lines: PHOENIX_LEFT.map(l => mirror(l, 8)),
      },
    ],
  },
  {
    id: 'back-crew-banner',
    slot: 'back',
    theme: 'adventure',
    label: 'Crew banner',
    emoji: '🚩',
    unlock: 'squad-6',
    anim: 'sway',
    layers: [
      {
        // on the left, flying away from the pole: the top-right corner is the status badge's
        x: 0,
        row: 0,
        palette: { W: '#FFFBE0', P: '#E5B83A', p: '#A8761E', G: '#FFD23F', A: '$accent', a: '$accentDark', S: '#FFFFFF' },
        lines: [
          '.......W..',
          'GGGGGGGP..',
          'GAAAAAAP..',
          'GSASASAP..',
          'GAAAAAAP..',
          'GSASASAP..',
          'GAAAAAAP..',
          'GaGaGaGP..',
          '.G.G.G.p..',
          '.......P..',
          '.......p..',
          '.......P..',
          '.......p..',
          '.......P..',
          '.......p..',
          '.......P..',
          '.......p..',
        ],
      },
    ],
  },

  // ── Eyes ────────────────────────────────────────────────────────────────
  {
    id: 'eyes-heart',
    slot: 'eyes',
    theme: 'cozy',
    label: 'Heart eyes',
    emoji: '😍',
    layers: [],
    moods: {
      open: [at(10, ['.P.P..P.P.', '.PPP..PPP.', '..P....P..'], HEART)],
      happy: [at(10, ['.PpP..PpP.', '.PPP..PPP.', '..P....P..'], HEART)],
      flat: [at(12, ['.PPP..PPP.'], HEART)],
    },
  },
  {
    id: 'eyes-cat',
    slot: 'eyes',
    theme: 'cozy',
    label: 'Cat eyes',
    emoji: '🐈',
    layers: [],
    moods: {
      open: [at(11, ['.GEG..GEG.', '.GEG..GEG.'], CAT)],
      happy: [at(11, ['.EE....EE.', 'E..E..E..E'], CAT)],
      flat: [at(12, ['.GEG..GEG.'], CAT)],
    },
  },
  {
    id: 'eyes-star',
    slot: 'eyes',
    theme: 'fantasy',
    label: 'Star eyes',
    emoji: '🤩',
    layers: [],
    moods: {
      open: [at(10, ['..Y....Y..', '.YWY..YWY.', '..Y....Y..'], STAR)],
      happy: [at(10, ['..W....W..', '.YY....YY.', 'Y..Y..Y..Y'], STAR)],
      flat: [at(12, ['.YWY..YWY.'], STAR)],
    },
  },
  {
    id: 'eyes-prism',
    slot: 'eyes',
    theme: 'scifi',
    label: 'Prism eyes',
    emoji: '🌈',
    unlock: 'all-models',
    anim: 'pulse',
    layers: [],
    moods: {
      open: [at(10, ['.CW....CW.', '.MM....MM.', '.YY....YY.'], PRISM)],
      happy: [at(10, ['..W....W..', '.CM....CM.', 'C..Y..C..Y'], PRISM)],
      flat: [at(12, ['.CMY..CMY.'], PRISM)],
    },
  },

  // ── Color ───────────────────────────────────────────────────────────────
  {
    id: 'color-nebula',
    slot: 'body',
    theme: 'scifi',
    label: 'Nebula',
    emoji: '🌌',
    unlock: 'heavy-lifter',
    layers: [],
    tint: { body: '#7A55E0', shade: '#5233B0', sheen: '#F2C4FF' },
  },

  // ── Pets ────────────────────────────────────────────────────────────────
  {
    id: 'pet-hamster',
    slot: 'pet',
    theme: 'cozy',
    label: 'Hamster',
    emoji: '🐹',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 13,
        palette: { H: '#E8A85C', h: '#C9853A', w: '#FFF1DA', k: EYE, p: '#F2A0A8' },
        lines: ['hH.Hh', 'HHHHH', 'HkHkH', 'wwpww', 'hwwwh', '.p.p.'],
      },
    ],
  },
  {
    id: 'pet-frog',
    slot: 'pet',
    theme: 'adventure',
    label: 'Frog',
    emoji: '🐸',
    anim: 'hop',
    layers: [
      {
        x: 0,
        row: 13,
        palette: { G: '#6CC24A', g: '#4A9A32', W: '#FFFFFF', k: EYE, y: '#E3EFA0', r: '#2F6B22' },
        lines: ['GG..GG', 'WkGGkW', 'GGGGGG', 'gGrrGg', 'gyyyyg', 'gg..gg'],
      },
    ],
  },
  {
    id: 'pet-penguin',
    slot: 'pet',
    theme: 'cozy',
    label: 'Penguin',
    emoji: '🐧',
    layers: [
      {
        x: 0,
        row: 12,
        palette: { K: '#2E3440', W: '#EEF1F4', w: '#C9D0D8', k: EYE, O: '#F2A03A' },
        lines: ['.KKK.', 'KWKWK', 'KKOKK', 'KWWWK', 'KWWWK', '.wWw.', 'O...O'],
      },
    ],
  },
  {
    id: 'pet-snail',
    slot: 'pet',
    theme: 'adventure',
    label: 'Snail',
    emoji: '🐌',
    layers: [
      {
        x: 0,
        row: 13,
        palette: { S: '#E0954E', s: '#7A4524', B: '#D9C489', b: '#B39C62', k: EYE },
        lines: ['...k.k', '.SS.bb', 'SssSBB', 'SsSSBB', 'SSsSBb', 'bBBBBb'],
      },
    ],
  },
]

/** This pack's rare and epic items (unlisted = common; items with `unlock` are legendary). */
export const TIERS: Readonly<Record<string, Tier>> = {
  'eyes-star': 'rare',
}
