import { atom, read, update } from 'claude-code'
import type { AgentInfo, EngineInterface, Register } from 'claude-code'

import type { CrewAgent, CrewStatus, HistoryEntry, RoleStyle } from '../types'
import { familyTotals, modelColor, prettyEffort, prettyModel, DEFAULT_STYLES, describeCall, formatCost, formatElapsed, formatTokens, learn, pickName, progressOf, roleOf, styleOf, typicalFor } from './roles'
import { lookEmoji, lookSvg } from './art'
import type { Mood } from './art'
import { agentLook, lookOf } from './looks'
import { EDITOR, checkUnlocks, drawDressingRoom, loadWardrobe, noteCrew, noteRoomClosed, openDressingRoom, textBar } from './dressing-room'
import { awardFinished, checkSeal, loadProgress, progressToasts, sealedGet, sealedUpdate } from './state'
import { THEME, levelBadgeSvg, xpBarHeight, xpBarSvg } from './ui-art'
import { agentXpPreview, crewLevelInfo, emptyProgress, itemAvailable, levelInfo, roleXp, streakInfo, totalXp } from './xp'

const PANE = 'agent-crew'
const HISTORY = 'agent-crew-history'
const HISTORY_CAP = 200
const TITLE = 'Agent Crew'

// Change a shape tag when that value's fields change: the old value is then
// read as the initial one instead of being misread.
const crew = atom({ plugin: 'agent-crew', key: 'crew' } as const, [], { shape: 'crew-1' })
const styles = atom({ plugin: 'agent-crew', key: 'styles' } as const, DEFAULT_STYLES, { shape: 'styles-1' })
const typical = atom({ plugin: 'agent-crew', key: 'typical' } as const, {})
const expanded = atom({ plugin: 'agent-crew', key: 'expanded' } as const, [])
const autoOpened = atom({ plugin: 'agent-crew', key: 'autoOpened' } as const, false)
const nameCounts = atom({ plugin: 'agent-crew', key: 'nameCounts' } as const, {})
const compact = atom({ plugin: 'agent-crew', key: 'compact' } as const, false)
const confirmClear = atom({ plugin: 'agent-crew', key: 'confirmClear' } as const, false)
// Agents taken off the crew (Clear finished, or past the card cap): the engine
// keeps listing finished agents for a while, and these must not come back.
const dismissed = atom({ plugin: 'agent-crew', key: 'dismissed' } as const, [])
const history = atom({ plugin: 'agent-crew', key: 'history' } as const, [], { shape: 'history-1' })
const progress = atom({ plugin: 'agent-crew', key: 'progress' } as const, emptyProgress(), { shape: 'progress-1' })
const unlocked = atom({ plugin: 'agent-crew', key: 'unlocked' } as const, [])
const modded = atom({ plugin: 'agent-crew', key: 'modded' } as const, null)
const CREW_CAP = 60
/** How long a new agent may be missing from the engine's list before it counts as stopped. */
const UNLISTED_GRACE_MS = 30_000

const ENDED: CrewStatus[] = ['completed', 'failed', 'killed']
const isEnded = (a: CrewAgent): boolean => ENDED.includes(a.status)

const STATUS_WORD: Record<CrewStatus, string> = {
  pending: 'Starting',
  running: 'Working',
  waiting: 'Waiting',
  idle: 'Idle',
  completed: 'Done',
  failed: 'Failed',
  killed: 'Stopped',
}

const moodOf = (status: CrewStatus): Mood =>
  status === 'running'
    ? 'working'
    : status === 'completed'
      ? 'done'
      : status === 'failed' || status === 'killed'
        ? 'failed'
        : 'waiting'

function totals(info: AgentInfo): Pick<CrewAgent, 'tokensIn' | 'tokensOut' | 'costUsd'> {
  let tokensIn = 0
  let tokensOut = 0
  for (const u of info.usage ?? []) {
    tokensIn += u.input_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens
    tokensOut += u.output_tokens
  }

  return { tokensIn, tokensOut, costUsd: info.cost?.usd ?? 0 }
}

type $ = EngineInterface

