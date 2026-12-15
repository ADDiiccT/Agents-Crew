// The Role screen: the role's label, names and color.

import { BUILTIN_ROLES, COLOR_OPTIONS, formatCost } from '../roles'
import { ITEM_BY_ID } from '../wardrobe/index'
import type { Item } from '../wardrobe/canvas'
import { swatchSvg } from '../ui-art'
import { HEX } from './state'
import type { $ } from './state'
import { editDraft, saveSetting, resetRole } from './drafts'
import { setPicking, setPage } from './nav'
import { rowsOf, addSizes, cellsOf, wrapLines } from './fit'
import type { RoomCtx } from './ctx'

export function roleScreen($: $, rc: RoomCtx) {
  const {
    Svg, mode, K, isText, role, picking, pageMap, style, mixins, Box, Text, Button, Select, Input, inner, u, dim, chipW, chip, title,
    pager, headerSize, screenHeader, inputSize, bodyBudget, frame, hint, columns,
  } = rc

  const rows = bodyBudget(headerSize(1))
  const RL = Math.max(26, Math.floor(inner * 0.42))
  const RR = inner - RL - K.gap
  const isBuiltin = BUILTIN_ROLES.includes(role)
  const colors = [...COLOR_OPTIONS, ...(COLOR_OPTIONS.some(c => c.value === style.color) ? [] : [{ value: style.color, label: `Custom ${style.color}` }])]

  // Left: the label, the names, the color (swatches; a Select where a button shows its label alone), a hex.
  // A swatch: 22 px on the desktop (4 cells with its padding); '██' in the terminal, in a plain button's marks.
  const swatchLines = mode === 'list' ? 0 : wrapLines(colors.map(() => (isText ? cellsOf('██') + K.chipPad : 4)), RL)
  const namesText = style.names.join(', ')
  const leftSize = addSizes(
    inputSize('Label', style.label, RL),
    inputSize('Names (comma-separated)', namesText, RL),
    u(K.text),
    mode === 'list' ? u(K.select) : u(swatchLines * K.chip),
    inputSize('Custom color (hex)', '#4A86E8', RL),
    { px: 0, cells: 4 },
  )
  const swatches =
    mode === 'list' ? (
      <Select key={`color-${role}`} label="Color" options={colors} value={style.color} onSelect={value => saveSetting($, role, { color: value })} />
    ) : (
      <Box key="swatches" flexDirection="row" flexWrap="wrap" columnGap={1}>
        {colors.map(c => {
          const isOn = c.value.toLowerCase() === style.color.toLowerCase()
          const press = () => saveSetting($, role, { color: c.value })

          return Svg ? (
            <Button key={`color-${c.value}`} label={`${isOn ? '✓ ' : ''}${c.label}`} plain onPress={press}>
              <Svg source={swatchSvg(c.value, isOn, 22)} width={22} height={22} alt={c.label} />
            </Button>
          ) : (
            <Button key={`color-${c.value}`} label={`${isOn ? '✓ ' : ''}${c.label}`} plain onPress={press}>
              <Text color={c.value}>{isOn ? '▣▣' : '██'}</Text>
            </Button>
          )
        })}
      </Box>
    )
  const left = [
    <Input
      key={`label-${role}`}
      label="Label"
      value={style.label}
      submitLabel="Save label"
      onSubmit={value => (value.trim() ? saveSetting($, role, { label: value.trim() }) : undefined)}
    />,
    <Input
      key={`names-${role}`}
      label="Names (comma-separated)"
      value={namesText}
      submitLabel="Save names"
      onSubmit={value =>
        saveSetting($, role, {
          names: value
            .split(',')
            .map(n => n.trim())
            .filter(Boolean),
        })
      }
    />,
    title('color-title', 'Color'),
    swatches,
    <Input
      key={`hex-${role}`}
      label="Custom color (hex)"
      placeholder="#4A86E8"
      submitLabel="Use color"
      onSubmit={value => {
        const hex = value.trim()
        if (HEX.test(hex)) return saveSetting($, role, { color: hex })
        $.ui.toast('Use a hex color like #4A86E8')
      }}
    />,
  ]

  // Right: the cost alert, variety, the mix-ins (a page of chip lines), reset.
  const chips = mixins.map(id => ITEM_BY_ID.get(id)).filter((item): item is Item => !!item)
  const chipText = (item: Item): string => `${item.emoji} ${item.label} ✕`
  const pickText = picking ? '✓ Finish picking' : '＋ Pick mix-ins'
  const varietyText = style.variety === false ? 'Variety: off' : 'Variety: on'
  const varietyNote = style.variety === false ? 'Every agent of this role looks the same.' : 'Each agent gets a slightly different shade, sometimes a mix-in.'
  const costNote =
    style.costLimitUsd === undefined ? 'No cost alert for this role.' : `A toast shows once when one ${style.label} agent passes ${formatCost(style.costLimitUsd)}.`
  const costText = style.costLimitUsd === undefined ? '0.50' : String(style.costLimitUsd)
  const fixedRight = addSizes(
    inputSize('Cost alert in USD (blank for none)', costText, RR),
    u(K.text),
    u(K.chip),
    u(K.text),
    isBuiltin ? u(K.chip) : u(0),
    { px: 0, cells: isBuiltin ? 5 : 4 },
  )
  // The mix-in chips, cut into pages of the lines that fit (the Pick chip on each, a pager when more than one).
  const pagesOfChips: Item[][] = []
  const chipLinesFit = (lines: number): boolean => rowsOf(addSizes(fixedRight, u(lines * K.chip), u(K.chip), { px: 0, cells: 1 })) <= rows
  let maxLines = 0
  while (maxLines < 12 && chipLinesFit(maxLines + 1)) maxLines += 1
  if (rowsOf(leftSize) > rows || maxLines < 1) return hint('taller')
  {
    let cur: Item[] = []
    for (const item of chips) {
      const next = [...cur, item]
      if (cur.length > 0 && wrapLines([...next.map(i => chipW(chipText(i))), chipW(pickText)], RR) > maxLines) {
        pagesOfChips.push(cur)
        cur = [item]
      } else {
        cur = next
      }
    }
    pagesOfChips.push(cur)
  }
  const mixCount = pagesOfChips.length
  const mixPage = Math.min(mixCount - 1, Math.max(0, pageMap.mixins ?? 0))
  const right = [
    <Input
      key={`cost-${role}`}
      label="Cost alert in USD (blank for none)"
      placeholder="0.50"
      value={style.costLimitUsd === undefined ? '' : String(style.costLimitUsd)}
      submitLabel="Save alert"
      onSubmit={value => {
        const text = value.trim().replace(/^\$/, '')
        if (text === '') return saveSetting($, role, { costLimitUsd: undefined })
        const usd = Number(text)
        if (Number.isFinite(usd) && usd > 0) return saveSetting($, role, { costLimitUsd: usd })
        $.ui.toast('Use a dollar amount like 0.50, or leave it blank for no alert')
      }}
    />,
    <Text key="cost-note" size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
      {costNote}
    </Text>,
    <Box key="role-variety" flexDirection="row" columnGap={1} alignItems="center">
      {chip('variety', varietyText, () => saveSetting($, role, { variety: style.variety === false ? undefined : false }), { active: style.variety !== false })}
      <Box flexShrink={1}>
        <Text size="caption" color={dim} dimColor={!Svg} maxLines={1} wrap="truncate-end">
          {varietyNote}
        </Text>
      </Box>
    </Box>,
    title('mixins-title', 'Mix-ins', chips.length === 0 ? 'none yet: agents may wear one in place of the look’s item' : `${chips.length}`),
    <Box key="mixin-chips" flexDirection="row" flexWrap="wrap" columnGap={1} alignItems="center">
      {(pagesOfChips[mixPage] ?? []).map(item =>
        chip(`mixin-del-${item.id}`, chipText(item), () => editDraft($, role, d => ({ ...d, mixins: d.mixins.filter(id => id !== item.id) }))),
      )}
      {chip('mixin-mode', pickText, () => setPicking($, !picking), { active: picking })}
    </Box>,
    mixCount > 1 ? pager('mixins', mixPage, mixCount, to => setPage($, 'mixins', to)) : null,
    isBuiltin ? chip('reset', 'Reset whole role to default', () => resetRole($, role)) : null,
  ]

  return frame(screenHeader('role'), columns('role', RL, left, right))
}

