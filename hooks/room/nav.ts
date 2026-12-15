// Moving about the room: the screen, the pages of each list, the slot tab and the role being edited, and the item order (sortedItems).

import { atom, read, update } from 'claude-code'
import { itemsFor } from '../wardrobe/index'
import type { Item, Slot, Tier } from '../wardrobe/canvas'
import { tierOf } from '../xp'
import { EDITOR } from './state'
import type { $ } from './state'
import { viewTab, leaveTab, clearPreview } from './progress'
import { saveDrafts, discardDrafts } from './drafts'

const editRole = atom({ plugin: 'agent-crew', key: 'editRole' } as const, 'Explore')
const editTab = atom({ plugin: 'agent-crew', key: 'editTab' } as const, 'hat')
const codeNote = atom({ plugin: 'agent-crew', key: 'codeNote' } as const, '')
const mixinMode = atom({ plugin: 'agent-crew', key: 'mixinMode' } as const, false)
// Unsaved look changes, by role: in memory only, written to the store by Save alone.
const drafts = atom({ plugin: 'agent-crew', key: 'drafts' } as const, {}, { shape: 'drafts-1' })
const confirmClose = atom({ plugin: 'agent-crew', key: 'confirmClose' } as const, false)
// Which screen the room shows: 'room' (the locker), 'goals', 'presets' or 'role'.
const roomScreen = atom({ plugin: 'agent-crew', key: 'roomScreen' } as const, 'room')
// By slot (or a screen's list: 'presets', 'mixins'), the page shown; a slot with none shows the page with its item.
const pages = atom({ plugin: 'agent-crew', key: 'pages' } as const, {}, { shape: 'pages-1' })

// ---------------------------------------------------------------- screens and pages

/** The room's screens: the locker itself, and the three its header opens (each with ← Back). */
export const SCREENS = ['room', 'goals', 'presets', 'role'] as const
export type Screen = (typeof SCREENS)[number]
export const isScreen = (v: string): v is Screen => (SCREENS as readonly string[]).includes(v)

/**
 * Shows one of the room's screens. Leaving the locker counts its tab as seen
 * and ends a try-on; coming back opens the tab again (its NEW badges).
 */
export async function showScreen($: $, to: Screen): Promise<void> {
  const from = await read($, roomScreen)
  if (from === to) return
  const role = await read($, editRole)
  const tab = await read($, editTab)
  if (from === 'room') await leaveTab($, role, tab)
  await update($, roomScreen, () => to)
  if ((await read($, codeNote)) !== '') await update($, codeNote, () => '')
  await clearPreview($)
  if (to === 'room') await viewTab($, role, tab)
}

/** Mix-in picking on (the locker's tiles add or remove mix-ins) or off (back to the Role screen, where they are listed). */
export async function setPicking($: $, on: boolean): Promise<void> {
  if ((await read($, mixinMode)) !== on) await update($, mixinMode, () => on)
  await showScreen($, on ? 'room' : 'role')
}

/** Turns a list to a page: a slot's grid (by slot), or a screen's list ('presets', 'mixins'). */
export async function setPage($: $, key: string, page: number): Promise<void> {
  const n = Number.isFinite(page) ? Math.max(0, Math.floor(page)) : 0
  if ((await read($, pages))[key] === n) return
  await update($, pages, p => ({ ...p, [key]: n }))
}

/** A slot opened: its grid shows the page with the item the look shows (no page stored). */
export async function autoPage($: $, key: string): Promise<void> {
  if (!Object.hasOwn(await read($, pages), key)) return
  await update($, pages, p => {
    const out = { ...p }
    delete out[key]

    return out
  })
}

/** Every list back to its first page, every grid to the page with its item. */
export async function resetPages($: $): Promise<void> {
  if (Object.keys(await read($, pages)).length > 0) await update($, pages, () => ({}))
}

/** Opens a slot's tab (pressed again, it goes back to the page with the item worn). */
export async function switchTab($: $, to: Slot): Promise<void> {
  const role = await read($, editRole)
  const from = await read($, editTab)
  if (from !== to) {
    await leaveTab($, role, from)
    await update($, editTab, () => to)
  }
  await clearPreview($)
  await viewTab($, role, to)
  await autoPage($, to)
}

export async function switchRole($: $, to: string): Promise<void> {
  const tab = await read($, editTab)
  await leaveTab($, await read($, editRole), tab)
  await update($, editRole, () => to)
  await update($, codeNote, () => '')
  await clearPreview($)
  await resetPages($)
  await viewTab($, to, tab)
}

/** A slot's items as the grid shows them: Common → Rare → Epic → Legendary, the wardrobe's own order within a tier, locked ones mixed in. */
export function sortedItems(slot: Slot): Item[] {
  return itemsFor(slot)
    .map((item, order) => ({ item, order, rank: TIER_RANK[tierOf(item.id)] }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(x => x.item)
}
export const TIER_RANK: Record<Tier, number> = { common: 0, rare: 1, epic: 2, legendary: 3 }

/** Closes the pane: what the open tab showed counts as seen, the try-on ends. */
export async function finishClose($: $): Promise<void> {
  if (await read($, confirmClose)) await update($, confirmClose, () => false)
  await leaveTab($, await read($, editRole), await read($, editTab))
  await clearPreview($)
  await $.ui.close({ id: EDITOR })
}

/** Done: closes at once with nothing unsaved; else asks Save / Discard / Keep editing (in the header). */
export async function closeRoom($: $): Promise<void> {
  if (Object.keys(await read($, drafts)).length === 0) return finishClose($)
  await update($, confirmClose, () => true)
}

export async function saveAndClose($: $): Promise<void> {
  await saveDrafts($)
  // A role that could not be saved keeps its draft, and the room stays open.
  if (Object.keys(await read($, drafts)).length === 0) await finishClose($)
}

export async function discardAndClose($: $): Promise<void> {
  await discardDrafts($)
  await finishClose($)
}