/** Adds a card for an agent the crew has not seen yet, with a name from its role's pool. */
async function addAgent(
  $: $,
  seed: { id: string; type: string; description: string; startedAt: number; model?: string; listed?: boolean; workflow?: boolean },
): Promise<void> {
  const existing = await read($, crew)
  if (existing.some(a => a.id === seed.id)) return
  if ((await read($, dismissed)).includes(seed.id)) return

  const allStyles = await read($, styles)
  const role = roleOf(seed.type, allStyles)
  // Take the number inside the update: agents started together each get their own.
  let n = 0
  await update($, nameCounts, c => {
    const had = Object.hasOwn(c, role) ? c[role] : undefined
    n = typeof had === 'number' && Number.isFinite(had) && had >= 0 ? had : 0

    return { ...c, [role]: n + 1 }
  })

  const agent: CrewAgent = {
    id: seed.id,
    type: seed.type,
    role,
    name: pickName(styleOf(role, allStyles), n),
    description: seed.description,
    status: 'pending',
    steps: 0,
    current: 'Getting ready…',
    recent: [],
    summary: '',
    startedAt: seed.startedAt,
    endedAt: null,
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    model: seed.model ?? '',
    effort: '',
    ...(seed.listed ? { listed: true } : {}),
    ...(seed.workflow ? { workflow: true } : {}),
  }
  let dropped: string[] = []
  await update($, crew, list => {
    if (list.some(a => a.id === agent.id)) return list
    const next = [agent, ...list]
    // Past the cap, finished cards go first, oldest first.
    while (next.length > CREW_CAP) {
      const at = next.map(isEnded).lastIndexOf(true)
      next.splice(at < 0 ? next.length - 1 : at, 1)
    }
    dropped = [agent, ...list].filter(a => !next.includes(a)).map(a => a.id)

    return next
  })
  await noteCrew($)
  if (dropped.length > 0) await dismiss($, dropped)

  if (!(await read($, autoOpened))) {
    await update($, autoOpened, () => true)
    void $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)
  }
}

async function dismiss($: $, ids: string[]): Promise<void> {
  await update($, dismissed, list => [...ids.filter(id => !list.includes(id)), ...list].slice(0, 500))
}

/**
 * A workflow's agent is never in the engine's list: its own turn.complete ends
 * its card, archives it and awards its XP, once.
 */
async function endWorkflowAgent($: $, id: string, isAborted: boolean): Promise<void> {
  // Most turns are not a workflow agent's end: write nothing for them.
  if (!(await read($, crew)).some(a => a.id === id && a.workflow && !isEnded(a))) return
  const now = await $.clock.now()
  let ended: CrewAgent | undefined
  await update($, crew, list => {
    ended = undefined
    const i = list.findIndex(a => a.id === id && a.workflow && !isEnded(a))
    if (i < 0) return list
    const next = [...list]
    ended = { ...list[i]!, status: isAborted ? 'killed' : 'completed', endedAt: now }
    next[i] = ended

    return next
  })
  await noteCrew($)
  if (!ended) return
  const allStyles = await read($, styles)
  const entries = await archive($, [ended])
  const events = await awardFinished($, entries, now)
  for (const text of progressToasts(events, role => styleOf(role, allStyles).label)) $.ui.toast(text)
}

