// Fixed ids the rest of the mod relies on: the starting look, and the look a
// role saved before the dressing room gets from its old `hat`.
import type { Hat, Look } from '../../types'

/** A bare critter: default color and eyes, every other slot empty. */
export const BASE_LOOK: Look = {
  body: 'basic-clay',
  eyes: 'basic-eyes-dot',
  mouth: 'none',
  face: 'none',
  hat: 'none',
  outfit: 'none',
  back: 'none',
  prop: 'none',
  pet: 'none',
  background: 'none',
  effect: 'none',
}

/** Each old hat as items: the hat itself and the extra it was drawn with. */
export const LEGACY_HAT: Record<Hat, Partial<Look>> = {
  pith: { hat: 'adventure-pith', outfit: 'adventure-binoculars' },
  hardhat: { hat: 'adventure-hardhat', prop: 'adventure-blueprint' },
  cap: { hat: 'adventure-trail-cap', back: 'adventure-backpack' },
  wig: { hat: 'basic-judge-wig' },
  deerstalker: { hat: 'adventure-deerstalker', prop: 'adventure-magnifier' },
  party: { hat: 'basic-party-hat' },
  wizard: { hat: 'fantasy-wizard-hat' },
  crown: { hat: 'fantasy-crown' },
  none: {},
}

export const lookFromHat = (hat: Hat): Look => ({ ...BASE_LOOK, ...LEGACY_HAT[hat] })
