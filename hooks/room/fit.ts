// "Fitting the pane": the sizing math (SIZES, rows and cells, wrapping) every screen uses so the room never scrolls.

import type { ElementTable, RenderInput } from 'claude-code'

// ---------------------------------------------------------------- fitting the pane

/*
 * THE ROOM NEVER SCROLLS. Every screen is drawn to fit the pane's rows
 * (e.props.scroll.bodyRows) and columns (e.props.bodyColumns); what doesn't
 * fit goes on pages (the item grid, the presets, the mix-ins) and on screens
 * of its own (Goals, Presets, Role). A pane too small for it shows a hint,
 * which keeps a way on: ← Back on a screen, Save / Discard / Keep editing
 * while Done asks, else Goals (it fits narrower panes) and Done.
 *
 * Heights are counted over, never under, from estimates:
 *
 * - The terminal counts exactly: a line of text, a Select or a Button is one
 *   row; an Input its label's line and its label and text wrapped at the
 *   column's width (InputProps: it wraps), at least two; rows of chips wrap
 *   at the column's width, each chip its label's cells (an emoji two) and 4
 *   more. A row whose second part is a Box that wraps (the header's nav or
 *   confirm strip, the theme and lock under the grid) counts that Box on a
 *   line of its own once it no longer fits beside (besideLines).
 * - Svg surfaces lay out in CSS px, and the typings give no px for a row
 *   (RenderViewport: "the pane's height over the line height of its code
 *   font"). Code fonts draw lines of about 16-20 px: a column's px are
 *   divided by PX_PER_ROW, 16, and rounded up, so the room comes out a
 *   little short of the pane, never past it. Spacing (gap, padding) is in
 *   cells (the typings: "a number of character cells"): a cell is a row.
 * - Desktop (cards): a line of caption text 18 px, a chip 28, a Select 34, an
 *   Input 52 (label and field), a tile 56 and its name 18.
 * - VS Code and the phones (list: they draw a card Button's label alone, so
 *   the items are a list of buttons): native controls run taller, a button
 *   40 px, a Select 44, an Input 64.
 * - Columns: a Box's width counts in cells; a chip's width is its label's
 *   cells and its padding (an icon 3 more), a Select's its value's and 6.
 * - A row (Svg surfaces) or none (terminal) is kept spare.
 */

/** CSS px counted for each of a pane's rows on Svg surfaces: the least a code font's line takes (see above). */
export const PX_PER_ROW = 16
/** How a surface draws the room: desktop cards, VS Code and the phones' lists, the terminal's text. */
export type Mode = 'cards' | 'list' | 'text'
/** Each mode's sizes: padding, the left column and the gap after it in cells; heights in px (rows in the terminal). */
export const SIZES: Record<
  Mode,
  { padX: number; padY: number; left: number; leftMin: number; gap: number; spare: number; text: number; chip: number; select: number; input: number; tile: number; tileName: number; chipPad: number }
> = {
  cards: { padX: 2, padY: 1, left: 30, leftMin: 26, gap: 2, spare: 1, text: 18, chip: 28, select: 34, input: 52, tile: 56, tileName: 18, chipPad: 2 },
  list: { padX: 1, padY: 1, left: 24, leftMin: 24, gap: 2, spare: 1, text: 18, chip: 40, select: 44, input: 64, tile: 0, tileName: 0, chipPad: 4 },
  text: { padX: 0, padY: 0, left: 20, leftMin: 20, gap: 2, spare: 0, text: 1, chip: 1, select: 1, input: 2, tile: 0, tileName: 0, chipPad: 4 },
}
/** The left column's width at `inner` cells across the body: narrower (leftMin) in a narrow desktop pane. */
export const leftColumns = (mode: Mode, inner: number): number => (inner < 76 ? SIZES[mode].leftMin : SIZES[mode].left)
/** A tile's box, in cells across (desktop). */
export const TILE_COLS = 10
/** The fewest tiles a desktop grid row takes, the fewest items a list page shows: less is a cramped room, and the hint shows. */
export const MIN_PER_ROW = 2
export const MIN_LIST = 3
/** The right column's least width, in cells, by mode. */
export const MIN_RIGHT: Record<Mode, number> = { cards: MIN_PER_ROW * (TILE_COLS + 1) - 1, list: 24, text: 26 }
/** The fewest cells across the Goals screen's body takes (one column, the switcher's tabs), by mode. */
export const GOALS_MIN_INNER: Record<Mode, number> = { cards: 30, list: 34, text: 30 }
/** Rows assumed when a pane gives none. */
export const DEFAULT_ROWS = 30

