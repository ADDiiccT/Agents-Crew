export type Hat =
  | 'pith'
  | 'hardhat'
  | 'cap'
  | 'wig'
  | 'deerstalker'
  | 'party'
  | 'wizard'
  | 'crown'
  | 'none'

/**
 * A full character: one wardrobe item id per slot (see hooks/wardrobe/canvas.ts),
 * or 'none' for an empty slot. `body` and `eyes` are never 'none'.
 */
export type Look = {
  body: string
  eyes: string
  mouth: string
  face: string
  hat: string
  outfit: string
  back: string
  prop: string
  pet: string
  background: string
  effect: string
}

/** How one role looks: its label, hat, accent color and name pool. */
export type RoleStyle = {
  label: string
  /** The legacy hat; the terminal's emoji when no `look` is set. A role with a `look` keeps it in step. */
  hat: Hat
  /** The full character; absent on styles saved before the dressing room, which then derive one from `hat`. */
  look?: Look
  /** Small per-agent touches (accent shade, a mix-in item) so two agents of a role differ; on when absent. */
  variety?: boolean
  /** Item ids an agent of this role may wear in place of the look's item for that slot, picked per agent. */
  mixins?: string[]
  color: string
  names: string[]
  /** A toast shows once when one agent of this role passes this cost, in USD; absent for none. */
  costLimitUsd?: number
}

export type CrewStatus =
  | 'pending'
  | 'running'
  | 'waiting'
  | 'idle'
  | 'completed'
  | 'failed'
  | 'killed'

/** One agent or subagent as the crew pane shows it. */
export type CrewAgent = {
  id: string
  type: string
  role: string
  name: string
  description: string
  status: CrewStatus
  steps: number
  current: string
  recent: string[]
  summary: string
  startedAt: number
  endedAt: number | null
  tokensIn: number
  tokensOut: number
  /** Cached input tokens read / written so far (already counted in tokensIn); absent before they were tracked. */
  cacheRead?: number
  cacheWrite?: number
  costUsd: number
  model: string
  /** The effort the agent's requests carry: a level or a number; absent or '' when none is sent. */
  effort?: string
  /** Set once this agent's cost alert has been shown. */
  warned?: boolean
  /** Set once the engine has listed this agent; only a listed agent that disappears counts as stopped. */
  listed?: boolean
  /** A workflow script's agent: never listed by the engine, ended by its own turn.complete. */
  workflow?: boolean
}

/** A finished agent as the crew history keeps it, across sessions. */
export type HistoryEntry = {
  id: string
  name: string
  role: string
  type: string
  description: string
  status: CrewStatus
  model: string
  effort: string
  steps: number
  tokensIn: number
  tokensOut: number
  costUsd: number
  /** Cached input tokens read / written (both already inside tokensIn); 0 for runs saved before they were kept. */
  cacheRead: number
  cacheWrite: number
  /** The project folder's name ('' when unknown). */
  project: string
  startedAt: number
  endedAt: number
}

/** How much of each run's task text the crew history keeps and shows: all, the first 40 characters, or none. */
export type TaskPrivacy = 'off' | 'short' | 'hidden'

/** Totals for a set of runs (a day, or a day's slice by model, role or project). */
export type HistoryBucket = {
  runs: number
  completed: number
  /** Any status other than 'completed'. */
  failed: number
  tokens: number
  cacheRead: number
  costUsd: number
  durationMs: number
}

/** One local day of runs: its totals and the slices by raw model id, role and project. */
export type DayTotals = HistoryBucket & {
  /** Local YYYY-MM-DD. */
  day: string
  tokensIn: number
  tokensOut: number
  cacheWrite: number
  byModel: Record<string, HistoryBucket>
  byRole: Record<string, HistoryBucket>
  byProject: Record<string, HistoryBucket>
}

/** The cost analytics' daily rollups, plus the ids already counted (the last ~2000), so counting twice is harmless. */
export type DaysRecord = { days: DayTotals[]; seen: string[] }

