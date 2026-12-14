import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Game } from '../lib/types.ts'
import { indexGames, analyze } from '../lib/analysis.ts'

const game = (id: string, patch: Partial<Game> = {}): Game => ({
  id,
  kind: 'game',
  platform: 'psn',
  name: id,
  ...patch,
})
test('分析沿用库条目，未玩、未知、应用与有成就的游戏分别处理', () => {
  const data = indexGames([
    game('a', {
      platform: 'steam',
      date: '2026-02-01',
      minutes: 60,
      progress: { unlocked: 2, total: 2 },
    }),
    game('b', { software: true, minutes: 9999, date: '2021-01-01' }),
    game('c', { platform: 'epic', source: 'Epic Games Launcher' }),
    game('d', { platform: 'epic', progress: { unlocked: 3 } }),
    game('e', { platform: 'steam', unplayed: true, minutes: 0 }),
  ])
  const stats = analyze(data.records)
  assert.deepEqual(data.years, ['2026'])
  assert.equal(stats.entries.length, 4)
  assert.deepEqual(
    stats.unplayed.map((p) => p.game.id),
    ['e'],
  )
  assert.deepEqual(
    stats.unknown.map((p) => p.game.id),
    ['c'],
  )
  assert.equal(stats.played.length, 2)
  assert.equal(stats.minutes, 60)
  assert.equal(stats.unlocked, 5)
  assert.equal(stats.platinum.length, 1)
  assert.equal(stats.undated, 1)
  assert.equal(analyze(data.records, '2026', 'epic').played.length, 0)
  assert.equal(analyze(data.records, '', 'epic').unlocked, 3)
  assert.equal(analyze(data.records, '2026').unlocked, 0)
})
test('跨年游戏不推测期间的月份或时长，Steam 最近日期不足以分配时长', () => {
  const data = indexGames([
    game('a', { firstDate: '2022-04-01', date: '2026-04-03', minutes: 800 }),
    game('b', { platform: 'steam', date: '2026-04-03', minutes: 990, recentMinutes: 35 }),
    game('c', { date: 'invalid', minutes: 88 }),
  ])
  assert.deepEqual(data.years, ['2026', '2022'])
  assert.equal(analyze(data.records, '2023').played.length, 0)
  const report = analyze(data.records, '2026')
  assert.equal(report.returning.length, 1)
  assert.equal(report.fresh.length, 0)
  assert.equal(report.peak?.name, '4月')
  assert.equal(report.peak?.items.length, 2)
  assert.equal(report.timed.length, 0)
  assert.equal(analyze(data.records, '2022').fresh.length, 1)
})
test('按北京时间跨日，同月首末和逐日记录合并计数，累计时长不重复相加', () => {
  const data = indexGames([
    game('a', {
      firstDate: '2025-12-31T16:00:00Z',
      date: '2026-01-28T12:01:00Z',
      minutes: 300,
      platform: 'switch',
      facts: { '2026-01-03': '18 分钟' },
    }),
    game('b', {
      platform: 'switch',
      firstDate: '2023-01-09',
      date: '2026-05-02',
      minutes: 1100,
      facts: {
        '2025-06-01': '4 分钟',
        '2026-01-03': '7 分钟',
        '2026-02-30': '58 分钟',
        '2026-02-02': '2 分钟',
      },
    }),
  ])
  const year = analyze(data.records, '2026')
  assert.equal(year.minutes, 309)
  assert.equal(year.fresh.length, 1)
  assert.equal(year.returning.length, 1)
  assert.equal(year.groups[0].items.length, 2)
  assert.equal(year.activeMonths.length, 3)
  assert.equal(analyze(data.records, '2025').minutes, 4)
  assert.equal(analyze(data.records).minutes, 1400)
})
test('时长分组覆盖临界值并保留缺少时长的日期，不将其当作零时长', () => {
  const records = indexGames(
    [0, 60, 300, 1200, 3000, 6000, undefined].map((minutes, i) =>
      game('a' + i, { date: '2026-01-03', minutes }),
    ),
  ).records
  const r = analyze(records)
  assert.deepEqual(
    r.groups.map((g) => g.items.length),
    [1, 1, 1, 1, 1, 1],
  )
  assert.equal(r.played.length, 7)
  assert.equal(r.timed.length, 6)
  assert.equal(analyze([], '2026').peak, undefined)
})

test('两代 Switch 的同名 ID 使用较大时长并合并日期，保留其他平台，过滤未标分类的 Steam 工具', () => {
  const records = indexGames([
    game('switch-1', {
      platform: 'switch',
      firstDate: '2020-01-01',
      date: '2025-02-01',
      minutes: 300,
      facts: { 'Title ID': 'A1', '2025-02-01': '3 分钟' },
    }),
    game('switch-2', {
      platform: 'switch',
      firstDate: '2025-03-01',
      date: '2025-12-01',
      minutes: 410,
      facts: { 'Title ID': 'a1', '2025-02-01': '8 分钟', '2025-03-01': '15 分钟' },
    }),
    game('psn-1', { minutes: 40, facts: { 'Title ID': 'A1' } }),
    game('steam-250820', { platform: 'steam', minutes: 15000 }),
    game('steam-908520', { platform: 'steam', minutes: 15000 }),
  ]).records
  assert.equal(records.length, 2)
  assert.equal(analyze(records).minutes, 450)
  const report = analyze(records, '2025')
  assert.equal(report.minutes, 23)
  assert.equal(report.played.length, 1)
  assert.equal(report.returning.length, 1)
  assert.equal(report.activeMonths.length, 3)
})