/** The fewest columns the room takes side by side, by mode. */
export function minColumns(mode: Mode): number {
  const k = SIZES[mode]

  return 2 * k.padX + k.leftMin + k.gap + MIN_RIGHT[mode]
}

/** A height: px (Svg surfaces) and cells of spacing, or rows (the terminal: px 0). */
export type Size = { px: number; cells: number }
/** The rows a height takes, counted over. */
export const rowsOf = (s: Size): number => Math.ceil(s.px / PX_PER_ROW) + s.cells
export const addSizes = (...list: Size[]): Size => ({ px: list.reduce((n, s) => n + s.px, 0), cells: list.reduce((n, s) => n + s.cells, 0) })

/** Cells a text takes on a monospace grid: an emoji or a wide character two. */
export function cellsOf(text: string): number {
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0
    if (c === 0xfe0f || c === 0x200d) continue
    const wide =
      c >= 0x1f000 ||
      (c >= 0x2600 && c <= 0x27bf) ||
      (c >= 0x1100 && c <= 0x115f) ||
      (c >= 0x2e80 && c <= 0xa4cf) ||
      (c >= 0xac00 && c <= 0xd7a3) ||
      (c >= 0xf900 && c <= 0xfaff) ||
      (c >= 0xff00 && c <= 0xff60)
    n += wide ? 2 : 1
  }

  return n
}

/** `text` cut to `max` cells, with '…'. */
export function clip(text: string, max: number): string {
  if (cellsOf(text) <= max) return text
  let out = ''
  for (const ch of text) {
    if (cellsOf(out + ch) + 1 > max) break
    out += ch
  }

  return out.trimEnd() + '…'
}

/** Lines a wrapping row of items of these widths (cells) takes at `width`, a cell between items. */
export function wrapLines(widths: readonly number[], width: number): number {
  let lines = 1
  let used = 0
  for (const w of widths) {
    if (used > 0 && used + 1 + w > width) {
      lines += 1
      used = 0
    }
    used += (used > 0 ? 1 : 0) + w
  }

  return lines
}

/**
 * Lines a wrapping row takes whose first item is `first` cells and whose
 * second is a Box of `group` items that wraps itself: the Box stays beside
 * the first item when it fits whole, else it moves to a line of its own and
 * wraps there (flexbox moves an item whole before it wraps inside it).
 */
export function besideLines(first: number, group: readonly number[], width: number): number {
  const groupW = group.reduce((n, w, i) => n + (i > 0 ? 1 : 0) + w, 0)

  return first + 1 + groupW <= width ? 1 : 1 + wrapLines(group, width)
}

/** Lines a text of `len` cells wraps to at `width`. */
export const linesOf = (len: number, width: number): number => Math.max(1, Math.ceil(len / Math.max(8, width)))

/** The Svg element of a surface's table, where it has one (never in the terminal). */
export function svgOf(table: ElementTable, surface: string) {
  return surface !== 'terminal' && 'Svg' in table ? table.Svg : undefined
}
export type SvgElement = NonNullable<ReturnType<typeof svgOf>>

/** What a screen's body draws with (goalsScreen): the surface's elements, its size, the room's pages (no `$`: turn() reaches it). */
export type ScreenKit = {
  e: RenderInput<'Pane'>
  /** The surface's elements: Box, Text, Button… */
  el: ElementTable
  /** The Svg element on Svg surfaces; undefined in the terminal, which draws text. */
  Svg: SvgElement | undefined
  mode: Mode
  /** Cells across the body. */
  columns: number
  /** Rows the body may take, as rowsOf counts them (px over PX_PER_ROW, spacing cells): never more. */
  rows: number
  /** A list's page as stored (0 when none: clamp it to the pages there are). */
  page: (key: string) => number
  /** Turns a list to a page (redraws). */
  turn: (key: string, page: number) => Promise<void>
}