/**
 * A role's unsaved dressing-room changes, kept in memory until Save (never in
 * the store): the look and mix-ins shown, and a pasted code's color and label.
 */
export type StyleDraft = {
  look: Look
  mixins: string[]
  color?: string
  label?: string
}

/** What the dressing room needs of the crew: changes only when an agent starts, ends or changes type or effort. */
export type CrewDigest = {
  /** Each agent type on the crew, once. */
  types: string[]
  /** Agents working now. */
  running: number
  /** Whether an agent on the crew runs at max effort. */
  maxEffort: boolean
}

/** The XP one finished agent earned (hooks/xp.ts `Award`). */
export type XpAward = { role: string; xp: number; at: number; why: string[] }

/** Crew progression (hooks/xp.ts `Progress`): one award per finished agent, by id. */
export type XpProgress = {
  awards: Record<string, XpAward>
  firsts: string[]
  streak: { day: string; count: number }
  /** XP of old awards folded away (hooks/xp.ts `Banked`); absent until the first compaction. */
  banked?: { before: number; xp: Record<string, number> }
}

declare module 'claude-code' {
  interface PluginState {
    'agent-crew': {
      crew: Shaped<CrewAgent[]>
      styles: Shaped<Record<string, RoleStyle>>
      typical: Record<string, number>
      expanded: string[]
      editRole: string
      autoOpened: boolean
      nameCounts: Record<string, number>
      compact: boolean
      confirmClear: boolean
      dismissed: string[]
      history: Shaped<HistoryEntry[]>
      /** History: how much task text runs keep and show (mirrors $.store 'taskPrivacy'). */
      taskPrivacy: TaskPrivacy
      /** Daily rollups for the History pane (mirrors $.store 'days'). */
      historyDays: Shaped<DaysRecord>
      /** Dressing room: the open slot tab. */
      editTab: string
      /** Dressing room: the theme filter, or 'all'. */
      themeFilter: string
      /** Dressing room: the mood the preview shows. */
      previewMood: string
      /** Dressing room: slots the dice leave alone. */
      locks: string[]
      /** Unlock ids earned so far (mirrors $.store 'unlocks'). */
      unlocked: string[]
      /** Saved looks by name (mirrors $.store 'presets'). */
      presets: Shaped<Record<string, Look>>
      /** Dressing room: the last share-code message ('' for none). */
      codeNote: string
      /** Dressing room: each role's earlier looks, oldest first, for Undo (it steps back through them). */
      undo: Shaped<Record<string, Look[]>>
      /** Dressing room: each role's unsaved changes, by role; never stored. */
      drafts: Shaped<Record<string, StyleDraft>>
      /** Dressing room: Done was pressed with unsaved changes; the Save / Discard / Keep editing strip shows in the header. */
      confirmClose: boolean
      /** Dressing room: the screen shown, 'room' (the locker), 'goals', 'presets' or 'role'. */
      roomScreen: string
      /** Dressing room: by slot (or a screen's list, 'presets' and 'mixins'), the page shown; a slot with none shows the page with its item. */
      pages: Shaped<Record<string, number>>
      /** What the dressing room reads of the crew, so agents' token counts don't redraw it. */
      crewDigest: Shaped<CrewDigest>
      /** Dressing room: tiles add or remove mix-ins instead of being worn. */
      mixinMode: boolean
      /** XP per finished agent, firsts and the streak (mirrors $.store 'progress'). */
      progress: Shaped<XpProgress>
      /** Dressing room: by '<role>:<slot>', the rare+ item ids available when that tab was last viewed (mirrors $.store 'seen'). */
      seen: Record<string, string[]>
      /** Dressing room: the items shown as NEW on the tab being viewed, kept for that visit. */
      newHere: { key: string; ids: string[] }
      /** Dressing room: a locked item being tried on in the preview ('' for none); never saved. */
      tryOn: string
      /** Dressing room: the tile pressed last, for the detail strip ('' for the worn item). */
      selectedItem: string
      /** Set when saved progress was changed outside the mod (hooks/seal.ts); null when clean. */
      modded: { since: number; keys: string[] } | null
    }
  }
}
