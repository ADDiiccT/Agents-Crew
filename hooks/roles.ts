// Roles: default Adventure-theme styles, which role an agent type falls under,
// names, progress estimates, and one-line summaries of tool calls.

import type { CrewAgent, Look, RoleStyle } from '../types'

// A look from the slots it fills: the rest bare (default color and eyes, no items).
const dress = (parts: Partial<Look>): Look => ({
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
  ...parts,
})

export const DEFAULT_STYLES: Record<string, RoleStyle> = {
  Explore: {
    label: 'Explorer',
    hat: 'pith',
    look: dress({ hat: 'adventure-pith', outfit: 'adventure-binoculars', prop: 'adventure-compass', mouth: 'basic-smile' }),
    mixins: ['adventure-lantern', 'adventure-map', 'adventure-parrot'],
    color: '#3BA37A',
    names: ['Scout Juniper', 'Scout Pip', 'Ranger Moss', 'Trailblazer Fern', 'Scout Wren', 'Pathfinder Birch'],
  },
  Plan: {
    label: 'Architect',
    hat: 'hardhat',
    look: dress({ hat: 'adventure-hardhat', outfit: 'adventure-khaki-vest', prop: 'adventure-blueprint' }),
    mixins: ['adventure-utility-belt', 'scifi-holo-tablet'],
    color: '#E0A526',
    names: ['Architect Ada', 'Builder Bram', 'Foreman Flint', 'Drafter Dot', 'Surveyor Sol'],
  },
  'general-purpose': {
    label: 'Trekker',
    hat: 'cap',
    look: dress({ hat: 'adventure-trail-cap', back: 'adventure-backpack', outfit: 'adventure-neckerchief', prop: 'adventure-lantern' }),
    mixins: ['adventure-bedroll', 'adventure-pup'],
    color: '#4A86E8',
    names: ['Rover Rook', 'Hiker Hazel', 'Trekker Tam', 'Porter Pim', 'Wayfarer Wade'],
  },
  reviewer: {
    label: 'Judge',
    hat: 'wig',
    look: dress({ hat: 'basic-judge-wig', prop: 'cozy-book', face: 'cozy-round-glasses' }),
    color: '#8E6CCF',
    names: ['Judge Quill', 'Justice Marlow', 'Magistrate Mo', 'Judge Bea'],
  },
  researcher: {
    label: 'Detective',
    hat: 'deerstalker',
    look: dress({ hat: 'adventure-deerstalker', prop: 'adventure-magnifier', face: 'adventure-mustache' }),
    mixins: ['cozy-mug'],
    color: '#C0587E',
    names: ['Detective Dash', 'Inspector Ivy', 'Sleuth Sable', 'Gumshoe Gus'],
  },
  other: {
    label: 'Party crew',
    hat: 'party',
    look: dress({ hat: 'basic-party-hat', mouth: 'basic-grin', effect: 'fantasy-sparkles' }),
    mixins: ['cozy-music-notes', 'cozy-ice-cream'],
    color: '#E84C8B',
    names: ['Confetti Cleo', 'Balloon Bo', 'Fiesta Finn', 'Streamer Sid'],
  },
}

export const BUILTIN_ROLES = Object.keys(DEFAULT_STYLES)

export const COLOR_OPTIONS = [
  { value: '#3BA37A', label: 'Forest green' },
  { value: '#E0A526', label: 'Amber' },
  { value: '#4A86E8', label: 'Sky blue' },
  { value: '#8E6CCF', label: 'Violet' },
  { value: '#C0587E', label: 'Raspberry' },
  { value: '#E84C8B', label: 'Pink' },
  { value: '#D97757', label: 'Claude orange' },
  { value: '#D0342C', label: 'Red' },
  { value: '#1FA3A3', label: 'Teal' },
  { value: '#7A8B99', label: 'Slate' },
]

/** Which style an agent type uses: its own if styled, else a built-in family. */
export function roleOf(type: string, styles: Record<string, RoleStyle>): string {
  // Own keys only: an agent type named 'constructor' or 'toString' is not a style.
  if (Object.hasOwn(styles, type) && styles[type]) return type
  if (type === 'claude' || type === 'general' || type === 'fork') return 'general-purpose'
  if (/review|audit|critic|judge/i.test(type)) return 'reviewer'
  if (/research|guide|fetch|search|explor/i.test(type)) return 'researcher'

  return 'other'
}

