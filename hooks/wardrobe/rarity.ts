// Each item's tier, by id. Items with an `unlock` milestone are 'legendary'
// whatever this says; items not listed are 'common'.
import type { Tier } from './canvas'
import { TIERS as faceTiers } from './face-pack'
import { TIERS as lookTiers } from './look-pack'
import { TIERS as sceneTiers } from './scene-pack'
import { TIERS as corporateTiers } from './corporate'
import { TIERS as cyberpunkTiers } from './cyberpunk'
import { TIERS as medievalTiers } from './medieval'
import { TIERS as militaryTiers } from './military'
import { TIERS as japaneseTiers } from './japanese'
import { TIERS as spaceTiers } from './space'

const BASE_TIERS: Readonly<Record<string, Tier>> = {
  // Basics: a few flashy body colors, eyes and mouths
  'basic-eyes-sparkle': 'epic',
  'basic-gold': 'epic',
  'basic-eyes-wink': 'rare',
  'basic-fang': 'rare',
  'basic-ocean': 'rare',
  // Adventure: goggles and a fedora are the showy bits
  'adventure-parrot': 'epic',
  'adventure-utility-belt': 'epic',
  'adventure-bedroll': 'rare',
  'adventure-map': 'rare',
  'adventure-fedora': 'rare',
  'adventure-goggles': 'rare',
  // Fantasy: wings, armor, robes and glowing staffs
  'fantasy-dragon-wings': 'epic',
  'fantasy-knight-helmet': 'epic',
  'fantasy-magic-staff': 'epic',
  'fantasy-wizard-robe': 'epic',
  'fantasy-breastplate': 'rare',
  'fantasy-elf-hood': 'rare',
  'fantasy-shield': 'rare',
  'fantasy-viking-helm': 'rare',
  'fantasy-witch-hat': 'rare',
  'fantasy-wizard-beard': 'rare',
  // Sci-fi: jetpack, armor, suits and plasma blades
  'scifi-cyber-armor': 'epic',
  'scifi-jetpack': 'epic',
  'scifi-plasma-sword': 'epic',
  'scifi-space-suit': 'epic',
  'scifi-antenna-band': 'rare',
  'scifi-cyber-eyepiece': 'rare',
  'scifi-drone': 'rare',
  'scifi-robot-ears': 'rare',
  'scifi-visor-cap': 'rare',
  // Cozy: guitar, chef hat, headphones and a swaying plant
  'cozy-chef-hat': 'epic',
  'cozy-guitar': 'epic',
  'cozy-headphones': 'epic',
  'cozy-plant': 'epic',
  'cozy-apron': 'rare',
  'cozy-backwards-cap': 'rare',
  'cozy-blush': 'rare',
  'cozy-laptop': 'rare',
  'cozy-scarf': 'rare',
  'cozy-sun-hat': 'rare',
}

/** The base map plus each later pack's own. */
export const TIER_BY_ID: Readonly<Record<string, Tier>> = { ...BASE_TIERS, ...faceTiers, ...lookTiers, ...sceneTiers,
  ...corporateTiers, ...cyberpunkTiers, ...medievalTiers, ...militaryTiers, ...japaneseTiers, ...spaceTiers,
}
