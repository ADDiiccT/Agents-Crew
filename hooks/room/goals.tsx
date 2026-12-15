// The Goals screen: its layout plans (planGoals, planGoalsText) and its drawing (goalsScreen).

import type { RenderNode } from 'claude-code'
import { itemSvg } from '../art'
import { THEME, TIER_COLORS, TIER_LABELS } from '../ui-art'
import { rankFor } from '../xp'
import { CREW_HERO_WIDE, GOLD, PAGE_DOTS_HEIGHT, ROLE_CHIP_HEIGHT, TROPHY, UNLOCK_CARD_HEIGHT, crewEmblemSvg, crewHeroHeight, crewHeroSvg, groupDigits, pageDotsSvg, roleLevelSvg, trophiesPerRow, trophyHeight, trophySvg, unlockCardSvg } from '../goals-art'
import { textBar } from './state'
import { SIZES, rowsOf, addSizes, cellsOf } from './fit'
import type { Mode, Size, ScreenKit } from './fit'
import type { GoalUnlock, GoalRole, GoalMilestone, GoalsData } from './goals-data'

// ---------------------------------------------------------------- the Goals screen

/*
 * The Goals screen is a game's progress page: a hero with the crew's level
 * emblem and XP ring, showcase cards for the next unlocks, a trophy shelf of
 * the legendary milestones (paged) and the XP by role. It is planned to fit
 * like the rest of the room (planGoals): every piece's height is known (the
 * art's own heights in hooks/goals-art.ts; text and buttons from SIZES), and
 * the richest layout that fits the rows wins:
 *
 * 1. Two columns (the crew left, the goals right), everything showing.
 * 2. Two columns, the right one switching between Unlocks and Trophies.
 * 3. One column, everything showing.
 * 4. One column switching between Crew, Unlocks and Trophies.
 *
 * Within a layout the hero drops its stats before the room gives up, the
 * role chips go from 4 to 2 to none, and the shelf takes as many rows of
 * trophies as fit (pages hold the rest). None fitting: the "taller" hint.
 *
 * Widths: the art is sized in CSS px from the columns at PX_PER_COL px a
 * cell, the least a code font's advance takes, so it comes out a little
 * narrower than its column, never wider. The terminal draws the same screen
 * in lines of text.
 */

/** CSS px counted for each cell across on Svg surfaces (code fonts advance 7.2-8.4 px a cell): the Goals art's widths. */
export const PX_PER_COL = 7
/** The Goals screen's views, when a switcher picks between them: the crew (level, roles), the next unlocks, the milestones. */
export const GOALS_VIEWS = ['crew', 'unlocks', 'trophies'] as const
export type GoalsView = (typeof GOALS_VIEWS)[number]
export const GOALS_VIEW_LABELS: Record<GoalsView, string> = { crew: 'Crew', unlocks: 'Unlocks', trophies: 'Trophies' }
/** The hero's width in the left column, px; the column is this many px in cells. */
export const HERO_LEFT = 260
/** A trophy's width on the shelf, px (trophyHeight gives its height). */
export const TROPHY_W = TROPHY.width
/** A next-unlock card's narrowest and widest, px. */
export const CARD_MIN = 136
export const CARD_MAX = 220
/** A role chip's width, px, in one column. */
export const ROLE_W = 124
/** The emblem of the compact hero, px. */
export const EMBLEM = 88
/** Most role chips shown: the most played. */
export const ROLES_SHOWN = 4

/** The crew hero: stacked with stats, stacked bare, wide (side by side), or a small emblem and lines of text. */
export type HeroKind = 'tall' | 'bare' | 'wide' | 'compact'

/** How the Goals screen is laid out to fit (planGoals). */
export type GoalsPlan = {
  /** Two columns: the crew left (leftCols cells), the goals right. */
  isTwo: boolean
  leftCols: number
  /** The views a switcher picks between; [] when everything shows at once. */
  tabs: GoalsView[]
  hero: HeroKind
  /** The hero's width, px. */
  heroW: number
  /** Role chips shown, how many a row, each this wide (px). */
  roles: number
  rolePerRow: number
  roleW: number
  /** Next-unlock cards shown and their width (px). */
  cards: number
  cardW: number
  /** Trophies a shelf row holds, and the rows a shelf page shows. */
  perRow: number
  shelfRows: number
  /** A narrow switcher: the Trophies tab without its count; the shelf's pager on a line of its own. */
  isShortTabs: boolean
  isPagerBelow: boolean
  /** The how-to-earn line under the next unlocks (goalsTip). */
  isTip: boolean
}

