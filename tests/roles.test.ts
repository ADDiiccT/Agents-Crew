import { expect, test } from 'claude-code/testing'

import { describeCall, familyTotals, modelColor, prettyModel } from '../hooks/roles'

test('model ids in every spelling read as family and version', async () => {
  expect(prettyModel('claude-haiku-5-5')).toBe('Haiku 5.5')
  expect(prettyModel('claude-opus-5-5[1m]')).toBe('Opus 5.5 (1M)')
  expect(prettyModel('us.anthropic.claude-opus-4-1-20250805-v1:0')).toBe('Opus 4.1')
  expect(prettyModel('claude-opus-4-1@20250805')).toBe('Opus 4.1')
  expect(prettyModel('claude-3-5-sonnet-20241022')).toBe('Sonnet 3.5')
  expect(prettyModel('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
  expect(prettyModel('some-gateway-model')).toBe('some-gateway-model')
})

test('model families get their colors', async () => {
  expect(modelColor('claude-haiku-5-5')).toBe('#2E9E5B')
  expect(modelColor('us.anthropic.claude-opus-4-1-20250805-v1:0')).toBe('#B04FC4')
  expect(modelColor('claude-fable-5-2')).toBe('#D9A21B')
  expect(modelColor('mystery')).toBe(undefined)
})

test('file paths show the file name, short, on any OS', async () => {
  expect(describeCall('Read', { file_path: 'C:\\repo\\x.ts' })).toBe('Reading x.ts')
  expect(describeCall('Edit', { file_path: '/a/b/c.tsx' })).toBe('Editing c.tsx')
  const long = describeCall('Write', { file_path: `/tmp/${'n'.repeat(80)}.md` })
  expect(long.length).toBeLessThan(60)
})

test('totals group agents by model family, in family order', async () => {
  const agent = (model: string, tokensIn: number, costUsd: number) =>
    ({ model, tokensIn, tokensOut: 0, costUsd }) as unknown as import('../types').CrewAgent
  const rows = familyTotals([
    agent('claude-opus-5-5', 1000, 0.5),
    agent('claude-haiku-5-5', 200, 0.01),
    agent('', 5, 0),
    agent('claude-opus-4-1@20250805', 500, 0.25),
  ])
  expect(rows.map(r => `${r.label}:${r.agents}:${r.tokens}:${r.costUsd}`)).toEqual([
    'Haiku:1:200:0.01',
    'Opus:2:1500:0.75',
    'Other:1:5:0',
  ])
  expect(rows[0]!.color).toBe('#2E9E5B')
})
