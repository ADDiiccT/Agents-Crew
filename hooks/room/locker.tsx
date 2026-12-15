// The locker, the room's main screen: the character and its actions on the left; the slot tabs, the item grid with paging and the item line on the right.

import { atom, update } from 'claude-code'
import { itemSvg, lookEmoji, lookSvg } from '../art'
import { SLOT_LABELS, THEME_LABELS } from '../looks'
import { ITEM_BY_ID, itemsFor } from '../wardrobe/index'
import type { Item, Slot, Theme } from '../wardrobe/canvas'
import { THEME, TIER_COLORS, TIER_LABELS, levelBadgeSvg, railIconSvg, tabIconSvg, tileSvg, xpBarHeight, xpBarSvg } from '../ui-art'
import type { TileState } from '../ui-art'
import { nextUnlocks, tierOf } from '../xp'
import { SLOT_TABS, TAB_LABELS, THEMES, NO_NONE, MOODS, textBar } from './state'
import type { $ } from './state'
import { lockText, seenKey } from './progress'
import { pressTile, roll, undo, resetLook, draftLabels, saveDrafts, discardDrafts } from './drafts'
import { setPicking, setPage, switchTab, sortedItems } from './nav'
import { TILE_COLS, MIN_PER_ROW, MIN_LIST, rowsOf, addSizes, cellsOf, clip, wrapLines } from './fit'
import type { Size } from './fit'
import { WARN } from './ctx'
import type { RoomCtx } from './ctx'

const themeFilter = atom({ plugin: 'agent-crew', key: 'themeFilter' } as const, 'all')
const previewMood = atom({ plugin: 'agent-crew', key: 'previewMood' } as const, 'working')
const locks = atom({ plugin: 'agent-crew', key: 'locks' } as const, [])