/** Reads every agent's status, tokens and cost from the engine into the crew. */
async function sync($: $): Promise<void> {
  const before = await read($, crew)
  const infos = await $.agent.list()
  if (infos.length === 0 && before.every(isEnded)) return

  const gone = new Set(await read($, dismissed))
  for (const info of infos) {
    if (!before.some(a => a.id === info.id) && !gone.has(info.id)) {
      await addAgent($, { id: info.id, type: info.type, description: info.description, startedAt: info.startTime, listed: true })
    }
  }

  const now = await $.clock.now()
  const allStyles = await read($, styles)
  const byId = new Map(infos.map(info => [info.id, info]))
  // Agents that ended in this pass, and agents that passed their role's cost
  // alert, by id: a retried update runs `refresh` again, and each must count once.
  const ended = new Map<string, CrewAgent>()
  const alerts = new Map<string, CrewAgent>()
  // Agents that turned completed in this pass, by id: a retried update runs
  // `refresh` again, and an agent must count toward `typical` once.
  const finished = new Map<string, CrewAgent>()

  // Returns the same object for an agent whose fields did not change, so an
  // unchanged list is recognised and nothing is written or redrawn.
  const refresh = (agent: CrewAgent): CrewAgent => {
    const info = byId.get(agent.id)
    if (!info) {
      if (isEnded(agent)) return agent
      // Not listed yet: just started (the list was read a moment ago), or a
      // workflow's agent, which the engine never lists (turn.complete ends it).
      if (agent.workflow) return agent
      if (!agent.listed && now - agent.startedAt < UNLISTED_GRACE_MS) return agent
      // Listed before and gone now (a resumed session, a reload): how it ended
      // is unknown, so it is shown as stopped rather than as a success.
      const lost = { ...agent, status: 'killed' as const, endedAt: agent.endedAt ?? now }
      ended.set(lost.id, lost)

      return lost
    }
    const status = info.status as CrewStatus
    const summary = info.label && info.label !== info.description ? info.label.split('\n')[0]!.slice(0, 140) : ''
    const next: CrewAgent = {
      ...agent,
      listed: true,
      ...totals(info),
      status,
      summary,
      model: info.lastRequest?.model ?? info.model ?? agent.model,
      effort: String(info.lastRequest?.effort ?? info.effort ?? agent.effort ?? ''),
      endedAt: ENDED.includes(status) ? (agent.endedAt ?? now) : null,
    }
    if (status === 'completed' && agent.status !== 'completed') finished.set(next.id, next)
    if (isEnded(next) && !isEnded(agent)) ended.set(next.id, next)
    const limit = styleOf(agent.role, allStyles).costLimitUsd
    if (limit !== undefined && limit > 0 && next.costUsd > limit && !agent.warned) {
      next.warned = true
      alerts.set(next.id, next)
    }

    return JSON.stringify(next) === JSON.stringify(agent) ? agent : next
  }

  const latest = await read($, crew)
  const isChanged = latest.some(agent => refresh(agent) !== agent)
  if (isChanged) {
    await update($, crew, list => {
      finished.clear()
      ended.clear()
      alerts.clear()
      const next = list.map(refresh)

      return next.every((agent, i) => agent === list[i]) ? list : next
    })
  }
  await noteCrew($)

  if (finished.size > 0) {
    await update($, typical, t => {
      const out = { ...t }
      for (const a of finished.values()) if (a.steps > 0) out[a.role] = learn(out[a.role], a.steps)

      return out
    })
    await $.store.set('typical', await read($, typical))
  }

  for (const a of alerts.values()) {
    const style = styleOf(a.role, allStyles)
    $.ui.toast(`${a.name} (${style.label}) passed its ${formatCost(style.costLimitUsd ?? 0)} cost alert: now ${formatCost(a.costUsd)}`)
  }

  if (ended.size > 0) {
    const entries = await archive($, [...ended.values()])
    const events = await awardFinished($, entries, now)
    for (const text of progressToasts(events, role => styleOf(role, allStyles).label)) $.ui.toast(text)
  }
  await checkUnlocks($)
}

/** Keeps finished agents in the crew history, newest first, across sessions. */
async function archive($: $, agents: CrewAgent[]): Promise<HistoryEntry[]> {
  const entries: HistoryEntry[] = agents.map(a => ({
    id: a.id,
    name: a.name,
    role: a.role,
    type: a.type,
    description: a.description,
    status: a.status,
    model: a.model,
    effort: a.effort ?? '',
    steps: a.steps,
    tokensIn: a.tokensIn,
    tokensOut: a.tokensOut,
    costUsd: a.costUsd,
    startedAt: a.startedAt,
    endedAt: a.endedAt ?? a.startedAt,
  }))
  // Sessions share the store: merge into what it holds now, under its version,
  // so one session's write never drops what another archived.
  const merge = (list: readonly HistoryEntry[]): HistoryEntry[] => {
    const fresh = entries.filter(e => !list.some(h => h.id === e.id))

    return [...fresh, ...list].sort((x, y) => y.endedAt - x.endedAt).slice(0, HISTORY_CAP)
  }
  const stored = await sealedUpdate($, 'history', held => merge(Array.isArray(held) ? (held as HistoryEntry[]) : []))
  await update($, history, list => {
    const ids = new Set(stored.map(h => h.id))

    return [...stored, ...list.filter(h => !ids.has(h.id))].sort((x, y) => y.endedAt - x.endedAt).slice(0, HISTORY_CAP)
  })

  return entries
}

async function openHistory($: $): Promise<void> {
  await update($, confirmClear, () => false)
  await $.ui.open({ id: HISTORY, title: 'Agent Crew · History' })
}

function formatWhen(ms: number): string {
  try {
    return new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace('T', ' ')
  }
}

/** The file whose presence keeps the pane on in the session's project folder. */
async function autoMarker($: $): Promise<string> {
  return `${await $.session.root()}/.claude/crew-auto`
}

