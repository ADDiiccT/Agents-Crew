// Every wardrobe item, by id.
import type { Item, Slot } from './canvas'
import { ITEMS as adventure } from './adventure'
import { ITEMS as basic } from './basic'
import { ITEMS as cozy } from './cozy'
import { ITEMS as fantasy } from './fantasy'
import { ITEMS as scifi } from './scifi'
import { ITEMS as facePack } from './face-pack'
import { ITEMS as lookPack } from './look-pack'
import { ITEMS as scenePack } from './scene-pack'
import { ITEMS as corporatePack } from './corporate'
import { ITEMS as cyberpunkPack } from './cyberpunk'
import { ITEMS as medievalPack } from './medieval'
import { ITEMS as militaryPack } from './military'
import { ITEMS as japanesePack } from './japanese'
import { ITEMS as spacePack } from './space'

export const ALL_ITEMS: Item[] = [...basic, ...adventure, ...fantasy, ...scifi, ...cozy, ...facePack, ...lookPack, ...scenePack,
  ...corporatePack, ...cyberpunkPack, ...medievalPack, ...militaryPack, ...japanesePack, ...spacePack,
]
export const ITEM_BY_ID: ReadonlyMap<string, Item> = new Map(ALL_ITEMS.map(item => [item.id, item]))
export const itemsFor = (slot: Slot): Item[] => ALL_ITEMS.filter(item => item.slot === slot)
export * from './canvas'
