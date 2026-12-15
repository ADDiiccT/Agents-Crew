// The Goals screen's data: the crew, the unlocks, the roles and the milestones, gathered from the progress (goalsData).

import type { RoleStyle } from '../../types'
import { lookEmoji } from '../art'
import { lookOf } from '../looks'
import { styleOf } from '../roles'
import { UNLOCKS, progressText } from '../unlocks'
import { ALL_ITEMS, ITEM_BY_ID } from '../wardrobe/index'
import type { Item, Tier, UnlockId } from '../wardrobe/canvas'
import { LEVEL_FOR_TIER, crewLevelInfo, itemAvailable, levelInfo, milestoneFraction, nextUnlocks, dayKey, rankFor, roleXp, streakInfo, tierOf, totalXp, xpByRole, xpForLevel } from '../xp'
import type { XpContext } from '../xp'
import { moddedWhat } from '../seal'

// ---------------------------------------------------------------- the Goals screen's data

/** One of the closest unlocks across roles. */
export type GoalUnlock = {
  itemId: string
  label: string
  emoji: string
  tier: Tier
  /** The role whose level opens it; '' for a milestone's item (open to every role once earned). */
  role: string
  /** What to do: 'Reach Explorer level 5 (now 3)', a milestone's hint. */
  how: string
  /** The few words above its bar: '7 / 10 runs', '320 / 560 XP'. */
  barLabel: string
  progress: number
}

/** A role's level and XP. */
export type GoalRole = {
  role: string
  label: string
  color: string
  emoji: string
  level: number
  rank: string
  into: number
  needed: number
  progress: number
  /** The role being dressed. */
  isHere: boolean
}

/** A legendary milestone and the items it opens. */
export type GoalMilestone = {
  id: UnlockId
  label: string
  hint: string
  isDone: boolean
  progress: number
  /** Its count so far ('7 / 10'), '' when earned or when it has none. */
  count: string
  items: { id: string; label: string; emoji: string }[]
}

/** Everything the Goals screen shows, worked out from the crew's progress (goalsData). */
export type GoalsData = {
  crew: {
    level: number
    into: number
    needed: number
    progress: number
    totalXp: number
    /** Items open to at least one role, of all items. */
    collected: number
    totalItems: number
    /** Days in a row, when 2 or more and still alive; else 0. */
    streak: number
  }
  /** Saved progress changed outside the mod ('Modded'), or null. */
  modded: { since: string; what: string } | null
  /** The closest unlocks, closest first (8 at most). */
  closest: GoalUnlock[]
  /** No unlock has any progress yet. */
  isNothingClose: boolean
  /** Every item is unlocked. */
  isAllUnlocked: boolean
  /** Every role with XP (and the one being dressed), the most played first. */
  roles: GoalRole[]
  /** Every milestone: the nearest first, earned ones last. */
  milestones: GoalMilestone[]
  earned: number
  /** One line on how XP is earned (shown under the next unlocks where it fits). */
  howToEarn: string
}

/**
 * The Goals screen's data: the crew's level, the closest unlocks across
 * roles, each role's XP, the legendary milestones. Pure: from the XP context
 * (progress, unlocks, history, the crew), the saved styles and the role being
 * dressed.
 */