async function autoOn($: $): Promise<boolean> {
  try {
    await $.fs.stat(await autoMarker($))

    return true
  } catch {
    return false
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const STATUSES: readonly string[] = ['pending', 'running', 'waiting', 'idle', 'completed', 'failed', 'killed']
const num0 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** Saved styles as valid styles: entries that are not objects are dropped (roles.styleOf fills missing fields). */
function cleanStyles(raw: unknown): Record<string, RoleStyle> {
  const out: Record<string, RoleStyle> = {}
  if (!isObj(raw)) return out
  for (const [role, style] of Object.entries(raw)) if (role && role !== '__proto__' && isObj(style)) out[role] = style as unknown as RoleStyle

  return out
}

/** Saved history as valid entries: anything without an id is dropped, other fields default. */
function cleanHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return []
  const out: HistoryEntry[] = []
  for (const h of raw) {
    if (!isObj(h) || typeof h.id !== 'string' || !h.id) continue
    const startedAt = num0(h.startedAt)
    out.push({
      id: h.id,
      name: str(h.name) || 'Agent',
      role: str(h.role) || 'other',
      type: str(h.type),
      description: str(h.description),
      status: (STATUSES.includes(str(h.status)) ? h.status : 'killed') as CrewStatus,
      model: str(h.model),
      effort: str(h.effort),
      steps: num0(h.steps),
      tokensIn: num0(h.tokensIn),
      tokensOut: num0(h.tokensOut),
      costUsd: num0(h.costUsd),
      startedAt,
      endedAt: num0(h.endedAt) || startedAt,
    })
  }

  return out
}

/** Saved step counts by role: only positive, finite numbers. */
function cleanTypical(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!isObj(raw)) return out
  for (const [role, n] of Object.entries(raw)) if (role !== '__proto__' && typeof n === 'number' && Number.isFinite(n) && n > 0) out[role] = n

  return out
}

/** Reads what earlier sessions saved; anything malformed is cleaned, so a bad save never breaks the panes. */
async function loadSaved($: $): Promise<void> {
  // Signs values saved before the seal existed, and checks every one (hooks/seal.ts).
  await checkSeal($).catch(() => undefined)
  const savedStyles = cleanStyles(await sealedGet($, 'styles').catch(() => undefined))
  if (Object.keys(savedStyles).length > 0) await update($, styles, () => ({ ...DEFAULT_STYLES, ...savedStyles }))
  const savedTypical = cleanTypical(await $.store.get('typical').catch(() => undefined))
  if (Object.keys(savedTypical).length > 0) await update($, typical, () => savedTypical)
  const savedCompact = await $.store.get('compact').catch(() => undefined)
  if (typeof savedCompact === 'boolean') await update($, compact, () => savedCompact)
  const savedHistory = cleanHistory(await sealedGet($, 'history').catch(() => undefined))
  if (savedHistory.length > 0) {
    await update($, history, list => {
      const ids = new Set(list.map(h => h.id))

      return [...list, ...savedHistory.filter(h => !ids.has(h.id))].sort((x, y) => y.endedAt - x.endedAt).slice(0, HISTORY_CAP)
    })
  }

  await loadWardrobe($).catch(() => undefined)
  // XP for work done before XP existed (or in another session), with no toasts.
  await loadProgress($, await read($, history)).catch(() => undefined)
  await checkUnlocks($).catch(() => undefined)
}