/** The terminal's Goals plan, in lines. */
export type GoalsTextPlan = {
  /** A blank line between sections (1) or none (0). */
  gap: number
  /** The hero's lines: 3 (level, XP bar, stats) or 2. */
  heroLines: number
  /** Next-unlock lines under their title. */
  unlockLines: number
  /** The 'XP by role' line. */
  isRoles: boolean
  /** The trophy lines a page shows, and every line of trophies (each a list of milestone indexes). */
  shelfLines: number
  lines: number[][]
  /** The how-to-earn line under the next unlocks (goalsTip). */
  isTip: boolean
}

/** The width an Svg document draws at, from its own width attribute. */
export const svgWidth = (source: string): number => Number(/ width="(\d+(?:\.\d+)?)"/.exec(source)?.[1] ?? 0)
export const goalsRank = (data: GoalsData): string => rankFor(data.crew.level)
export const earnedFirst = (data: GoalsData): GoalMilestone[] => [...data.milestones.filter(m => m.isDone), ...data.milestones.filter(m => !m.isDone)]
export const milestoneDetail = (m: GoalMilestone): string => (m.isDone ? 'Earned' : m.count || (m.progress > 0 ? `${Math.round(m.progress * 100)}%` : 'One-time'))
/** A next unlock's requirement: what to do, and for a milestone's item its count so far. */
export const unlockRequirement = (u: GoalUnlock): string => (u.role || !u.barLabel ? u.how : `${u.how} (${u.barLabel})`)
export const crewStats = (data: GoalsData): { label: string; value: string }[] => [
  { label: 'Milestones', value: `${data.earned} / ${data.milestones.length}` },
  data.crew.streak > 0 ? { label: 'Streak', value: `${data.crew.streak} days` } : { label: 'Total XP', value: groupDigits(data.crew.totalXp) },
  { label: 'Collected', value: `${data.crew.collected} / ${data.crew.totalItems}` },
]
export const heroAlt = (data: GoalsData): string => {
  const c = data.crew
  const left = c.needed > c.into ? `, ${groupDigits(c.needed - c.into)} to level ${c.level + 1}` : ''

  return `Crew level ${c.level}, ${goalsRank(data)}: ${groupDigits(c.into)} / ${groupDigits(c.needed)} XP${left}. Milestones ${data.earned} / ${data.milestones.length}. Collected ${c.collected} / ${c.totalItems}.`
}

/**
 * The Goals screen's layout on Svg surfaces: the richest that fits `rows`
 * (as rowsOf counts them) at `columns` cells across; undefined when none does.
 * Heights mirror goalsScreen's tree exactly: a column's children and the
 * cells of gap between them, a row's tallest child.
 */
export function planGoals(mode: Mode, columns: number, rows: number, data: GoalsData): GoalsPlan | undefined {
  if (mode === 'text') return undefined
  const plain = planGoalsWith(mode, columns, rows, data, false)
  if (!plain || !goalsTip(data)) return plain
  // The how-to-earn line, where it fits without giving up anything else.
  const tipped = planGoalsWith(mode, columns, rows, data, true)
  const shape = (p: GoalsPlan): string => JSON.stringify({ ...p, isTip: false })

  return tipped && shape(tipped) === shape(plain) ? tipped : plain
}

/** The line under the next unlocks: how XP is earned, or that nothing is close yet; '' when everything is unlocked. */
export const goalsTip = (data: GoalsData): string =>
  data.closest.length === 0 ? '' : data.isNothingClose ? 'Nothing is close yet. Finish a few agents to start earning XP.' : data.howToEarn

/** Lines the tip wraps to under the crew, in the left column of two. */
export const GOALS_TIP_LINES = 3

/** A switcher tab's label: the Trophies tab with its count unless the column is narrow. */
export const goalsTabLabel = (v: GoalsView, data: GoalsData, isShort: boolean): string =>
  v === 'trophies' && !isShort ? `${GOALS_VIEW_LABELS[v]} ${data.earned}/${data.milestones.length}` : GOALS_VIEW_LABELS[v]

/** The width pageDotsSvg draws `pages` dots at, px. */
export const pageDotsWidth = (pages: number): number => (pages <= 1 ? 0 : 18 + 12 * (Math.min(24, pages) - 1))