export function styleOf(role: string, styles: Record<string, RoleStyle>): RoleStyle {
  const own = Object.hasOwn(styles, role) ? styles[role] : undefined
  const style = own ?? (Object.hasOwn(styles, 'other') ? styles.other : undefined) ?? DEFAULT_STYLES.other!

  // A style saved by hand or by an old version may lack fields; fill them so nothing reads undefined.
  return {
    ...style,
    hat: typeof style.hat === 'string' ? style.hat : DEFAULT_STYLES.other!.hat,
    color: typeof style.color === 'string' ? style.color : DEFAULT_STYLES.other!.color,
    label: typeof style.label === 'string' && style.label ? style.label : role,
    names: Array.isArray(style.names) ? style.names.filter((n): n is string => typeof n === 'string') : [],
  }
}

/** The n-th name from a role's pool, numbered once the pool runs out. */
export function pickName(style: RoleStyle, n: number): string {
  const pool = style.names.length > 0 ? style.names : [style.label || 'Agent']
  const base = pool[n % pool.length]!
  const lap = Math.floor(n / pool.length)

  return lap === 0 ? base : `${base} ${lap + 1}`
}

const TYPICAL_DEFAULT: Record<string, number> = { Explore: 15, Plan: 10 }

export function typicalFor(role: string, typical: Record<string, number>): number {
  const own = Object.hasOwn(typical, role) ? typical[role] : undefined
  if (typeof own === 'number' && Number.isFinite(own) && own > 0) return own

  return Object.hasOwn(TYPICAL_DEFAULT, role) ? TYPICAL_DEFAULT[role]! : 12
}

/** 0..1: steps against the role's typical count, easing off before the end. */
export function progressOf(agent: CrewAgent, typical: number): number {
  if (agent.status === 'completed') return 1
  const ratio = agent.steps / Math.max(1, typical)
  const eased = ratio <= 0.85 ? ratio : 0.85 + 0.1 * (1 - Math.exp(-(ratio - 0.85) * 2))

  return Math.min(0.95, eased)
}

/** Learn a role's typical step count from one finished run. */
export const learn = (old: number | undefined, steps: number): number =>
  old === undefined ? steps : Math.round(old * 0.7 + steps * 0.3)

// The file name alone, from a POSIX or a Windows path, kept short.
const base = (path: unknown): string => {
  if (typeof path !== 'string') return ''
  const name = path.split(/[\\/]/).filter(Boolean).pop() ?? path

  return name.length > 48 ? `${name.slice(0, 47)}…` : name
}

const clip = (text: string, n = 70): string => {
  const one = text.replace(/\s+/g, ' ').trim()

  return one.length > n ? `${one.slice(0, n - 1)}…` : one
}