/** The 'Modded' badge's color: saved progress was changed outside the mod (hooks/seal.ts). */
const MODDED_COLOR = '#f5a524'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'crew', description: 'Show the Agent Crew pane: your agents and subagents, live' })
    await $.command.register({ name: 'crew-style', description: 'Open the dressing room: dress each agent role, pick colors, names and cost alerts, save and share looks' })
    await $.command.register({ name: 'crew-history', description: 'Show the agents that finished, across sessions, with their tokens and cost' })
    await $.command.register({ name: 'crew-auto', description: 'Turn auto-open on or off: open Agent Crew whenever a session starts in this folder' })

    // Timers first, so a store that fails to load never leaves the crew frozen.
    $.clock.every(2000, () => sync($).catch(() => undefined))
    // A hand edit made while the session runs shows within half a minute.
    $.clock.every(30_000, () => checkSeal($).catch(() => undefined))
    await loadSaved($).catch(() => undefined)
    await noteCrew($).catch(() => undefined)
    void sync($).catch(() => undefined)

    // Always on in a folder: a `.claude/crew-auto` file there opens the pane at start.
    if (await autoOn($).catch(() => false)) void $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)

    return next(e)
  })

  on('command.run', { command: 'crew-auto' }, async $ => {
    const marker = await autoMarker($)
    if (await autoOn($)) {
      await $.fs.remove(marker)

      return { text: 'Agent Crew no longer opens automatically in this folder. Turn it back on with /crew-auto.' }
    }
    await $.fs.write(marker, 'Agent Crew opens automatically in this folder. Delete this file or run /crew-auto to turn it off.\n')
    await $.ui.open({ id: PANE, title: TITLE }).catch(() => undefined)

    return { text: 'Agent Crew will now open automatically in this folder. Turn it off with /crew-auto.' }
  }).catch(() => ({ text: 'Agent Crew could not change the auto-open setting.' }))

  on('command.run', { command: 'crew' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'Agent Crew pane opened.' }
  }).catch(() => ({ text: 'Agent Crew could not open its pane.' }))

  on('command.run', { command: 'crew-style' }, async $ => {
    // Presets, unlocks and XP another session saved since this one started.
    await openDressingRoom($)

    return { text: 'Dressing room opened.' }
  }).catch(() => ({ text: 'Agent Crew could not open the dressing room.' }))

  on('command.run', { command: 'crew-history' }, async $ => {
    await openHistory($)

    return { text: 'Crew history opened.' }
  }).catch(() => ({ text: 'Agent Crew could not open the history.' }))

  on('agent.spawn', async ($, e, next) => {
    const result = await next(e)
    if (!result.deny && result.agentId) {
      const startedAt = await $.clock.now()
      await addAgent($, {
        id: result.agentId,
        type: e.subagentType,
        description: e.description,
        startedAt,
        model: result.model,
        workflow: !!e.workflow,
      }).catch(() => undefined)
    }

    return result
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const agentId = e.agentId
    if (agentId) {
      const raw = e as unknown as Record<string, unknown>
      const input = raw.input && typeof raw.input === 'object' ? (raw.input as Record<string, unknown>) : raw
      const line = describeCall(e.tool, input)
      await update($, crew, list =>
        list.map(a =>
          a.id === agentId
            ? { ...a, steps: a.steps + 1, current: line, recent: [...a.recent, line].slice(-12), status: isEnded(a) ? a.status : 'running' }
            : a,
        ),
      ).catch(() => undefined)
      await noteCrew($).catch(() => undefined)
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    if (e.agentId) {
      await endWorkflowAgent($, e.agentId, e.isAborted).catch(() => undefined)
      await sync($).catch(() => undefined)
    }

    return next(e)
  })

  // ---------- The crew pane ----------
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const table = $.ui.resolve(e)
    const { Box, Text, Button, Progress } = table
    // The terminal draws no Svg: it gets emoji and labels instead.
    const Svg = e.surface !== 'terminal' && 'Svg' in table ? table.Svg : undefined
    const list = await read($, crew)
    const allStyles = await read($, styles)
    const learned = await read($, typical)
    const open = await read($, expanded)
    const isCompact = await read($, compact)
    const now = await $.clock.now()
    const xp = await read($, progress)
    const xctx = { progress: xp, unlocked: await read($, unlocked) }
    const levelOf = (role: string): number => levelInfo(roleXp(xp, role)).level

    const active = list.filter(a => !isEnded(a))
    const done = list.filter(isEnded).slice(0, 12)

    const critter = (a: CrewAgent, size: number, bare = false) => {
      const style = styleOf(a.role, allStyles)
      const { look, accent } = agentLook(style, a.id, undefined, id => itemAvailable(id, a.role, xctx))

      return Svg ? (
        <Svg source={lookSvg(look, moodOf(a.status), size, { accent, bare })} width={26 * size} height={20 * size} alt={`${style.label} critter, ${STATUS_WORD[a.status]}`} />
      ) : (
        <Text>{lookEmoji(look)}</Text>
      )
    }

    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          {active.length === 0 && <Text dimColor>No agents working</Text>}
          {active.slice(0, 6).map(a => (
            <Box key={`w-${a.id}`} flexDirection="column" alignItems="center">
              {critter(a, 2, true)}
              <Text size="caption" tabular>{Math.round(progressOf(a, typicalFor(a.role, learned)) * 100)}%</Text>
            </Box>
          ))}
        </Box>
      )
    }

    const tokensAll = list.reduce((n, a) => n + a.tokensIn + a.tokensOut, 0)
    const costAll = list.reduce((n, a) => n + a.costUsd, 0)
    const families = familyTotals(list)

    // A role's level beside an agent's name: a small hex badge, or 'Lv 6' in the terminal.
    const levelChip = (role: string) => {
      const lv = levelOf(role)

      return Svg ? <Svg source={levelBadgeSvg(lv, 18)} width={18} height={18} alt={`Level ${lv}`} /> : <Text size="caption" dimColor>Lv {lv}</Text>
    }

    const crewInfo = crewLevelInfo(totalXp(xp))
    const streak = streakInfo(xp, now)
    const mark = await read($, modded)
    const crewXpText = `${crewInfo.into} / ${crewInfo.needed} XP`
    const crewHeader = (
      <Box key="crew-level" flexDirection="row" gap={1} alignItems="center">
        {Svg ? <Svg source={levelBadgeSvg(crewInfo.level, 22)} width={22} height={22} alt={`Crew level ${crewInfo.level}`} /> : null}
        <Text size="caption" weight="semibold">
          Crew Lv {crewInfo.level}
        </Text>
        {Svg ? (
          <Svg source={xpBarSvg({ progress: crewInfo.progress, width: 120, height: 6 })} width={120} height={xpBarHeight({ height: 6 })} alt={`Crew XP ${crewXpText}`} />
        ) : (
          <Text size="caption" color={THEME.accent}>
            {textBar(crewInfo.progress, 8)}
          </Text>
        )}
        <Text size="caption" tabular dimColor>
          {crewXpText}
          {streak.alive && streak.count >= 2 ? ` · 🔥${streak.count}` : ''}
        </Text>
        {mark ? (
          <Text size="caption" weight="semibold" color={MODDED_COLOR}>
            🛠 MODDED
          </Text>
        ) : null}
      </Box>
    )

    const card = (a: CrewAgent) => {
      const style = styleOf(a.role, allStyles)
      const failed = a.status === 'failed' || a.status === 'killed'
      const pct = progressOf(a, typicalFor(a.role, learned))
      const isOpen = open.includes(a.id)
      const elapsed = formatElapsed((a.endedAt ?? now) - a.startedAt)

      return (
        <Box key={`card-${a.id}`} flexDirection="row" gap={1} borderStyle="round" borderColor={style.color} paddingX={1} paddingY={1}>
          {critter(a, 3)}
          <Box flexDirection="column" flexGrow={1} flexShrink={1} gap={0}>
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Box flexDirection="row" gap={1} alignItems="center">
                <Text weight="bold" color={style.color}>{a.name}</Text>
                {levelChip(a.role)}
              </Box>
              <Text size="caption" dimColor>
                {STATUS_WORD[a.status]} · {elapsed}
              </Text>
            </Box>
            <Text size="caption" dimColor maxLines={1} wrap="truncate-end">
              {style.label} ({a.type}) · {a.description}
            </Text>
            {a.model !== '' && (
              <Text size="caption" tabular maxLines={1}>
                <Text color={modelColor(a.model) ?? style.color} weight="semibold">◆ {prettyModel(a.model)}</Text>
                {a.effort === 'max' ? (
                  <Text color="#D0342C" weight="bold"> · ⚠ effort {prettyEffort(a.effort)}</Text>
                ) : a.effort ? (
                  <Text dimColor> · effort {prettyEffort(a.effort)}</Text>
                ) : (
                  <Text dimColor> · default effort</Text>
                )}
              </Text>
            )}
            {isEnded(a) ? (
              <Box flexDirection="row" gap={1} alignItems="center">
                <Text mono maxLines={1} wrap="truncate-end">
                  {a.status === 'completed' ? '✓ Finished' : '✗ ' + STATUS_WORD[a.status]}
                </Text>
                <Text size="caption" weight="semibold" color={THEME.accent}>
                  +{agentXpPreview(a)} XP
                </Text>
              </Box>
            ) : (
              <Text mono maxLines={1} wrap="truncate-end">
                ▸ {a.current}
              </Text>
            )}
            {a.summary !== '' && !isEnded(a) && (
              <Text size="caption" italic dimColor maxLines={2}>
                {a.summary}
              </Text>
            )}
            <Progress
              label={`${a.name} progress`}
              value={pct}
              max={1}
              valueText={`${Math.round(pct * 100)}% · ${a.steps} step${a.steps === 1 ? '' : 's'}`}
              color={failed ? '#D0342C' : style.color}
            />
            <Box flexDirection="row" justifyContent="space-between">
              <Text size="caption" tabular dimColor>
                ↑ {formatTokens(a.tokensIn)} in · ↓ {formatTokens(a.tokensOut)} out · {formatCost(a.costUsd)}
              </Text>
              {a.recent.length > 0 && (
                <Button
                  key={`steps-${a.id}`}
                  label={isOpen ? 'Hide steps' : 'Show steps'}
                  plain
                  onPress={() => update($, expanded, ids => (ids.includes(a.id) ? ids.filter(id => id !== a.id) : [...ids, a.id]))}
                />
              )}
            </Box>
            {isOpen &&
              a.recent
                .slice()
                .reverse()
                .map((line, i) => (
                  <Text key={`step-${a.id}-${i}`} mono size="caption" dimColor={i > 0} maxLines={1} wrap="truncate-end">
                    {i === 0 ? '• ' : '  '}
                    {line}
                  </Text>
                ))}
          </Box>
        </Box>
      )
    }

    const row = (a: CrewAgent) => {
      const style = styleOf(a.role, allStyles)
      const failed = a.status === 'failed' || a.status === 'killed'
      const pct = Math.round(progressOf(a, typicalFor(a.role, learned)) * 100)
      const doing = isEnded(a) ? (a.status === 'completed' ? '✓ Finished' : `✗ ${STATUS_WORD[a.status]}`) : a.current

      return (
        <Box key={`row-${a.id}`} flexDirection="row" gap={1} alignItems="center">
          {critter(a, 2, true)}
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            <Text maxLines={1} wrap="truncate-end">
              <Text weight="bold" color={style.color}>{a.name}</Text>
              <Text size="caption" dimColor> Lv {levelOf(a.role)} · {doing}</Text>
              {isEnded(a) && <Text size="caption" color={THEME.accent}> · +{agentXpPreview(a)} XP</Text>}
            </Text>
            <Text size="caption" tabular maxLines={1} wrap="truncate-end">
              {a.model !== '' && <Text color={modelColor(a.model) ?? style.color}>◆ {prettyModel(a.model)} · </Text>}
              <Text color={failed ? '#D0342C' : undefined} dimColor={!failed}>
                {pct}% · {formatTokens(a.tokensIn + a.tokensOut)} · {formatCost(a.costUsd)}
              </Text>
            </Text>
          </Box>
        </Box>
      )
    }
    const draw = isCompact ? row : card

    return (
      <Box flexDirection="column" gap={1}>
        {crewHeader}
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text size="caption" tabular dimColor>
            {active.length} working · {formatTokens(tokensAll)} tokens · {formatCost(costAll)}
          </Text>
          <Box flexDirection="row" gap={1}>
            <Button
              key="compact"
              label={isCompact ? 'Cards' : 'Compact'}
              plain
              onPress={async () => {
                await update($, compact, v => !v)
                await $.store.set('compact', await read($, compact))
              }}
            />
            <Button key="history" label="History" plain onPress={() => openHistory($)} />
            <Button key="style" label="Style roles" plain onPress={() => openDressingRoom($)} />
            {done.length > 0 && (
              <Button
                key="clear"
                label="Clear finished"
                plain
                onPress={async () => {
                  await dismiss($, (await read($, crew)).filter(isEnded).map(a => a.id))
                  await update($, crew, l => l.filter(a => !isEnded(a)))
                  await noteCrew($)
                }}
              />
            )}
          </Box>
        </Box>
        {families.length > 0 && (
          <Box key="families" flexDirection="row" flexWrap="wrap" columnGap={2}>
            {families.map(f => (
              <Text key={`fam-${f.family}`} size="caption" tabular>
                <Text color={f.color} weight="semibold">◆ {f.label}</Text>
                <Text dimColor>
                  {' '}
                  {f.agents} · {formatTokens(f.tokens)} · {formatCost(f.costUsd)}
                </Text>
              </Text>
            ))}
          </Box>
        )}
        {list.length === 0 && (
          <Text dimColor>No agents yet. When Claude starts a subagent, its card shows up here.</Text>
        )}
        {active.map(draw)}
        {done.length > 0 && (
          <Text size="caption" weight="semibold" dimColor>
            Finished
          </Text>
        )}
        {done.map(draw)}
      </Box>
    )
  })

  // ---------- The band above the prompt ----------
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const list = await read($, crew)
    const active = list.filter(a => !isEnded(a))
    if (active.length === 0) return next(e)

    const { Box, Text, Button } = $.ui.resolve(e)
    const allStyles = await read($, styles)
    const learned = await read($, typical)
    // The same look as the agent's card: no mix-in its role hasn't unlocked.
    const xctx = { progress: await read($, progress), unlocked: await read($, unlocked) }

    return (
      <Box key="band-agents" flexDirection="row" gap={2} alignItems="center">
        {active.slice(0, 4).map(a => {
          const style = styleOf(a.role, allStyles)
          const pct = Math.round(progressOf(a, typicalFor(a.role, learned)) * 100)
          const { look } = agentLook(style, a.id, undefined, id => itemAvailable(id, a.role, xctx))

          return (
            <Text key={`band-${a.id}`}>
              {lookEmoji(look)} <Text color={style.color} bold>{a.name}</Text> <Text dimColor>{pct}%</Text>
            </Text>
          )
        })}
        {active.length > 4 && <Text dimColor>+{active.length - 4} more</Text>}
        <Button key="open-crew" label="Crew" plain onPress={() => $.ui.open({ id: PANE, title: TITLE })} />
      </Box>
    )
  })

  // ---------- The crew history ----------
  on('ui.render', { component: 'Pane', requestId: HISTORY }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const entries = await read($, history)
    const allStyles = await read($, styles)
    const isConfirming = await read($, confirmClear)

    if (entries.length === 0) {
      return <Text dimColor>No finished agents yet. Each agent lands here when it ends, and stays across sessions.</Text>
    }

    const tokens = entries.reduce((n, entry) => n + entry.tokensIn + entry.tokensOut, 0)
    const cost = entries.reduce((n, entry) => n + entry.costUsd, 0)
    const families = familyTotals(entries as unknown as CrewAgent[])
    const byRole = new Map<string, { runs: number; steps: number; costUsd: number; failed: number }>()
    for (const entry of entries) {
      const row = byRole.get(entry.role) ?? { runs: 0, steps: 0, costUsd: 0, failed: 0 }
      row.runs += 1
      row.steps += entry.steps
      row.costUsd += entry.costUsd
      if (entry.status !== 'completed') row.failed += 1
      byRole.set(entry.role, row)
    }

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center">
          <Text size="caption" tabular dimColor>
            {entries.length} agents · {formatTokens(tokens)} tokens · {formatCost(cost)}
          </Text>
          {isConfirming ? (
            <Box flexDirection="row" gap={1}>
              <Button
                key="clear-yes"
                label="Yes, clear history"
                onPress={async () => {
                  await update($, history, () => [])
                  await update($, confirmClear, () => false)
                  await sealedUpdate($, 'history', () => [])
                }}
              />
              <Button key="clear-no" label="Keep it" plain onPress={() => update($, confirmClear, () => false)} />
            </Box>
          ) : (
            <Button key="clear-ask" label="Clear history" plain onPress={() => update($, confirmClear, () => true)} />
          )}
        </Box>
        <Box key="h-families" flexDirection="row" flexWrap="wrap" columnGap={2}>
          {families.map(f => (
            <Text key={`hfam-${f.family}`} size="caption" tabular>
              <Text color={f.color} weight="semibold">◆ {f.label}</Text>
              <Text dimColor>
                {' '}
                {f.agents} · {formatTokens(f.tokens)} · {formatCost(f.costUsd)}
              </Text>
            </Text>
          ))}
        </Box>
        <Text size="caption" weight="semibold" dimColor>
          By role
        </Text>
        {[...byRole].map(([role, r]) => {
          const style = styleOf(role, allStyles)

          return (
            <Text key={`hrole-${role}`} size="caption" tabular>
              {lookEmoji(lookOf(style))} <Text color={style.color} weight="semibold">{style.label}</Text>
              <Text dimColor>
                {' '}
                {r.runs} run{r.runs === 1 ? '' : 's'} · ~{Math.round(r.steps / r.runs)} steps each · {formatCost(r.costUsd)}
                {r.failed > 0 ? ` · ${r.failed} did not finish` : ''}
              </Text>
            </Text>
          )
        })}
        <Text size="caption" weight="semibold" dimColor>
          Latest
        </Text>
        {entries.slice(0, 40).map(entry => {
          const style = styleOf(entry.role, allStyles)

          return (
            <Box key={`h-${entry.id}`} flexDirection="column">
              <Text maxLines={1} wrap="truncate-end">
                {entry.status === 'completed' ? '✓' : '✗'} <Text weight="semibold" color={style.color}>{entry.name}</Text>
                <Text size="caption" dimColor> · {entry.description}</Text>
              </Text>
              <Text size="caption" tabular maxLines={1} wrap="truncate-end">
                {entry.model !== '' && <Text color={modelColor(entry.model) ?? style.color}>◆ {prettyModel(entry.model)} · </Text>}
                <Text dimColor>
                  {entry.steps} step{entry.steps === 1 ? '' : 's'} · {formatTokens(entry.tokensIn + entry.tokensOut)} · {formatCost(entry.costUsd)} ·{' '}
                  {formatElapsed(entry.endedAt - entry.startedAt)} · {formatWhen(entry.endedAt)}
                </Text>
              </Text>
            </Box>
          )
        })}
      </Box>
    )
  })

  // ---------- The dressing room ----------
  // Drawn to fit the pane on every surface: it never scrolls (dressing-room.tsx, "fitting the pane").
  on('ui.render', { component: 'Pane', requestId: EDITOR }, ($, e) => drawDressingRoom($, e))
  on('ui.close', async ($, e, next) => {
    if (e.id === EDITOR) await noteRoomClosed($, e.origin.kind).catch(() => undefined)

    return next(e)
  })
}
