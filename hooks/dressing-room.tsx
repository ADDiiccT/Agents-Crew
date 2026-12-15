// The dressing room: the /crew-style pane, a dark game "locker", side by
// side. Left: the character being dressed, its pose, Dice / Undo / Reset and
// the save box. Right: the slot tabs, the next unlock, a page of framed item
// tiles (Common → Rare → Epic → Legendary, locked ones mixed in: tried on in
// the preview, never saved), the clicked item's line, the theme and the
// pager. The header picks the role and opens the Goals, Presets and Role
// screens, each with ← Back.
//
// Look changes are drafts (in memory, per role) until SAVE; the crew pane
// keeps the saved style. The room never scrolls: every screen is drawn to fit
// the pane (see "fitting the pane"), and a pane too small shows a hint.
//
// The pieces live in hooks/room/ (state, progress, drafts, nav, fit, goals, presets, role, locker...); this entry draws the pane,
// opens and closes the room, and re-exports what the rest of the mod and the tests import from here.

import { atom, read, update } from 'claude-code'
import type { RenderInput } from 'claude-code'
import { lookEmoji, lookSvg } from './art'
import { loadProgress } from './state'
import { EDITOR, EDITOR_TITLE, isSlot } from './room/state'
import type { $ } from './room/state'
import { viewTab, clearPreview, loadWardrobe } from './room/progress'
import { setPage, resetPages } from './room/nav'
import { minColumns } from './room/fit'
import type { ScreenKit } from './room/fit'
import { goalsData } from './room/goals-data'
import { goalsScreen } from './room/goals'
import { readRoom, layoutRoom } from './room/ctx'
import { presetsScreen } from './room/presets'
import { roleScreen } from './room/role'
import { lockerScreen } from './room/locker'

// What this module has always exported.
export { EDITOR, EDITOR_TITLE, SLOT_TABS, TAB_LABELS, textBar } from './room/state'
export { digestOf, noteCrew, loadWardrobe, checkUnlocks } from './room/progress'
export { shownStyle, saveDrafts, discardDrafts } from './room/drafts'
export { SCREENS, sortedItems } from './room/nav'
export type { Screen } from './room/nav'
export { goalsData } from './room/goals-data'
export type { GoalUnlock, GoalRole, GoalMilestone, GoalsData } from './room/goals-data'
export { PX_PER_ROW, SIZES, leftColumns, TILE_COLS, MIN_PER_ROW, MIN_LIST, minColumns, rowsOf, cellsOf, clip, wrapLines, besideLines } from './room/fit'
export type { Mode, Size, ScreenKit } from './room/fit'
export { PX_PER_COL, GOALS_VIEWS, planGoals, planGoalsText, goalsScreen } from './room/goals'
export type { GoalsView, GoalsPlan, GoalsTextPlan } from './room/goals'

const history = atom({ plugin: 'agent-crew', key: 'history' } as const, [], { shape: 'history-1' })
const editRole = atom({ plugin: 'agent-crew', key: 'editRole' } as const, 'Explore')
const editTab = atom({ plugin: 'agent-crew', key: 'editTab' } as const, 'hat')
// Unsaved look changes, by role: in memory only, written to the store by Save alone.
const drafts = atom({ plugin: 'agent-crew', key: 'drafts' } as const, {}, { shape: 'drafts-1' })
const confirmClose = atom({ plugin: 'agent-crew', key: 'confirmClose' } as const, false)
// Which screen the room shows: 'room' (the locker), 'goals', 'presets' or 'role'.
const roomScreen = atom({ plugin: 'agent-crew', key: 'roomScreen' } as const, 'room')

/** Opens the dressing room with what other sessions saved (presets, unlocks, XP) read in. */
export async function openDressingRoom($: $): Promise<void> {
  await loadWardrobe($)
  await loadProgress($, await read($, history)).catch(() => undefined)
  await clearPreview($)
  // A new pane opens on the locker, each grid on the page with its item (one already open stays as it is).
  if (!(await isRoomUp($))) {
    if ((await read($, roomScreen)) !== 'room') await update($, roomScreen, () => 'room')
    await resetPages($)
  }
  const tab = await read($, editTab)
  if (!isSlot(tab)) await update($, editTab, () => 'hat')
  await viewTab($, await read($, editRole), await read($, editTab))
  await $.ui.open({ id: EDITOR, title: EDITOR_TITLE })
}

/** Whether the room's pane is open, by the engine's record. */
async function isRoomUp($: $): Promise<boolean> {
  return (await $.ui.panes().catch(() => [])).some(pane => pane.id === EDITOR)
}

/** The dressing room pane: the locker, or the screen its header opened, drawn to fit the pane (it never scrolls). */
export async function drawDressingRoom($: $, e: RenderInput<'Pane'>) {
  const base = await readRoom($, e)
  const {
    Svg, mood, accent, roleLabel, lvl, shownLook, Box, Text,
  } = base

  // Minimized to a desktop widget: clicks may not reach it, so a glance only.
  if (e.props.placement === 'widget') {
    return (
      <Box flexDirection="row" gap={1} alignItems="center">
        {Svg ? <Svg source={lookSvg(shownLook, mood, 2, { accent, bare: true })} width={52} height={40} alt={`${roleLabel} critter`} /> : <Text>{lookEmoji(shownLook)}</Text>}
        <Box flexDirection="column">
          <Text weight="semibold">
            {roleLabel} · Lv {lvl.level}
          </Text>
          <Text size="caption" dimColor>
            Dressing room · expand to edit
          </Text>
        </Box>
      </Box>
    )
  }

  const rc = layoutRoom($, base)
  const {
    table, mode, K, allStyles, screen, mark, pageMap, now, ctx, xpRole, inner, headerSize, screenHeader, bodyBudget, frame, goalsMin, hint,
  } = rc

  // Goals lays out in one column at narrow widths; the locker and the other screens need two.
  if (screen === 'goals' ? inner < goalsMin : inner < minColumns(mode) - 2 * K.padX) return hint('wider', screen === 'goals' ? goalsMin + 2 * K.padX : minColumns(mode))

  if (screen === 'goals') {
    const rows = bodyBudget(headerSize(1))
    const data = goalsData({ ctx, styles: allStyles, xpRole, now, modded: mark })
    const kit: ScreenKit = {
      e,
      el: table,
      Svg,
      mode,
      columns: inner,
      rows,
      page: key => (typeof pageMap[key] === 'number' ? pageMap[key] : 0),
      turn: (key, n) => setPage($, key, n),
    }

    const body = goalsScreen(kit, data)
    if (!body) return hint('taller')

    return frame(screenHeader('goals'), body)
  }

  if (screen === 'presets') return presetsScreen($, rc)
  if (screen === 'role') return roleScreen($, rc)

  return lockerScreen($, rc)
}


/**
 * The pane closing however it closes (Done, the person's close mark or key).
 * Closed without Done, nothing is saved: unsaved changes stay in memory only,
 * for Save or Discard when the room opens again.
 */
export async function noteRoomClosed($: $, origin: 'plugin' | 'person' | 'unload'): Promise<void> {
  if (await read($, confirmClose)) await update($, confirmClose, () => false)
  if (origin === 'person' && Object.keys(await read($, drafts)).length > 0) {
    $.ui.toast('Dressing room closed without saving. Your changes are kept until you Save or Discard them in /crew-style.')
  }
}