export function planGoalsWith(mode: Exclude<Mode, 'text'>, columns: number, rows: number, data: GoalsData, isTip: boolean): GoalsPlan | undefined {
  const K = SIZES[mode]
  const px = (n: number): Size => ({ px: n, cells: 0 })
  /** A column of parts with a cell of gap between them. */
  const stack = (...parts: (Size | undefined)[]): Size => {
    const list = parts.filter((s): s is Size => !!s)

    return addSizes(...list, { px: 0, cells: Math.max(0, list.length - 1) })
  }
  const tallest = (...list: Size[]): Size => list.reduce((a, b) => (rowsOf(b) > rowsOf(a) ? b : a))
  const fits = (s: Size): boolean => rowsOf(data.modded ? stack(s, px(K.text)) : s) <= rows
  const W = columns * PX_PER_COL
  const hasCards = data.closest.length > 0
  const heroH = (kind: HeroKind, w: number): number => (kind === 'compact' ? EMBLEM : crewHeroHeight({ width: w, stats: kind === 'bare' ? [] : crewStats(data) }))
  const rolesSize = (n: number, perRow: number): Size | undefined => {
    if (n <= 0) return undefined
    const lines = Math.ceil(n / perRow)

    return { px: K.text + lines * ROLE_CHIP_HEIGHT, cells: lines - 1 }
  }
  /** The next unlocks; in one column the tip line under them (two columns put it under the crew). */
  const unlocksSize = (isTitled: boolean, isOneColumn = true): Size =>
    px((isTitled ? K.text : 0) + (hasCards ? UNLOCK_CARD_HEIGHT : K.text) + (isTip && isOneColumn ? K.text : 0))
  const shelfSize = (r: number, isHeaded: boolean): Size => px((isHeaded ? K.chip : 0) + r * trophyHeight(TROPHY_W))
  const switcher = px(K.chip)
  const roleCounts = [...new Set([Math.min(ROLES_SHOWN, data.roles.length), Math.min(2, data.roles.length), 0])]
  const geometry = (w: number) => {
    const across = Math.max(1, Math.floor((w + PX_PER_COL) / (CARD_MIN + PX_PER_COL)))
    const cards = Math.max(1, Math.min(w >= 4 * 168 + 3 * PX_PER_COL ? 4 : 3, data.closest.length || 1, across))
    const cardW = Math.max(CARD_MIN, Math.min(CARD_MAX, Math.floor((w - (cards - 1) * PX_PER_COL) / cards)))
    const perRow = trophiesPerRow(w - 2 * PX_PER_COL, TROPHY_W, PX_PER_COL)

    return { cards, cardW, perRow, maxShelf: Math.max(1, Math.ceil(data.milestones.length / perRow)) }
  }
  /** The most shelf rows (up to `max`) for which `size(r)` fits; 0 when not even one does. */
  const most = (max: number, size: (r: number) => Size): number => {
    let best = 0
    for (let r = 1; r <= max && fits(size(r)); r += 1) best = r

    return best
  }
  /**
   * The switcher in `cells` across (its row does not wrap): the tabs, and on
   * Trophies the shelf's pager. Too wide, the Trophies tab drops its count
   * and then the pager takes a line of its own; undefined when even the bare
   * tabs are too wide.
   */
  const switchFit = (tabs: GoalsView[], cells: number, perRow: number): { isShortTabs: boolean; isPagerBelow: boolean } | undefined => {
    const chipW = (text: string): number => cellsOf(text) + K.chipPad
    const tabsW = (isShort: boolean): number => tabs.reduce((n, v, i) => n + (i > 0 ? 1 : 0) + chipW(goalsTabLabel(v, data, isShort)), 0)
    const pages = Math.ceil(data.milestones.length / Math.max(1, perRow))
    const pagerW = pages > 1 ? 2 * chipW('◀') + Math.ceil(pageDotsWidth(pages) / PX_PER_COL) + 2 : 0
    if (tabsW(true) > cells || pagerW > cells) return undefined
    const beside = (isShort: boolean): boolean => tabsW(isShort) + (pagerW > 0 ? 1 + pagerW : 0) <= cells
    if (beside(false)) return { isShortTabs: false, isPagerBelow: false }
    if (beside(true)) return { isShortTabs: true, isPagerBelow: false }

    return { isShortTabs: tabsW(false) > cells, isPagerBelow: true }
  }
  /** The Trophies view under a switcher: the pager's own line when it has one. */
  const trophiesView = (r: number, isPagerBelow: boolean): Size => stack(switcher, isPagerBelow ? px(K.chip) : undefined, shelfSize(r, false))
  const flat = { isShortTabs: false, isPagerBelow: false, isTip }

  // Two columns: the crew left, the goals right. Everything showing, then switching, then the small emblem.
  const LW = Math.ceil(HERO_LEFT / PX_PER_COL)
  const RC = columns - LW - SIZES[mode].gap
  const RW = RC * PX_PER_COL
  if (RW >= 2 * CARD_MIN + PX_PER_COL) {
    const g = geometry(RW)
    const roleW = Math.floor((HERO_LEFT - PX_PER_COL) / 2)
    const sw = switchFit(['unlocks', 'trophies'], RC, g.perRow)
    const tries: [boolean, HeroKind][] = [
      [false, 'tall'],
      [false, 'bare'],
      [true, 'tall'],
      [true, 'bare'],
      [false, 'compact'],
      [true, 'compact'],
    ]
    for (const [isTabbed, hero] of tries) {
      if (isTabbed && !sw) continue
      for (const roles of roleCounts) {
        const left = stack(px(heroH(hero, HERO_LEFT)), rolesSize(roles, 2), isTip ? px(GOALS_TIP_LINES * K.text) : undefined)
        const right = (r: number): Size =>
          // Everything showing: the shelf's header line sits right under the cards (no gap: it spaces them itself).
          isTabbed && sw ? tallest(stack(switcher, unlocksSize(false, false)), trophiesView(r, sw.isPagerBelow)) : addSizes(unlocksSize(true, false), shelfSize(r, true))
        const shelfRows = most(g.maxShelf, r => tallest(left, right(r)))
        if (shelfRows > 0) {
          const tabs: GoalsView[] = isTabbed ? ['unlocks', 'trophies'] : []

          return { ...flat, ...(isTabbed ? sw : {}), isTwo: true, leftCols: LW, tabs, hero, heroW: HERO_LEFT, roles, rolePerRow: 2, roleW, cards: g.cards, cardW: g.cardW, perRow: g.perRow, shelfRows }
        }
      }
    }
  }

  // One column.
  const g = geometry(W)
  const isWide = W >= CREW_HERO_WIDE
  const heroW = isWide ? Math.min(W, 560) : Math.max(200, Math.min(W, 300))
  const rolePerRow = Math.max(1, Math.min(ROLES_SHOWN, Math.floor((W + PX_PER_COL) / (ROLE_W + PX_PER_COL))))
  const roleW = Math.max(ROLE_W, Math.min(180, Math.floor((W - (rolePerRow - 1) * PX_PER_COL) / rolePerRow)))
  const base = { ...flat, isTwo: false, leftCols: 0, heroW, rolePerRow, roleW, cards: g.cards, cardW: g.cardW, perRow: g.perRow }
  const kinds: HeroKind[] = isWide ? ['wide'] : ['tall', 'bare']
  for (const hero of kinds) {
    for (const roles of roleCounts) {
      const shelfRows = most(g.maxShelf, r => stack(px(heroH(hero, heroW)), rolesSize(roles, rolePerRow), unlocksSize(true), shelfSize(r, true)))
      if (shelfRows > 0) return { ...base, tabs: [], hero, roles, shelfRows }
    }
  }
  const sw = switchFit([...GOALS_VIEWS], columns, g.perRow)
  if (!sw || !fits(stack(switcher, unlocksSize(false)))) return undefined
  const shelfRows = most(g.maxShelf, r => trophiesView(r, sw.isPagerBelow))
  if (shelfRows === 0) return undefined
  for (const hero of [...kinds, 'compact'] as HeroKind[]) {
    for (const roles of roleCounts) {
      if (fits(stack(switcher, px(heroH(hero, heroW)), rolesSize(roles, rolePerRow)))) return { ...base, ...sw, tabs: [...GOALS_VIEWS], hero, roles, shelfRows }
    }
  }

  return undefined
}

