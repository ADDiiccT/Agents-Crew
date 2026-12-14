// Face and mouth pack: new mouths (rows 13-14, under the eyes, like basic.ts)
// and face items that frame the eyes without covering them. Eyes sit at x 10
// and x 15, rows 11-12; happy eyes also use x 9/11 and x 14/16 on row 12, flat
// eyes x 9-10 and x 15-16 on row 12, so every face item leaves x 9-11 and
// x 14-16 on rows 11-12 clear.
import type { Item, Tier } from './canvas'

const INK = '#2B1D17'
const M = { M: INK, W: '#FFFFFF' }

const mouth = (id: string, theme: Item['theme'], label: string, emoji: string, x: number, lines: string[], palette: Record<string, string> = M): Item => ({
  id: `mouth-${id}`,
  slot: 'mouth',
  theme,
  label,
  emoji,
  layers: [{ x, row: 13, palette, lines }],
})

// Gold for the champion's mask and the speedrun grill.
const GOLD = { G: '#F5C842', g: '#C8901E', w: '#FFF4BF' }

export const ITEMS: Item[] = [
  // ── Mouths: common ──────────────────────────────────────────────────────
  mouth('smirk', 'basic', 'Smirk', '😏', 11, ['..M.', 'MM..']),
  mouth('pout', 'basic', 'Pout', '😗', 11, ['.MM.', 'M..M']),
  mouth('buck-teeth', 'basic', 'Buck teeth', '🐰', 11, ['.MM.', '.WW.']),
  mouth('blep', 'cozy', 'Blep', '😛', 11, ['.MM.', '.T..'], { M: INK, T: '#E8698A' }),

  // ── Mouths: rare ────────────────────────────────────────────────────────
  mouth('bubblegum', 'cozy', 'Bubblegum', '🫧', 11, ['.PP.', 'PwPP', '.PP.'], { P: '#F48FB8', w: '#FFE3EE' }),
  mouth('led-grille', 'scifi', 'LED grille', '📟', 10, ['SSSSSS', 'SCSCSC'], { S: '#7D8796', C: '#4FE3F0' }),

  // ── Mouth: legendary (an agent finished in under 30 seconds) ────────────
  {
    id: 'mouth-lightning-grill',
    slot: 'mouth',
    theme: 'scifi',
    label: 'Lightning grill',
    emoji: '⚡',
    anim: 'pulse',
    unlock: 'speedrun',
    layers: [
      // gold teeth in a dark grin, so the gold reads on any body color (the corners
      // sit on row 14, so they don't run into the eyes above)
      { x: 10, row: 13, palette: { M: INK, ...GOLD }, lines: ['.MMMM.', 'MGwGGM', '.MMMM.'] },
      // a little bolt beside the cheek, clear of props on the right
      { x: 5, row: 8, palette: { Y: '#FFE14D', y: '#F0A500' }, lines: ['..Y', '.Y.', 'YYy', '.y.', 'y..'] },
    ],
  },

  // ── Face: rare ──────────────────────────────────────────────────────────
  {
    id: 'face-whiskers',
    slot: 'face',
    theme: 'cozy',
    label: 'Whiskers',
    emoji: '🐱',
    layers: [
      {
        x: 5,
        row: 12,
        palette: { K: '#4A2E22' },
        lines: ['KK............KK', '..KK........KK..', 'KK............KK'],
      },
    ],
  },
  {
    id: 'face-monocle',
    slot: 'face',
    theme: 'fantasy',
    label: 'Monocle',
    emoji: '🧐',
    layers: [
      {
        x: 13,
        row: 10,
        palette: { G: '#E0B23C', g: '#A87A1E' },
        lines: ['.GGG.', 'G...G', 'G...G', '..ggG', '....g', '....g'],
      },
    ],
  },

  // ── Face: legendary ─────────────────────────────────────────────────────
  {
    // 20 agents in a row without a failure.
    id: 'face-champion-mask',
    slot: 'face',
    theme: 'adventure',
    label: "Champion's mask",
    emoji: '🏆',
    anim: 'twinkle',
    unlock: 'flawless-20',
    layers: [
      {
        // a gold domino mask (eye holes clear of every eye style) in a green laurel
        x: 4,
        row: 8,
        palette: { ...GOLD, L: '#7BC24E', l: '#3E8A3A', Y: '#F5C842' },
        lines: [
          '.lL......',
          'LL.gGGGwG',
          '.lLgG...G',
          'LL.gG...G',
          '.lLg....g',
          '.YY......',
        ].map(half => half + [...half].reverse().join('')),
      },
    ],
  },
  {
    // An agent ran at max effort.
    id: 'face-flame-paint',
    slot: 'face',
    theme: 'fantasy',
    label: 'Flame war paint',
    emoji: '🔥',
    anim: 'flicker',
    unlock: 'max-effort',
    layers: [
      {
        x: 6,
        row: 7,
        palette: { Y: '#FFE14D', O: '#FF8A1F', R: '#D8261C' },
        lines: [
          '.Y..........Y.',
          'YO..........OY',
          'OR....YY....RO',
          '.R....OO....R.',
          '.R..........R.',
          '..............',
          '..RR......RR..',
        ],
      },
    ],
  },
]

/** This pack's rare and epic items (unlisted = common; items with `unlock` are legendary). */
export const TIERS: Readonly<Record<string, Tier>> = {
  'mouth-bubblegum': 'rare',
  'mouth-led-grille': 'rare',
  'face-whiskers': 'rare',
  'face-monocle': 'rare',
}
