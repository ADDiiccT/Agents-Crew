// The shared canvas every wardrobe item is drawn on, and the item format.
//
// The canvas is 26 columns by 20 rows. The critter's body stands in the
// middle: columns 5-20, rows 2-18 (BODY below). Room around it:
//   - columns 0-4 on the left, rows 12-18: a pet standing on the ground (row 18 is its feet)
//   - columns 21-25 on the right: a prop held in the right hand sticks out here
//   - rows 0-1 above: tall hats, effects
//   - row 19: the ground (backgrounds may draw a floor or shadow here)
//
// Landmarks (canvas coordinates, x = column, y = row):
//   head        x 8-17,  y 9-12   (top of head is y 9: hats sit on y 8 and above, brims may overlap y 9)
//   eyes        x 10 and x 15, y 11-12
//   mouth area  x 11-14, y 12 (one row under the eyes' bottom; keep it to 1 row)
//   arms        y 13-14, left hand x 6, right hand x 19 (row 14 is the darker underside)
//   torso       x 8-17,  y 13-16
//   legs        x 8,10 and x 15,17, y 17-18
//   back        behind the body: x 7-18, y 9-17 (drawn BEFORE the body, so only edges peek out)
//
// Every Px line is a string; '.' is transparent and any other character is
// looked up in `palette`. Lines may be shorter than the canvas: `x` is the
// column the first character lands on (default 0). Anything off the canvas is
// clipped.
//
// Palette values are '#RRGGBB' colors or these tokens, filled in per agent:
//   '$accent'      the role's accent color          '$accentDark' a darker shade of it
//   '$body'        the critter's body color         '$bodyDark'   its shade
//   '$accentLight' a lighter shade of the accent
//
// Theme files only ever `import type` from here, so they load anywhere.

export const W = 26
export const H = 20
/** Where the original 16×17 critter's top-left lands on this canvas. */
export const OX = 5
export const OY = 2

export type Px = { x?: number; row: number; lines: string[]; palette: Record<string, string> }

export type Slot =
  | 'body' // body color (an item with `tint`, no layers)
  | 'eyes' // eye style (an item with `moods`)
  | 'mouth'
  | 'face' // glasses, beard, visor, blush …
  | 'hat'
  | 'outfit' // drawn over the body: vest, armor, robe, hoodie
  | 'back' // drawn behind the body: cape, jetpack, backpack, wings
  | 'prop' // held in the right hand, drawn in front of everything but effects
  | 'pet' // a small companion on the left, on the ground
  | 'background' // behind everything
  | 'effect' // in front of everything: sparkles, aura, glow

export const SLOTS: Slot[] = ['body', 'eyes', 'mouth', 'face', 'hat', 'outfit', 'back', 'prop', 'pet', 'background', 'effect']

/** Draw order, back to front. Eyes, mouth and face are drawn between outfit and hat. */
export const DRAW_ORDER: Slot[] = ['background', 'back', 'pet', 'body', 'outfit', 'eyes', 'mouth', 'face', 'hat', 'prop', 'effect']

export type Theme = 'basic' | 'adventure' | 'fantasy' | 'scifi' | 'cozy'
  // Theme packs, third wave
  | 'corporate' | 'cyberpunk' | 'medieval' | 'military' | 'japanese' | 'space'

/** CSS animation an item may carry; the engine maps each to a subtle keyframe, off under reduced motion. */
export type Anim = 'flicker' | 'sway' | 'hop' | 'twinkle' | 'float' | 'pulse' | 'spin'

/** Milestones that unlock rare items. Each theme uses its own two. */
export type UnlockId =
  | 'explorer-10' // 10 Explorer agents finished                  (adventure)
  | 'runs-25' // 25 agents finished in all                         (adventure)
  | 'first-opus' // an agent on an Opus model finished             (fantasy)
  | 'runs-100' // 100 agents finished in all                       (fantasy)
  | 'tokens-1m' // 1,000,000 tokens used by agents in all          (scifi)
  | 'crew-4' // 4 agents working at the same time                   (scifi)
  | 'night-owl' // an agent finished between midnight and 5 am     (cozy)
  | 'all-roles' // an agent of each built-in role finished         (cozy)
  // Second wave: one legendary each, across the packs.
  | 'streak-7' // agents finished on 7 days in a row                (back)
  | 'squad-6' // 6 agents working at the same time                  (back)
  | 'flawless-20' // 20 agents in a row finished without a failure  (face)
  | 'max-effort' // an agent ran at max effort                      (face)
  | 'speedrun' // an agent completed in under 30 seconds            (mouth)
  | 'all-models' // agents finished on Haiku, Sonnet and Opus       (eyes)
  | 'heavy-lifter' // one agent used 1,000,000 tokens               (color)
  | 'marathon' // one agent ran for over 30 minutes                 (effect)
  | 'early-bird' // an agent finished between 5 and 7 am            (scene)

export type Item = {
  /** Unique across all themes: '<theme>-<name>', kebab-case, e.g. 'fantasy-wizard-hat'. */
  id: string
  slot: Slot
  theme: Theme
  /** Short, e.g. 'Wizard hat'. */
  label: string
  /** One emoji: the tile in the terminal, and the card's critter there. */
  emoji: string
  /** Drawn in order. Empty for body colors and eye styles. */
  layers: Px[]
  /** Optional subtle motion for the whole item. */
  anim?: Anim
  /** Rare items only: the milestone that unlocks them. */
  unlock?: UnlockId
  /**
   * Body colors only: the body's main and shade colors. `sheen` (optional, for
   * showy colors) is a highlight: the engine adds a few soft patches and
   * twinkling glints of it on the body (still under reduced motion).
   */
  tint?: { body: string; shade: string; sheen?: string }
  /** Eye styles only: the eyes for each mood (open while working or waiting). */
  moods?: { open: Px[]; happy: Px[]; flat: Px[] }
}

/** The bare critter on this canvas, for previews and as the engine's base layer. */
export const BODY: Px = {
  x: OX,
  row: OY + 7,
  palette: { O: '$body', D: '$bodyDark' },
  lines: [
    '...OOOOOOOOOO...',
    '...OOOOOOOOOO...',
    '...OOOOOOOOOO...',
    '...OOOOOOOOOO...',
    '.OOOOOOOOOOOOOO.',
    '.DOOOOOOOOOOOOD.',
    '...OOOOOOOOOO...',
    '...DDDDDDDDDD...',
    '...O.O....O.O...',
    '...D.D....D.D...',
  ],
}

/**
 * How hard an item is to get. Common items are free; rare and epic ones unlock
 * per role at that role's level (see LEVEL_FOR_TIER in hooks/xp.ts); legendary
 * ones are the milestone items (those with `unlock`).
 */
export type Tier = 'common' | 'rare' | 'epic' | 'legendary'
