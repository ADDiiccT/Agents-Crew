// The dressing room's shared constants and small guards: the editor's id, the slot tabs and their labels, themes, moods, caps and the `$` type.
// The room's atoms are declared in each file that reads or writes them (same ref, same default: the validator follows an atom only within one file).

import type { EngineInterface } from 'claude-code'
import type { Mood } from '../art'
import type { Slot, Theme, UnlockId } from '../wardrobe/canvas'
import type { TabId } from '../ui-art'

export type $ = EngineInterface

export const EDITOR = 'agent-crew-style'
export const EDITOR_TITLE = 'Agent Crew · Dressing room'

/** The slot tabs, in the order drawn. */
export const SLOT_TABS: Slot[] = ['hat', 'outfit', 'back', 'prop', 'face', 'mouth', 'eyes', 'body', 'pet', 'background', 'effect']
/** Each tab's short name (and the header's screens'). */
export const TAB_LABELS: Record<TabId, string> = {
  hat: 'Hat',
  outfit: 'Outfit',
  back: 'Back',
  prop: 'Prop',
  face: 'Face',
  mouth: 'Mouth',
  eyes: 'Eyes',
  body: 'Color',
  pet: 'Pet',
  background: 'Scene',
  effect: 'Effect',
  role: 'Role',
  goals: 'Goals',
  presets: 'Presets',
}
export const THEMES: Theme[] = ['adventure', 'fantasy', 'scifi', 'cozy', 'corporate', 'cyberpunk', 'medieval', 'military', 'japanese', 'space', 'basic']
export const NO_NONE: Slot[] = ['body', 'eyes']
export const MOODS: { value: Mood; label: string }[] = [
  { value: 'working', label: 'Working' },
  { value: 'waiting', label: 'Waiting' },
  // 'Finished', not 'Done': the pane's own Done button closes the room.
  { value: 'done', label: 'Finished' },
  { value: 'failed', label: 'Failed' },
]
export const PRESET_CAP = 60
/** How many earlier looks Undo keeps per role. */
export const UNDO_CAP = 30
export const HEX = /^#[0-9a-fA-F]{6}$/

/** A milestone's few words under a locked tile. */
export const SHORT_GOAL: Record<UnlockId, string> = {
  'explorer-10': '🏆 10 Explorers',
  'runs-25': '🏆 25 runs',
  'first-opus': '🏆 Opus run',
  'runs-100': '🏆 100 runs',
  'tokens-1m': '🏆 1M tokens',
  'crew-4': '🏆 4 at once',
  'night-owl': '🏆 Night owl',
  'all-roles': '🏆 All roles',
  'streak-7': '🏆 7-day streak',
  'squad-6': '🏆 6 at once',
  'flawless-20': '🏆 20 flawless',
  'max-effort': '🏆 Max effort',
  speedrun: '🏆 Under 30 s',
  'all-models': '🏆 3 models',
  'heavy-lifter': '🏆 1M in one',
  marathon: '🏆 30+ min run',
  'early-bird': '🏆 Early bird',
}

export const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every(x => typeof x === 'string')
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
export const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)
export const isSlot = (tab: string): tab is Slot => (SLOT_TABS as string[]).includes(tab)

/** A text progress bar, '████░░', `cells` wide. */
export function textBar(fraction: number, cells: number): string {
  const p = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0
  const full = Math.round(p * cells)

  return '█'.repeat(full) + '░'.repeat(cells - full)
}
