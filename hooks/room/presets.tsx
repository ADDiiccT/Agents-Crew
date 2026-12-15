// The Presets screen: save the look under a name, copy and paste share codes, the list of saved presets.

import { atom, update } from 'claude-code'
import { lookEmoji, lookSvg } from '../art'
import { encodeLook } from '../looks'
import type { $ } from './state'
import { savePreset, deletePreset, applyLook, leftOff, pasteCode } from './drafts'
import { setPage } from './nav'
import { rowsOf, addSizes, cellsOf, clip, linesOf } from './fit'
import type { RoomCtx } from './ctx'

const codeNote = atom({ plugin: 'agent-crew', key: 'codeNote' } as const, '')

export function presetsScreen($: $, rc: RoomCtx) {
  const {
    Svg, K, isText, role, savedPresets, note, pageMap, style, look, accent, Box, Text, Input, inner, u, dim, textColor, chipW, chip,
    title, pager, headerSize, screenHeader, inputSize, bodyBudget, frame, hint, columns,
  } = rc

  const rows = bodyBudget(headerSize(1))
  const PL = Math.max(26, Math.floor(inner * 0.42))
  const PR = inner - PL - K.gap
  const code = encodeLook(look, { color: style.color, label: style.label })
  const names = Object.keys(savedPresets).sort((x, y) => x.localeCompare(y))
  const noteLines = note === '' ? 0 : Math.min(2, linesOf(cellsOf(note), PL))

  // The paste field is counted as holding a code as long as this one.
  const leftSize = addSizes(
    inputSize('Preset name', 'My explorer', PL),
    u(K.text),
    u(K.text),
    u(K.chip),
    inputSize('Paste a code', code, PL),
    noteLines > 0 ? u(noteLines * K.text) : u(0),
    { px: 0, cells: noteLines > 0 ? 5 : 4 },
  )
  const left = [
    <Input key="preset-name" label="Preset name" placeholder="My explorer" submitLabel="Save current look" onSubmit={value => savePreset($, role, value)} />,
    title('share-title', 'Share code'),
    <Text key="share-code" mono color={textColor} maxLines={1} wrap="truncate-end">
      {code}
    </Text>,
    <Box key="share-actions" flexDirection="row" columnGap={1}>
      {chip(
        'copy-code',
        'Copy share code',
        async press => {
          const result = await $.ui.copy({ text: code, surface: press.surface })
          const why = result.isCopied ? '' : ((result as { reason?: string }).reason ?? 'unknown')
          await update($, codeNote, () => (result.isCopied ? 'Copied!' : `Couldn't copy (${why}). Select the code instead.`))
        },
        { text: 'Copy' },
      )}
    </Box>,
    <Input key="paste-code" label="Paste a code" placeholder="CREW1-…" submitLabel="Apply to draft" onSubmit={value => pasteCode($, role, value)} />,
    note !== '' ? (
      <Text key="code-note" size="caption" color={textColor} maxLines={2} wrap="truncate-end">
        {note}
      </Text>
    ) : null,
  ]

  // The presets, a page of rows: a mini critter (40 px), its name, Apply and ✕.
  const rowSize = u(Math.max(isText ? 1 : 40, K.chip))
  const emptyNote = 'No presets yet. Name this look on the left and save it.'
  const fixedRight = addSizes(u(K.text), u(K.chip), { px: 0, cells: 2 })
  let perPage = 0
  while (perPage < Math.max(1, names.length) && rowsOf(addSizes(fixedRight, ...Array.from({ length: perPage + 1 }, () => rowSize))) <= rows) perPage += 1
  if (rowsOf(leftSize) > rows || perPage < 1) return hint('taller')
  const count = Math.max(1, Math.ceil(names.length / perPage))
  const page = Math.min(count - 1, Math.max(0, pageMap.presets ?? 0))
  const nameW = Math.max(6, PR - (isText ? 2 + chipW('Apply') + chipW('✕') + 2 : 0))
  const right = [
    title('presets-title', 'Your presets', names.length > 0 ? String(names.length) : undefined),
    names.length === 0 ? (
      <Text key="preset-none" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
        {emptyNote}
      </Text>
    ) : (
      <Box key="preset-list" flexDirection="column">
        {names.slice(page * perPage, page * perPage + perPage).map(presetKey => {
          const saved = savedPresets[presetKey]!

          return (
            <Box key={`preset-item-${presetKey}`} flexDirection="row" columnGap={1} alignItems="center">
              {Svg ? <Svg source={lookSvg(saved, 'working', 2, { accent, still: true })} width={52} height={40} alt={`Preset ${presetKey}`} /> : <Text>{lookEmoji(saved)}</Text>}
              <Box flexGrow={1} flexShrink={1}>
                <Text weight="semibold" color={textColor} maxLines={1} wrap="truncate-end">
                  {isText ? clip(presetKey, nameW) : presetKey}
                </Text>
              </Box>
              {chip(`preset-apply-${presetKey}`, 'Apply', async () => {
                const removed = await applyLook($, role, saved)
                if (removed > 0) $.ui.toast(leftOff(removed))
              })}
              {chip(`preset-del-${presetKey}`, `Delete ${presetKey}`, () => deletePreset($, presetKey), { text: '✕', ghost: true })}
            </Box>
          )
        })}
      </Box>
    ),
    pager('presets', page, count, to => setPage($, 'presets', to)),
  ]

  return frame(screenHeader('presets'), columns('presets', PL, left, right))
}