export function lockerScreen($: $, rc: RoomCtx) {
  const {
    Svg, K, isText, cards, allStyles, pending, role, tab, mood, locked, filter, picking, trying, picked, seenMap, shownNew, pageMap, ctx,
    isDirty, xpRole, look, accent, mixins, roleLabel, lvl, rank, lockRoles, isAvailable, tryItem, shownLook, name, wearing, Box, Text, Button,
    Select, u, dim, textColor, chipW, chip, pagerW, pager, roomHeaderLines, roomHeader, headerSize, bodyBudget, frame, hint, L, R, columns,
  } = rc

  const header = headerSize(roomHeaderLines)
  const avail = bodyBudget(header)

  // ---- left: the character, its pose, the look's actions, the save box ----
  const poseWidths = MOODS.map(m => chipW(m.label))
  const poseLines = wrapLines(poseWidths, L)
  const ACTIONS = [
    { key: 'dice', label: 'Dice', text: '🎲 Dice', run: () => roll($, role) },
    { key: 'undo', label: 'Undo', text: '↶ Undo', run: () => undo($, role) },
    { key: 'reset-look', label: 'Reset', text: '↺ Reset', run: () => resetLook($, role) },
  ]
  const actionLines = wrapLines(ACTIONS.map(a => chipW(a.text)), L)
  const saveText = isText ? (isDirty ? '💾 SAVE' : '💾 Save') : 'SAVE'
  const saveLines = wrapLines([chipW(saveText, true) + 2, chipW(isText ? '✕ Discard' : 'Discard')], L)
  const cardSize = (s: number): Size => (isText ? u(2 + (tryItem ? 1 : 0)) : u(20 * s + 20 + (tryItem ? K.text : 0), 2))
  const saveSize = addSizes(u(K.text + saveLines * K.chip), { px: 0, cells: Svg ? 3 : 1 })
  const leftSize = (s: number): Size => addSizes(cardSize(s), u(poseLines * K.chip), u(actionLines * K.chip), saveSize, { px: 0, cells: 4 })
  const scale = isText ? 1 : [5, 4, 3, 2].find(s => rowsOf(leftSize(s)) <= avail)
  if (scale === undefined || rowsOf(leftSize(scale)) > avail) return hint('taller')

  const keepPage = async (): Promise<void> => {
    if (typeof pageMap[tab] !== 'number') await setPage($, tab, page)
  }
  const card = Svg ? (
    <Box key="card" flexDirection="column" alignItems="center" backgroundColor={THEME.panel} paddingX={1} paddingY={1}>
      <Svg
        source={lookSvg(shownLook, mood, scale, { accent })}
        width={26 * scale}
        height={20 * scale}
        alt={`${name}, ${roleLabel} level ${lvl.level} ${rank}${tryItem ? `, previewing ${tryItem.label} (locked)` : ''}; wearing ${wearing}`}
      />
      <Box flexDirection="row" columnGap={1} alignItems="center">
        <Svg source={levelBadgeSvg(lvl.level, 20)} width={20} height={20} alt={`Level ${lvl.level}`} />
        <Text weight="bold" color={THEME.text} maxLines={1} wrap="truncate-end">
          {name}
        </Text>
      </Box>
      {tryItem ? (
        <Text size="caption" weight="bold" color={WARN} maxLines={1}>
          PREVIEW · not saved
        </Text>
      ) : null}
    </Box>
  ) : (
    <Box key="card" flexDirection="column">
      <Text maxLines={1} wrap="truncate-end">
        {lookEmoji(shownLook)}{' '}
        <Text weight="bold" color={accent}>
          {name}
        </Text>
      </Text>
      <Text dimColor maxLines={1} wrap="truncate-end">
        Lv {lvl.level} {rank}
      </Text>
      {tryItem ? (
        <Text color={WARN} maxLines={1} wrap="truncate-end">
          PREVIEW · not saved
        </Text>
      ) : null}
    </Box>
  )
  const poses = (
    <Box key="moods" flexDirection="row" flexWrap="wrap" columnGap={1}>
      {MOODS.map(m => chip(`mood-${m.value}`, m.label, () => update($, previewMood, () => m.value), { active: m.value === mood }))}
    </Box>
  )
  const actions = (
    <Box key="actions" flexDirection="row" flexWrap="wrap" columnGap={1}>
      {ACTIONS.map(a =>
        chip(
          a.key,
          a.text,
          async () => {
            await keepPage()
            await a.run()
          },
          { text: a.text },
        ),
      )}
    </Box>
  )
  const saveButton = cards && Svg ? (
    <Button key="save" label={isDirty ? 'Save' : 'Save (nothing to save)'} plain onPress={() => (isDirty ? saveDrafts($) : undefined)}>
      <Box flexDirection="row" alignItems="center" paddingX={2} backgroundColor={isDirty ? THEME.accent : THEME.panelHi}>
        <Svg source={railIconSvg('save', isDirty ? THEME.bg : THEME.line)} width={14} height={14} alt="Save icon" />
        <Text size="caption" weight="bold" color={isDirty ? THEME.bg : THEME.textDim}>
          {' SAVE'}
        </Text>
      </Box>
    </Button>
  ) : (
    chip('save', saveText, () => (isDirty ? saveDrafts($) : undefined), { primary: isDirty, dim: !isDirty })
  )
  const saveBox = (
    <Box key="save-box" flexDirection="column" gap={Svg ? 1 : 0} {...(Svg ? { backgroundColor: THEME.panel, padding: 1 } : {})}>
      <Text key="unsaved" size="caption" weight="bold" color={isDirty ? WARN : dim} dimColor={!Svg && !isDirty} maxLines={1} wrap="truncate-end">
        {isDirty ? '● Unsaved changes' : '✓ All changes saved'}
        {isDirty ? (
          <Text weight="semibold" color={dim} dimColor={!Svg}>
            {`: ${draftLabels(pending, allStyles)}`}
          </Text>
        ) : null}
      </Text>
      <Box flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">
        {saveButton}
        {chip('cancel', 'Discard changes', () => (isDirty ? discardDrafts($) : undefined), { text: isText ? '✕ Discard' : 'Discard', dim: !isDirty })}
      </Box>
    </Box>
  )

  // ---- right: the slot tabs, the next unlock, a page of items, the item's line, the theme and the pager ----
  const tabHasNew = (slot: Slot): boolean => {
    const key = seenKey(xpRole, slot)

    return itemsFor(slot).some(item => tierOf(item.id) !== 'common' && isAvailable(item.id) && !(seenMap[key] ?? []).includes(item.id))
  }
  const tabText = (t: Slot): string => `${t === tab ? '▸ ' : ''}${TAB_LABELS[t]}${t !== tab && tabHasNew(t) ? ' •' : ''}`
  const tabLines = wrapLines(
    SLOT_TABS.map(t => chipW(tabText(t), true)),
    R,
  )
  const tabs = (
    <Box key="tabs" flexDirection="row" flexWrap="wrap" columnGap={1}>
      {SLOT_TABS.map(t => {
        const isOn = t === tab
        if (!cards || !Svg) return chip(`tab-${t}`, tabText(t), () => switchTab($, t), { active: isOn })

        return (
          <Button key={`tab-${t}`} label={tabText(t)} plain onPress={() => switchTab($, t)}>
            <Box flexDirection="row" alignItems="center" paddingX={1} {...(isOn ? { backgroundColor: THEME.panelHi } : {})}>
              <Svg source={tabIconSvg(t, isOn, 14)} width={14} height={14} alt={`${TAB_LABELS[t]} icon`} />
              <Text size="caption" weight={isOn ? 'bold' : 'semibold'} color={isOn ? THEME.glow : THEME.textDim}>
                {` ${TAB_LABELS[t]}`}
              </Text>
              {t !== tab && tabHasNew(t) ? (
                <Text size="caption" weight="bold" color="#FF4F6E">
                  {' •'}
                </Text>
              ) : null}
            </Box>
          </Button>
        )
      })}
    </Box>
  )

  // The next unlock, or (picking mix-ins) what the tiles do now.
  const next = nextUnlocks(xpRole, ctx, 1)[0]
  const nextLine = (() => {
    if (picking) {
      return (
        <Box key="next" flexDirection="row" columnGap={1} alignItems="center">
          <Box flexShrink={1}>
            <Text size="caption" weight="bold" color={Svg ? THEME.glow : undefined} maxLines={1} wrap="truncate-end">
              Picking mix-ins: press items to add or remove
            </Text>
          </Box>
          {chip('mixin-mode', '✓ Finish picking', () => setPicking($, false), { active: true })}
        </Box>
      )
    }
    if (!next) {
      return (
        <Text key="next" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
          🎉 Everything is unlocked for {roleLabel}. Nice work!
        </Text>
      )
    }
    const item = ITEM_BY_ID.get(next.itemId)
    const tier = tierOf(next.itemId)
    const pct = Math.round(Math.min(1, Math.max(0, next.progress)) * 100)
    const label = item ? item.label : next.itemId
    if (!Svg) {
      return (
        <Text key="next" tabular maxLines={1} wrap="truncate-end">
          <Text weight="bold">Next: </Text>
          {item ? `${item.emoji} ` : ''}
          <Text weight="bold">{label}</Text>
          <Text dimColor> · {TIER_LABELS[tier].toLowerCase()} </Text>
          <Text color={TIER_COLORS[tier].main}>{textBar(next.progress, 8)}</Text> {pct}%
        </Text>
      )
    }

    return (
      <Box key="next" flexDirection="row" columnGap={1} alignItems="center">
        <Box flexShrink={1}>
          <Text size="caption" maxLines={1} wrap="truncate-end">
            <Text weight="bold" color={THEME.textDim}>
              {'NEXT UNLOCK · '}
            </Text>
            <Text weight="bold" color={TIER_COLORS[tier].glow}>
              {label}
            </Text>
            <Text weight="semibold" color={TIER_COLORS[tier].main}>
              {` · ${TIER_LABELS[tier]}`}
            </Text>
          </Text>
        </Box>
        <Svg
          source={xpBarSvg({ progress: next.progress, width: 72, height: 6, color: TIER_COLORS[tier].main })}
          width={72}
          height={xpBarHeight({ height: 6 })}
          alt={`${pct}% of the way to ${label}: ${next.text}`}
        />
        <Text size="caption" weight="bold" color={THEME.text} tabular>
          {pct}%
        </Text>
      </Box>
    )
  })()

  // The items: None first, then by tier, the theme filter applied.
  const items = sortedItems(tab)
  const themes = THEMES.filter(t => items.some(item => item.theme === t))
  const activeTheme = themes.includes(filter as Theme) ? (filter as Theme) : 'all'
  const shownItems = activeTheme === 'all' ? items : items.filter(item => item.theme === activeTheme)
  const cells: { id: string; item?: Item }[] = [...(!NO_NONE.includes(tab) && !picking ? [{ id: 'none' }] : []), ...shownItems.map(item => ({ id: item.id, item }))]

  const isNew = (id: string): boolean => {
    const key = seenKey(xpRole, tab)
    if (shownNew.key === key && shownNew.ids.includes(id)) return true

    return tierOf(id) !== 'common' && isAvailable(id) && !(seenMap[key] ?? []).includes(id)
  }
  const stateOf = (id: string): TileState => (look[tab] === id ? 'worn' : !isAvailable(id) ? 'locked' : isNew(id) ? 'new' : 'available')
  /** A tile's label: what a screen reader says, and all VS Code, the phones and the terminal draw of it. */
  const tileLabel = (id: string, item?: Item): string => {
    if (!item) return `${look[tab] === 'none' ? '✓ ' : ''}None`
    const state = stateOf(id)
    const open = isAvailable(id)
    const marker = state === 'worn' ? '✓ ' : mixins.includes(id) ? '◇ ' : state === 'locked' ? '🔒 ' : ''
    const spark = item.unlock && open ? ' ✨' : ''
    const tier = tierOf(id)
    const hint = open ? '' : lockText(id, lockRoles, ctx)
    if (isText) return `${marker || '  '}${item.emoji} ${item.label}${spark}${tier === 'common' ? '' : ` · ${TIER_LABELS[tier].toLowerCase()}`}${state === 'new' ? ' · NEW' : ''}${hint ? ` · ${hint}` : ''}`

    return `${marker}${state === 'new' ? 'NEW ' : ''}${item.label}${spark}${hint ? ` — ${hint}` : ''}`
  }

  const perRow = cards ? Math.max(1, Math.floor((R + 1) / (TILE_COLS + 1))) : 1
  const fixedRight = addSizes(u(tabLines * K.chip), u(K.chip), u(K.text), { px: 0, cells: 4 })
  const themeOptions = [{ value: 'all', label: 'All themes' }, ...themes.map(t => ({ value: t, label: THEME_LABELS[t] }))]
  const isLocked = locked.includes(tab)
  const lockLabel = isLocked ? '🔒 Kept when rolling' : '🔓 Dice can change'
  const gridSize = (g: number): Size => (cards ? u(g * (K.tile + K.tileName), g - 1) : u(g * K.chip))
  const rightSize = (g: number, count: number): Size => {
    // The theme and the lock in a Box that wraps, the pager after it: beside it when it all fits, else on a line of its own.
    // The Select is as wide as its longest option, not the one chosen.
    const group = [...(themes.length > 1 ? [Math.max(...themeOptions.map(o => cellsOf(o.label))) + 6] : []), chipW(lockLabel)]
    const groupW = group.reduce((n, w, i) => n + (i > 0 ? 1 : 0) + w, 0)
    const bottomLines = groupW + 1 + pagerW(count) <= R ? 1 : wrapLines(group, R) + 1

    return addSizes(fixedRight, gridSize(g), u(K.select + (bottomLines - 1) * K.chip))
  }
  const need = cards ? Math.ceil(cells.length / perRow) : cells.length
  let gridRows = 0
  for (let g = 1; g <= need; g += 1) {
    const count = Math.max(1, Math.ceil(cells.length / (g * perRow)))
    if (rowsOf(rightSize(g, count)) > avail) break
    gridRows = g
  }
  if (gridRows < Math.min(need, cards ? 1 : MIN_LIST) || perRow < (cards ? MIN_PER_ROW : 1)) return hint('taller')
  const perPage = Math.max(1, gridRows * perRow)
  const pageCount = Math.max(1, Math.ceil(cells.length / perPage))
  const stored = pageMap[tab]
  const wornAt = cells.findIndex(c => c.id === look[tab])
  const page = typeof stored === 'number' ? Math.min(pageCount - 1, Math.max(0, stored)) : Math.max(0, Math.floor(Math.max(0, wornAt) / perPage))
  const onPage = cells.slice(page * perPage, page * perPage + perPage)

  const tile = (c: { id: string; item?: Item }) => {
    const press = () => pressTile($, role, tab, c.id)
    const label = tileLabel(c.id, c.item)
    const key = `tile-${c.item ? c.id : `${tab}-none`}`
    const isDim = !isAvailable(c.id) && c.id !== trying
    // VS Code and the phones draw the label alone: cut to the column. The terminal draws the Text, one line.
    if (!Svg) {
      return (
        <Button key={key} label={label} plain dimColor={isDim} onPress={press}>
          <Text maxLines={1} wrap="truncate-end">
            {label}
          </Text>
        </Button>
      )
    }
    if (!cards) return <Button key={key} label={clip(label, R - 2)} plain dimColor={isDim} onPress={press} />
    const tier = c.item ? tierOf(c.id) : 'common'
    const state = c.item ? stateOf(c.id) : look[tab] === 'none' ? 'worn' : 'available'
    const isMixin = mixins.includes(c.id)

    return (
      <Button key={key} label={label} plain onPress={press}>
        <Box flexDirection="column" alignItems="center" width={TILE_COLS}>
          <Svg
            source={tileSvg({ itemThumb: itemSvg(c.id, 3, { accent }), tier, state, selected: c.id === picked || c.id === trying || isMixin, width: K.tile })}
            width={K.tile}
            height={K.tile}
            alt={c.item ? c.item.label : 'No item'}
          />
          <Text size="caption" weight={state === 'worn' ? 'bold' : 'semibold'} color={state === 'worn' ? THEME.text : isMixin ? THEME.glow : THEME.textDim} maxLines={1} wrap="truncate-end">
            {isMixin ? '◇ ' : ''}
            {c.item ? c.item.label : 'None'}
          </Text>
        </Box>
      </Button>
    )
  }
  const grid = cards ? (
    <Box key="grid" flexDirection="column" gap={1}>
      {Array.from({ length: Math.ceil(onPage.length / perRow) }, (_, r) => (
        <Box key={`tiles-${tab}-${r}`} flexDirection="row" columnGap={1}>
          {onPage.slice(r * perRow, r * perRow + perRow).map(tile)}
        </Box>
      ))}
    </Box>
  ) : (
    <Box key="grid" flexDirection="column">
      {onPage.map(tile)}
    </Box>
  )

  // The item clicked (or the one worn): its name, tier and what it takes.
  const detail = (() => {
    const fromPick = picked ? ITEM_BY_ID.get(picked) : undefined
    const item = fromPick && fromPick.slot === tab ? fromPick : ITEM_BY_ID.get(look[tab])
    if (!item) {
      return (
        <Text key="detail" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
          {picked === 'none' || look[tab] === 'none' ? `None · nothing worn in this slot` : `${SLOT_LABELS[tab]}`}
        </Text>
      )
    }
    const tier = tierOf(item.id)
    const worn = look[tab] === item.id
    const open = isAvailable(item.id)
    const status = picking
      ? mixins.includes(item.id)
        ? '◇ a mix-in'
        : open
          ? 'press to add as a mix-in'
          : `🔒 ${lockText(item.id, lockRoles, ctx)}`
      : worn
        ? '✓ worn'
        : open
          ? 'press to wear'
          : `🔒 ${lockText(item.id, lockRoles, ctx)}${item.id === trying ? ' · preview only, not saved' : ''}`

    return (
      <Text key="detail" size="caption" maxLines={1} wrap="truncate-end">
        <Text weight="bold" color={textColor}>
          {isText ? `▸ ${item.emoji} ` : ''}
          {item.label}
        </Text>
        <Text weight="semibold" color={Svg ? TIER_COLORS[tier].main : undefined} dimColor={!Svg}>
          {` · ${TIER_LABELS[tier]}`}
        </Text>
        <Text color={!open && !worn ? (Svg ? WARN : '#F4B23E') : dim} dimColor={!Svg && (open || worn)}>
          {` · ${status}`}
        </Text>
      </Text>
    )
  })()

  const bottom = (
    <Box key="bottom" flexDirection="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" columnGap={1}>
      <Box flexDirection="row" alignItems="center" flexWrap="wrap" columnGap={1}>
        {themes.length > 1 ? <Select key="theme" options={themeOptions} value={activeTheme} onSelect={value => update($, themeFilter, () => value)} /> : null}
        {chip(`lock-${tab}`, lockLabel, () => update($, locks, l => (l.includes(tab) ? l.filter(s => s !== tab) : [...l, tab])), { active: isLocked, ghost: !isLocked })}
      </Box>
      {pager('page', page, pageCount, to => setPage($, tab, to))}
    </Box>
  )

  return frame(
    roomHeader,
    columns(
      'room',
      L,
      [card, poses, actions, <Box key="spacer" flexGrow={1} />, saveBox],
      [tabs, nextLine, grid, detail, bottom],
    ),
  )
}