/** A short line for what a tool call does. */
export function describeCall(tool: string, input: Record<string, unknown>): string {
  const s = (key: string): string => (typeof input[key] === 'string' ? (input[key] as string) : '')
  switch (tool) {
    case 'Bash':
      return clip(`$ ${s('command')}`)
    case 'Read':
      return `Reading ${base(input.file_path)}`
    case 'Write':
      return `Writing ${base(input.file_path)}`
    case 'Edit':
      return `Editing ${base(input.file_path)}`
    case 'Grep':
      return clip(`Searching for "${s('pattern')}"`)
    case 'Glob':
      return clip(`Finding files ${s('pattern')}`)
    case 'WebFetch': {
      const url = s('url')
      const host = url.replace(/^https?:\/\//, '').split('/')[0] ?? url

      return `Fetching ${host}`
    }
    case 'WebSearch':
      return clip(`Searching the web: ${s('query')}`)
    case 'Agent':
      return clip(`Starting a helper: ${s('description')}`)
    default:
      return tool.startsWith('mcp__') ? `Using ${tool.split('__').slice(-1)[0]}` : `Using ${tool}`
  }
}

type ParsedModel = { family: string; version: string; isLong: boolean }

/**
 * Reads a model id in any of its spellings: `claude-haiku-5-5[1m]`, a cloud
 * provider's `us.anthropic.claude-opus-4-1-20250805-v1:0` or
 * `claude-opus-4-1@20250805`, and older `claude-3-5-sonnet-20241022`.
 */
export function parseModel(id: string): ParsedModel | undefined {
  if (typeof id !== 'string' || !id) return undefined
  const isLong = /\[1m\]$/i.test(id)
  const bare = id
    .toLowerCase()
    .replace(/\[1m\]$/, '')
    .replace(/^(?:[a-z0-9-]+\.)*anthropic\./, '')
    .replace(/-v\d+(?::\d+)?$/, '')
    .replace(/[-@]\d{8}$/, '')
    .replace(/^claude-/, '')
  const newer = /^([a-z]+)-(\d+)(?:-(\d+))?$/.exec(bare)
  if (newer) return { family: newer[1]!, version: newer[3] ? `${newer[2]}.${newer[3]}` : newer[2]!, isLong }
  const older = /^(\d+)(?:-(\d+))?-([a-z]+)$/.exec(bare)
  if (older) return { family: older[3]!, version: older[2] ? `${older[1]}.${older[2]}` : older[1]!, isLong }

  return undefined
}

/** `claude-haiku-5-5[1m]` → `Haiku 5.5 (1M)`; anything unrecognised is shown as is. */
export function prettyModel(id: string): string {
  if (typeof id !== 'string' || !id) return ''
  const parsed = parseModel(id)
  if (!parsed) return id

  return `${parsed.family.charAt(0).toUpperCase()}${parsed.family.slice(1)} ${parsed.version}${parsed.isLong ? ' (1M)' : ''}`
}

const FAMILY_COLORS: Record<string, string> = {
  haiku: '#2E9E5B',
  sonnet: '#1F9FBF',
  opus: '#B04FC4',
  fable: '#D9A21B',
}

/** The color of a model's family, or undefined for one this doesn't know. */
export function modelColor(id: string): string | undefined {
  const family = parseModel(id)?.family
  return family && Object.hasOwn(FAMILY_COLORS, family) ? FAMILY_COLORS[family] : undefined
}

export type FamilyTotal = { family: string; label: string; color?: string; agents: number; tokens: number; costUsd: number }

const FAMILY_ORDER = ['haiku', 'sonnet', 'opus', 'fable']

/**
 * Tokens and cost per model family, in Haiku, Sonnet, Opus, Fable order and
 * then any other family; an agent with no known model counts as `other`.
 * Families with no agents are left out.
 */
export function familyTotals(list: readonly CrewAgent[]): FamilyTotal[] {
  const byFamily = new Map<string, FamilyTotal>()
  for (const a of list) {
    const family = parseModel(a.model)?.family ?? 'other'
    const row = byFamily.get(family) ?? {
      family,
      label: family === 'other' ? 'Other' : family.charAt(0).toUpperCase() + family.slice(1),
      color: Object.hasOwn(FAMILY_COLORS, family) ? FAMILY_COLORS[family] : undefined,
      agents: 0,
      tokens: 0,
      costUsd: 0,
    }
    row.agents += 1
    row.tokens += (Number(a.tokensIn) || 0) + (Number(a.tokensOut) || 0)
    row.costUsd += Number(a.costUsd) || 0
    byFamily.set(family, row)
  }
  const rank = (f: string): number => (f === 'other' ? 99 : FAMILY_ORDER.indexOf(f) < 0 ? 50 : FAMILY_ORDER.indexOf(f))

  return [...byFamily.values()].sort((x, y) => rank(x.family) - rank(y.family))
}

const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']

/** `high` → `▮▮▮▯▯ high`; a numeric budget is shown as the number alone. */
export function prettyEffort(effort: string | undefined): string {
  if (!effort) return ''
  const i = EFFORT_LEVELS.indexOf(effort)
  if (i < 0) return String(effort)

  return `${'▮'.repeat(i + 1)}${'▯'.repeat(EFFORT_LEVELS.length - i - 1)} ${effort}`
}

export const formatTokens = (n: number): string =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`

export const formatCost = (usd: number): string => (usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`)

export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))

  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`
}