/** The terminal's Goals layout: the most that fits `rows` lines at `columns` cells; undefined when not even the least does. */
export function planGoalsText(columns: number, rows: number, data: GoalsData): GoalsTextPlan | undefined {
  const plain = planGoalsTextWith(columns, rows, data, false)
  if (!plain || !goalsTip(data)) return plain
  // The how-to-earn line, where it fits without giving up anything else.
  const tipped = planGoalsTextWith(columns, rows, data, true)
  const shape = (p: GoalsTextPlan): string => JSON.stringify({ ...p, isTip: false })

  return tipped && shape(tipped) === shape(plain) ? tipped : plain
}

export function planGoalsTextWith(columns: number, rows: number, data: GoalsData, isTip: boolean): GoalsTextPlan | undefined {
  // The trophies, earned first, in lines of `columns` cells.
  const order = earnedFirst(data)
  const lines: number[][] = []
  let used = 0
  order.forEach((m, i) => {
    const w = cellsOf(trophyText(m))
    const line = lines[lines.length - 1]
    if (line && used + 3 + w <= columns) {
      line.push(i)
      used += 3 + w
    } else {
      lines.push([i])
      used = w
    }
  })
  const most = Math.max(1, Math.min(3, data.closest.length))
  for (const gap of [1, 0]) {
    for (const heroLines of [3, 2]) {
      for (let unlockLines = most; unlockLines >= 1; unlockLines -= 1) {
        for (const isRoles of data.roles.length > 0 ? [true, false] : [false]) {
          const sections = 3 + (isRoles ? 1 : 0) + (data.modded ? 1 : 0)
          const fixed = heroLines + 1 + unlockLines + (isTip ? 1 : 0) + 1 + (isRoles ? 1 : 0) + (data.modded ? 1 : 0) + gap * (sections - 1)
          const shelfLines = Math.min(lines.length, rows - fixed)
          if (shelfLines >= 1) return { gap, heroLines, unlockLines, isRoles, shelfLines, lines, isTip }
        }
      }
    }
  }

  return undefined
}

