// The 'basic' theme: body colors, eye styles, mouths, blush and the two
// legacy hats that belong to no other theme. Canvas coordinates (see canvas.ts):
// eyes at x 10 and x 15, rows 11-12; mouths just under them, rows 13-14.
import type { Item, Px } from './canvas'

const EYE = '#2B1D17'
const E = { E: EYE }

const body = (name: string, label: string, emoji: string, main: string, shade: string): Item => ({
  id: `basic-${name}`,
  slot: 'body',
  theme: 'basic',
  label,
  emoji,
  layers: [],
  tint: { body: main, shade },
})

// Eye lines start at x 8 (the head's left edge) and span the head, x 8-17.
const at = (row: number, lines: string[], palette: Record<string, string> = E): Px => ({ x: 8, row, lines, palette })

const DOT_OPEN = [at(11, ['..E....E..', '..E....E..'])]
const DOT_HAPPY = [at(11, ['..E....E..', '.E.E..E.E.'])]
const DOT_FLAT = [at(12, ['.EE....EE.'])]
const ARCHES = [at(11, ['.EE....EE.', 'E..E..E..E'])]
const LIDS = [at(11, ['.DD....DD.', '.EE....EE.'], { E: EYE, D: '$bodyDark' })]

const eyes = (name: string, label: string, emoji: string, moods: Item['moods']): Item => ({
  id: `basic-eyes-${name}`,
  slot: 'eyes',
  theme: 'basic',
  label,
  emoji,
  layers: [],
  moods,
})

const M = { M: EYE, T: '#E8698A', W: '#FFFFFF' }
const mouth = (name: string, label: string, emoji: string, x: number, lines: string[]): Item => ({
  id: `basic-${name}`,
  slot: 'mouth',
  theme: 'basic',
  label,
  emoji,
  layers: [{ x, row: 13, palette: M, lines }],
})

export const ITEMS: Item[] = [
  body('clay', 'Clay', '🟧', '#D97757', '#B85F42'),
  body('sand', 'Sand', '🟨', '#E3C08D', '#C29E6A'),
  body('mint', 'Mint', '🟩', '#7CC6A4', '#559E7E'),
  body('sky', 'Sky', '🟦', '#7FB2E5', '#5689BE'),
  body('lilac', 'Lilac', '🟪', '#B39DDB', '#8C74B8'),
  body('rose', 'Rose', '🌸', '#EE9AAE', '#C9738A'),
  body('charcoal', 'Charcoal', '⬛', '#5B5F66', '#3E4147'),
  body('snow', 'Snow', '⬜', '#EEF0F2', '#C4C9CF'),
  body('gold', 'Gold', '🟡', '#E9B949', '#C1922A'),
  body('ocean', 'Ocean', '🌊', '#3F8FA6', '#2B6A7D'),

  eyes('dot', 'Dot eyes', '👀', { open: DOT_OPEN, happy: DOT_HAPPY, flat: DOT_FLAT }),
  eyes('round', 'Round eyes', '🔵', { open: [at(11, ['.EE....EE.', '.EE....EE.'])], happy: ARCHES, flat: DOT_FLAT }),
  eyes('sleepy', 'Sleepy eyes', '😪', { open: LIDS, happy: DOT_HAPPY, flat: LIDS }),
  eyes('sparkle', 'Sparkly eyes', '✨', {
    open: [at(11, ['.WE....WE.', '.EE....EE.'], { E: EYE, W: '#FFFFFF' })],
    happy: ARCHES,
    flat: DOT_FLAT,
  }),
  eyes('wide', 'Wide eyes', '😳', {
    open: [at(10, ['.WW....WW.', '.WE....EW.', '.EE....EE.'], { E: EYE, W: '#FFFFFF' })],
    happy: ARCHES,
    flat: [at(11, ['.WW....WW.', '.EE....EE.'], { E: EYE, W: '#FFFFFF' })],
  }),
  eyes('wink', 'Wink', '😉', {
    open: [at(11, ['..E.......', '..E....EE.'])],
    happy: [at(11, ['..E.......', '.E.E...EE.'])],
    flat: DOT_FLAT,
  }),

  mouth('smile', 'Smile', '🙂', 11, ['M..M', '.MM.']),
  mouth('grin', 'Grin', '😁', 11, ['MWWM', '.MM.']),
  mouth('mouth-o', 'Little "o"', '😮', 12, ['MM', 'MM']),
  mouth('tongue', 'Tongue out', '😛', 11, ['MMMM', '.TT.']),
  mouth('fang', 'Fang', '😼', 11, ['MMMM', '.W..']),

  {
    id: 'basic-blush',
    slot: 'face',
    theme: 'basic',
    label: 'Blush',
    emoji: '😊',
    layers: [{ x: 9, row: 13, palette: { P: '#F2A0A8' }, lines: ['P......P'] }],
  },

  // Ported from the original 16×17 critter: x + 5, y + 2.
  {
    id: 'basic-judge-wig',
    slot: 'hat',
    theme: 'basic',
    label: "Judge's wig",
    emoji: '⚖️',
    layers: [
      {
        x: 5,
        row: 5,
        palette: { W: '#F4F1E8', w: '#CFC8B6' },
        lines: [
          '.....WWWWWW.....',
          '....WwWWWWwW....',
          '...WWWWWWWWWW...',
          '...WwWWWWWWwW...',
          '..WW........WW..',
          '..Ww........wW..',
          '..WW........WW..',
          '..Ww........wW..',
        ],
      },
    ],
  },
  {
    id: 'basic-party-hat',
    slot: 'hat',
    theme: 'basic',
    label: 'Party hat',
    emoji: '🎉',
    layers: [
      {
        x: 5,
        row: 2,
        palette: { P: '#E84C8B', p: '#F7D046', w: '#FFFFFF' },
        lines: [
          '.......w........',
          '.......P........',
          '......PpP.......',
          '......PPP.......',
          '.....pPpPp......',
          '.....PPPPP......',
          '....pPpPpPp.....',
        ],
      },
    ],
  },
]