export function goalsData(o: {
  ctx: XpContext
  styles: Record<string, RoleStyle>
  xpRole: string
  now: number
  modded?: { since: number; keys: string[] } | null
}): GoalsData {
  const { ctx, styles: allStyles, xpRole } = o
  const crewInfo = crewLevelInfo(totalXp(ctx.progress))
  const roles = [...new Set([...Object.keys(allStyles), ...Object.keys(xpByRole(ctx.progress))])]
  const collected = ALL_ITEMS.filter(item => roles.some(r => itemAvailable(item.id, r, ctx))).length
  const streak = streakInfo(ctx.progress, o.now)
  const milestoneCtx = { history: ctx.history ?? [], crew: ctx.crew ?? [] }
  const barLabel = (item: Item, role: string): string => {
    if (item.unlock) return progressText(item.unlock, milestoneCtx) || 'Not yet'
    const tier = tierOf(item.id)
    if (tier !== 'rare' && tier !== 'epic') return ''

    return `${roleXp(ctx.progress, role)} / ${xpForLevel(LEVEL_FOR_TIER[tier])} XP`
  }

  // The closest unlocks across roles: each role's two nearest, then every milestone's item, nearest first;
  // an item two roles are near shows once (the nearer).
  const candidates: { itemId: string; role: string; text: string; progress: number }[] = []
  for (const r of roles) {
    for (const u of nextUnlocks(r, ctx, 40).filter(u => !ITEM_BY_ID.get(u.itemId)?.unlock).slice(0, 2)) candidates.push({ ...u, role: r })
  }
  for (const u of nextUnlocks(xpRole, ctx, 200).filter(u => ITEM_BY_ID.get(u.itemId)?.unlock)) candidates.push({ ...u, role: '' })
  const closest = candidates
    .sort((a, b) => b.progress - a.progress)
    .filter((u, i, all) => all.findIndex(o => o.itemId === u.itemId) === i)
    .slice(0, 8)
    .flatMap((u): GoalUnlock[] => {
      const item = ITEM_BY_ID.get(u.itemId)
      if (!item) return []

      return [
        {
          itemId: item.id,
          label: item.label,
          emoji: item.emoji,
          tier: tierOf(item.id),
          role: u.role,
          how: item.unlock ? UNLOCKS[item.unlock].hint : u.text,
          barLabel: barLabel(item, u.role),
          progress: u.progress,
        },
      ]
    })

  // Roles never played stay out of 'XP by role' (the one being dressed stays in).
  const byXp = roles.filter(r => r === xpRole || roleXp(ctx.progress, r) > 0).sort((a, b) => roleXp(ctx.progress, b) - roleXp(ctx.progress, a))
  const milestones = (Object.keys(UNLOCKS) as UnlockId[])
    .map((id, order) => ({ id, order, isDone: ctx.unlocked.includes(id), frac: ctx.unlocked.includes(id) ? 1 : milestoneFraction(id, ctx) }))
    .sort((a, b) => Number(a.isDone) - Number(b.isDone) || b.frac - a.frac || a.order - b.order)
    .map(
      (m): GoalMilestone => ({
        id: m.id,
        label: UNLOCKS[m.id].label,
        hint: UNLOCKS[m.id].hint,
        isDone: m.isDone,
        progress: m.frac,
        count: m.isDone ? '' : progressText(m.id, milestoneCtx),
        items: ALL_ITEMS.filter(item => item.unlock === m.id).map(item => ({ id: item.id, label: item.label, emoji: item.emoji })),
      }),
    )

  return {
    crew: {
      level: crewInfo.level,
      into: crewInfo.into,
      needed: crewInfo.needed,
      progress: crewInfo.progress,
      totalXp: totalXp(ctx.progress),
      collected,
      totalItems: ALL_ITEMS.length,
      streak: streak.alive && streak.count >= 2 ? streak.count : 0,
    },
    modded: o.modded ? { since: dayKey(o.modded.since), what: moddedWhat(o.modded) } : null,
    closest,
    isNothingClose: closest.length > 0 && closest.every(u => u.progress === 0),
    isAllUnlocked: candidates.length === 0,
    roles: byXp.map(r => {
      const s = styleOf(r, allStyles)
      const info = levelInfo(roleXp(ctx.progress, r))

      return {
        role: r,
        label: s.label,
        color: s.color,
        emoji: lookEmoji(lookOf(s)),
        level: info.level,
        rank: rankFor(info.level),
        into: info.into,
        needed: info.needed,
        progress: info.progress,
        isHere: r === xpRole,
      }
    }),
    milestones,
    earned: milestones.filter(m => m.isDone).length,
    howToEarn: 'How to earn XP: +40 per finished agent, plus bonuses for tokens, first runs and streaks.',
  }
}