/** A milestone on the terminal's shelf: '🏆 Centurion' when earned, '🔒 Night owl · 3 / 10' when not. */
export const trophyText = (m: GoalMilestone): string => (m.isDone ? `🏆 ${m.label}` : `🔒 ${m.label} · ${milestoneDetail(m)}`)

/**
 * The Goals screen's body (under the room's header, title and ← Back): the
 * crew hero, the next unlocks, the trophy shelf and the XP by role, laid out
 * by planGoals (planGoalsText in the terminal) to fit kit.rows. Undefined
 * when the pane is too short for even the smallest layout (the room then
 * shows its "taller" hint). The shelf's page and the switcher's view are kept
 * with kit.page / kit.turn ('goals-trophies', 'goals-view').
 */
export function goalsScreen(kit: ScreenKit, data: GoalsData): RenderNode | undefined {
  const { Box, Text, Button } = kit.el
  const { Svg, mode } = kit
  const crew = data.crew
  const rank = goalsRank(data)
  const order = earnedFirst(data)
  const total = data.milestones.length
  const modded = data.modded ? `🛠 Modded since ${data.modded.since}: ${data.modded.what} changed outside Agent Crew. Everything still works.` : ''
  const moddedLine = modded ? (
    <Text key="goals-modded" size="caption" weight="semibold" color="#f5a524" maxLines={1} wrap="truncate-end">
      {modded}
    </Text>
  ) : null

  /** A flat button: the room's ghost chip on the desktop, a labelled button elsewhere. */
  const chip = (key: string, label: string, onPress: () => unknown, o: { active?: boolean; dim?: boolean } = {}) => {
    if (mode !== 'cards') {
      return <Button key={key} label={label} variant={o.active ? 'primary' : undefined} plain={o.active ? undefined : true} dimColor={o.dim} onPress={onPress} />
    }

    return (
      <Button key={key} label={label} plain onPress={onPress}>
        <Box flexDirection="row" alignItems="center" paddingX={1} {...(o.active ? { backgroundColor: THEME.panelHi } : {})}>
          <Text size="caption" weight={o.active ? 'bold' : 'semibold'} color={o.active ? THEME.glow : o.dim ? THEME.line : THEME.textDim}>
            {label}
          </Text>
        </Box>
      </Button>
    )
  }

  // ---- the terminal: the same screen in lines ----
  if (!Svg) {
    const plan = planGoalsText(kit.columns, kit.rows, data)
    if (!plan) return undefined
    const pages = Math.max(1, Math.ceil(plan.lines.length / plan.shelfLines))
    const page = Math.min(pages - 1, Math.max(0, kit.page('goals-trophies')))
    const left = crew.needed > crew.into ? ` · ${groupDigits(crew.needed - crew.into)} to level ${crew.level + 1}` : ''
    const collected = `Collected ${crew.collected} / ${crew.totalItems}`
    const stats = `🏆 Milestones ${data.earned} / ${total} · 🎒 ${collected}${crew.streak > 0 ? ` · 🔥 ${crew.streak}-day streak` : ''}`
    const roleLine = data.roles
      .slice(0, 6)
      .map(r => `${r.label} Lv ${r.level}`)
      .join(' · ')

    return (
      <Box key="goals" flexDirection="column" gap={plan.gap}>
        <Box key="goals-hero" flexDirection="column">
          <Text weight="bold" maxLines={1} wrap="truncate-end">
            ⭐ Crew level {crew.level} · {rank}
          </Text>
          <Text maxLines={1} wrap="truncate-end">
            {`${textBar(crew.progress, 12)} ${groupDigits(crew.into)} / ${groupDigits(crew.needed)} XP${plan.heroLines === 3 ? left : ` · ${collected}`}`}
          </Text>
          {plan.heroLines === 3 ? (
            <Text dimColor maxLines={1} wrap="truncate-end">
              {stats}
            </Text>
          ) : null}
        </Box>
        <Box key="goals-unlocks" flexDirection="column">
          <Text weight="bold" dimColor maxLines={1}>
            NEXT UNLOCKS
          </Text>
          {data.closest.length === 0 ? (
            <Text dimColor maxLines={1} wrap="truncate-end">
              Every item is unlocked. Legend!
            </Text>
          ) : (
            data.closest.slice(0, plan.unlockLines).map((u, i) => (
              <Text key={`goals-unlock-${u.role}-${u.itemId}`} maxLines={1} wrap="truncate-end">
                {`${i === 0 ? '▸' : ' '} ${u.emoji} `}
                <Text weight="bold">{u.label}</Text>
                <Text color={TIER_COLORS[u.tier].main}>{` · ${TIER_LABELS[u.tier]} `}</Text>
                {`${textBar(u.progress, 6)} ${Math.round(u.progress * 100)}% · ${unlockRequirement(u)}`}
              </Text>
            ))
          )}
          {plan.isTip ? (
            <Text key="goals-tip" dimColor maxLines={1} wrap="truncate-end">
              {goalsTip(data)}
            </Text>
          ) : null}
        </Box>
        <Box key="goals-trophies" flexDirection="column">
          <Box key="goals-shelf-header" flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="bold" dimColor maxLines={1}>
              MILESTONES {data.earned} / {total}
            </Text>
            {pages > 1 ? (
              <Box key="goals-pager" flexDirection="row" columnGap={1}>
                {chip('trophies-prev', '◀', () => (page > 0 ? kit.turn('goals-trophies', page - 1) : undefined), { dim: page <= 0 })}
                <Text tabular dimColor>
                  {page + 1} / {pages}
                </Text>
                {chip('trophies-next', '▶', () => (page < pages - 1 ? kit.turn('goals-trophies', page + 1) : undefined), { dim: page >= pages - 1 })}
              </Box>
            ) : null}
          </Box>
          {plan.lines.slice(page * plan.shelfLines, page * plan.shelfLines + plan.shelfLines).map((line, n) => (
            <Text key={`goals-shelf-${n}`} maxLines={1} wrap="truncate-end">
              {line.map((i, k) => {
                const m = order[i]!

                return (
                  <Text key={m.id} color={m.isDone ? GOLD.main : undefined} weight={m.isDone ? 'bold' : undefined} dimColor={!m.isDone}>
                    {`${k > 0 ? '   ' : ''}${trophyText(m)}`}
                  </Text>
                )
              })}
            </Text>
          ))}
        </Box>
        {plan.isRoles ? (
          <Text key="goals-roles" dimColor maxLines={1} wrap="truncate-end">
            XP BY ROLE · {roleLine}
          </Text>
        ) : null}
        {moddedLine}
      </Box>
    )
  }

  // ---- Svg surfaces: the art ----
  const plan = planGoals(mode, kit.columns, kit.rows, data)
  if (!plan) return undefined
  const dim = THEME.textDim
  const perPage = Math.max(1, plan.perRow * plan.shelfRows)
  const pages = Math.max(1, Math.ceil(order.length / perPage))
  const page = Math.min(pages - 1, Math.max(0, kit.page('goals-trophies')))
  // The switcher's view: stored as its index in GOALS_VIEWS + 1 (0: none yet, the next unlocks: what the screen is for).
  const stored = GOALS_VIEWS[kit.page('goals-view') - 1]
  const view: GoalsView | undefined =
    plan.tabs.length === 0 ? undefined : stored && plan.tabs.includes(stored) ? stored : plan.tabs.includes('unlocks') ? 'unlocks' : plan.tabs[0]
  const shows = (v: GoalsView): boolean => !view || view === v || (v === 'crew' && plan.isTwo)

  const title = (key: string, text: string, right?: string) => (
    <Text key={key} size="caption" weight="bold" color={dim} maxLines={1} wrap="truncate-end">
      {text}
      {right ? <Text color={GOLD.glow}>{`  ${right}`}</Text> : null}
    </Text>
  )
  const dots = pageDotsSvg({ pages, page })
  const pager =
    pages > 1 ? (
      <Box key="goals-pager" flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
        {chip('trophies-prev', '◀', () => (page > 0 ? kit.turn('goals-trophies', page - 1) : undefined), { dim: page <= 0 })}
        <Svg source={dots} width={svgWidth(dots)} height={PAGE_DOTS_HEIGHT} alt={`Page ${page + 1} of ${pages}`} />
        {chip('trophies-next', '▶', () => (page < pages - 1 ? kit.turn('goals-trophies', page + 1) : undefined), { dim: page >= pages - 1 })}
      </Box>
    ) : null

  // The hero.
  const hero =
    plan.hero === 'compact' ? (
      <Box key="goals-hero" flexDirection="row" alignItems="center" columnGap={2}>
        <Svg source={crewEmblemSvg({ level: crew.level, progress: crew.progress, size: EMBLEM })} width={EMBLEM} height={EMBLEM} alt={heroAlt(data)} />
        <Box flexDirection="column" flexShrink={1}>
          <Text weight="bold" color={THEME.text} maxLines={1} wrap="truncate-end">
            Crew level {crew.level} · {rank}
          </Text>
          <Text size="caption" weight="semibold" color={GOLD.glow} maxLines={1} wrap="truncate-end">
            {`${groupDigits(crew.into)} / ${groupDigits(crew.needed)} XP`}
          </Text>
          <Text size="caption" color={dim} maxLines={1} wrap="truncate-end">
            {`Milestones ${data.earned} / ${total} · Collected ${crew.collected} / ${crew.totalItems}`}
          </Text>
        </Box>
      </Box>
    ) : (
      (() => {
        const o = { level: crew.level, progress: crew.progress, into: crew.into, needed: crew.needed, rank, width: plan.heroW, stats: plan.hero === 'bare' ? [] : crewStats(data) }

        return <Svg key="goals-hero" source={crewHeroSvg(o)} width={plan.heroW} height={crewHeroHeight(o)} alt={heroAlt(data)} />
      })()
    )

  // XP by role: the most played, as level chips, the rows balanced (2 + 2, not 3 + 1).
  const shownRoles = data.roles.slice(0, plan.roles)
  const roleRows: GoalRole[][] = []
  const perRoleRow = Math.max(1, Math.ceil(shownRoles.length / Math.max(1, Math.ceil(shownRoles.length / plan.rolePerRow))))
  for (let i = 0; i < shownRoles.length; i += perRoleRow) roleRows.push(shownRoles.slice(i, i + perRoleRow))
  const roles =
    shownRoles.length > 0 ? (
      <Box key="goals-roles" flexDirection="column">
        {title('goals-roles-title', 'XP BY ROLE')}
        <Box flexDirection="column" gap={1}>
          {roleRows.map((row, n) => (
            <Box key={`goals-roles-${n}`} flexDirection="row" columnGap={1}>
              {row.map(r => (
                <Svg
                  key={`goals-role-${r.role}`}
                  source={roleLevelSvg({ level: r.level, label: r.label, progress: r.progress, color: r.color, width: plan.roleW })}
                  width={plan.roleW}
                  height={ROLE_CHIP_HEIGHT}
                  alt={`${r.label}: level ${r.level}, ${r.rank}${r.isHere ? ' (the role being dressed)' : ''}`}
                />
              ))}
            </Box>
          ))}
        </Box>
      </Box>
    ) : null

  // The next unlocks: showcase cards, the closest first.
  const cardRow =
    data.closest.length === 0 ? (
      <Text key="goals-cards" size="caption" color={dim} maxLines={1} wrap="truncate-end">
        {data.isAllUnlocked ? 'Every item is unlocked. Legend!' : 'Nothing to unlock right now.'}
      </Text>
    ) : (
      <Box key="goals-cards" flexDirection="row" columnGap={1}>
        {data.closest.slice(0, plan.cards).map((u, i) => {
          const requirement = unlockRequirement(u)

          return (
            <Svg
              key={`goals-card-${u.role}-${u.itemId}`}
              source={unlockCardSvg({ itemThumb: itemSvg(u.itemId, 2), tier: u.tier, name: u.label, requirement, progress: u.progress, width: plan.cardW, highlight: i === 0 })}
              width={plan.cardW}
              height={UNLOCK_CARD_HEIGHT}
              alt={`${i === 0 ? 'Next up' : 'Next unlock'}: ${u.label}, ${TIER_LABELS[u.tier]}, ${Math.round(u.progress * 100)}%: ${requirement}`}
            />
          )
        })}
      </Box>
    )
  // How XP is earned: under the crew in two columns (a few lines), under the cards in one (a line).
  const tip = plan.isTip ? (
    <Text key="goals-tip" size="caption" color={dim} maxLines={plan.isTwo ? GOALS_TIP_LINES : 1} wrap="truncate-end">
      {goalsTip(data)}
    </Text>
  ) : null
  const unlocksTip = plan.isTwo ? null : tip
  const unlocks =
    view && !unlocksTip ? (
      cardRow
    ) : (
      <Box key="goals-unlocks" flexDirection="column">
        {view ? null : title('goals-unlocks-title', 'NEXT UNLOCKS')}
        {cardRow}
        {unlocksTip}
      </Box>
    )

  // The trophy shelf: earned medals first, a page at a time.
  const onPage = order.slice(page * perPage, page * perPage + perPage)
  const shelfRows: GoalMilestone[][] = []
  for (let i = 0; i < onPage.length; i += plan.perRow) shelfRows.push(onPage.slice(i, i + plan.perRow))
  const shelf = (
    <Box key="goals-shelf" flexDirection="column" backgroundColor={THEME.panel} paddingX={1}>
      {shelfRows.map((row, n) => (
        <Box key={`goals-shelf-${n}`} flexDirection="row" justifyContent="center" columnGap={1}>
          {row.map(m => {
            const detail = milestoneDetail(m)

            return (
              <Svg
                key={`goals-trophy-${m.id}`}
                source={trophySvg({ earned: m.isDone, progress: m.progress, itemThumb: m.items[0] ? itemSvg(m.items[0].id, 2) : undefined, label: m.label, detail: m.isDone ? undefined : detail, width: TROPHY_W })}
                width={TROPHY_W}
                height={trophyHeight(TROPHY_W)}
                alt={`${m.label}: ${m.isDone ? 'earned' : detail}. ${m.hint}`}
              />
            )
          })}
        </Box>
      ))}
    </Box>
  )
  const trophies = view ? shelf : (
    <Box key="goals-trophies" flexDirection="column">
      <Box key="goals-shelf-header" flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
        {title('goals-shelf-title', 'MILESTONES', `${data.earned} / ${total}`)}
        {pager}
      </Box>
      {shelf}
    </Box>
  )

  const switcher = view ? (
    <Box key="goals-switch" flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
      <Box flexDirection="row" alignItems="center" columnGap={1}>
        {plan.tabs.map(v => chip(`goals-view-${v}`, goalsTabLabel(v, data, plan.isShortTabs), () => kit.turn('goals-view', GOALS_VIEWS.indexOf(v) + 1), { active: v === view }))}
      </Box>
      {view === 'trophies' && !plan.isPagerBelow ? pager : null}
    </Box>
  ) : null
  // A narrow column: the shelf's pager on a line of its own, under the switcher.
  const pagerLine = view === 'trophies' && plan.isPagerBelow ? pager : null

  const crewPart = [shows('crew') ? hero : null, shows('crew') ? roles : null, plan.isTwo ? tip : null]
  const goalsPart = [switcher, shows('unlocks') ? unlocks : null, shows('trophies') ? trophies : null, pagerLine]
  const main = plan.isTwo ? (
    <Box key="goals-columns" flexDirection="row" gap={SIZES[mode].gap} alignItems="flex-start">
      <Box key="goals-left" flexDirection="column" gap={1} width={plan.leftCols} flexShrink={0}>
        {crewPart}
      </Box>
      <Box key="goals-right" flexDirection="column" gap={view ? 1 : 0} flexGrow={1} flexShrink={1}>
        {[goalsPart[0], goalsPart[3], goalsPart[1], goalsPart[2]]}
      </Box>
    </Box>
  ) : (
    <Box key="goals-column" flexDirection="column" gap={1}>
      {view ? [switcher, pagerLine, ...crewPart, goalsPart[1], goalsPart[2]] : [...crewPart, goalsPart[1], goalsPart[2]]}
    </Box>
  )

  return (
    <Box key="goals" flexDirection="column" gap={1}>
      {main}
      {moddedLine}
    </Box>
  )
}
