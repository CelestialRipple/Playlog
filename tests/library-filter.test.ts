import assert from 'node:assert/strict'
import { test } from 'node:test'
import { libraryIndex, queryLibrary, initialFilters, type Sort, type Tab } from '../lib/library.ts'
import { analyze, indexGames } from '../lib/analysis.ts'
import { mergeTrophyOnly, scanBatch } from '../lib/achievement-index.ts'
import { xboxTotal } from '../lib/xbox.ts'
import type { Game } from '../lib/types.ts'

const make = (id: string, patch: Partial<Game> = {}): Game => ({
  kind: 'game',
  platform: 'steam',
  id,
  name: id,
  ...patch,
})
const games = [
  make('steam-1', {
    name: '仁王３',
    originalName: 'Nioh 3',
    minutes: 60,
    date: '2025-12-31T16:01:00Z',
    devices: { Windows: 60 },
    progress: { unlocked: 51, total: 76, completionBadge: true },
  }),
  make('steam-2', {
    name: '游乐园 12',
    minutes: 300,
    progress: { unlocked: 5, total: 6 },
    source: 'Steam 库外导入',
  }),
  make('steam-3', { name: '游乐园 2', minutes: 0, unplayed: true }),
  make('xbox-1', { platform: 'xbox', date: '2025-12-12', progress: { unlocked: 2 } }),
  make('epic-1', { platform: 'epic', progress: { unlocked: 0, total: 50 } }),
  make('steam-250820', { minutes: 123 }),
  make('psn-1', {
    platform: 'psn',
    minutes: 6000,
    progress: { unlocked: 1, total: 3, trophies: { platinum: 1, gold: 0, bronze: 0, silver: 0 } },
  }),
]
const index = libraryIndex(games)
function ids(
  tab: Tab,
  patch: Partial<typeof initialFilters> = {},
  key: Sort = 'date',
  asc = false,
) {
  return queryLibrary(index, tab, { ...initialFilters, ...patch }, key, asc).games.map((g) => g.id)
}
test('游戏库与分析使用相同的游玩、应用和白金标准，筛选交集能为空', () => {
  const r = analyze(indexGames(games).records)
  assert.equal(ids('玩过').length, r.played.length)
  assert.equal(ids('白金').length, r.platinum.length)
  assert.deepEqual(ids('应用'), ['steam-250820'])
  assert.deepEqual(ids('未玩'), ['steam-3'])
  assert.deepEqual(ids('未知'), ['epic-1'])
  assert.deepEqual(ids('库外', { awards: 'one' }), ['steam-2'])
  assert.deepEqual(ids('未玩', { device: 'Windows' }), [])
  assert.deepEqual(
    ids('白金', {
      query: ' NIOH３',
      device: 'Windows',
      year: '2026',
      duration: '1',
      awards: 'partial',
    }),
    ['steam-1'],
  )
  assert.deepEqual(ids('白金', { query: '仁 王 3' }), ['steam-1'])
  assert.deepEqual(ids('玩过', { duration: '5' }), ['steam-2'])
  assert.deepEqual(ids('玩过', { duration: '100' }), ['psn-1'])
})
test('未知和真实零值不同，解锁比例与时长均将缺失值放在最后', () => {
  assert.deepEqual(ids('玩过', { duration: 'missing' }), ['xbox-1'])
  assert.deepEqual(ids('全部', { awards: 'noTotal' }), ['xbox-1'])
  assert.deepEqual(ids('全部', { awards: 'zero' }), ['epic-1'])
  assert.deepEqual(ids('全部', { awards: 'missing' }), ['steam-3', 'steam-250820'])
  assert.deepEqual(ids('玩过', {}, 'progress', true), ['psn-1', 'steam-1', 'steam-2', 'xbox-1'])
  assert.deepEqual(ids('玩过', {}, 'progress'), ['steam-2', 'steam-1', 'psn-1', 'xbox-1'])
  assert.equal(ids('全部', {}, 'time', true)[0], 'steam-3')
  assert.equal(ids('全部', {}, 'time').at(-1), 'epic-1')
  assert.deepEqual(ids('全部', { query: '游乐园' }, 'name', true), ['steam-3', 'steam-2'])
  assert.equal(ids('全部', {}, 'remaining', true)[0], 'steam-2')
  assert.equal(games[0].id, 'steam-1')
})
test('仅奖杯记录保留准确奖杯数，无时长与游玩日期，不占用 PSN 游戏查询批次', () => {
  const trophy = make('psn-trophy-t1', {
    platform: 'psn',
    device: 'PS Vita / PS4',
    source: '仅奖杯记录',
    progress: { unlocked: 9, total: 24, setId: 't1' },
  })
  const same = make('psn-real', { platform: 'psn', progress: trophy.progress })
  assert.deepEqual(mergeTrophyOnly([same], [trophy]), [same])
  assert.deepEqual(mergeTrophyOnly([], [trophy], []), [])
  assert.deepEqual(mergeTrophyOnly([], [trophy, trophy]), [trophy])
  const data = libraryIndex([trophy])
  assert.deepEqual(data.devices, ['PS Vita', 'PS4'])
  const result = queryLibrary(
    data,
    '全部',
    { ...initialFilters, awards: 'trophies', duration: 'missing' },
    'time',
    false,
  )
  assert.deepEqual(result.games, [trophy])
  assert.deepEqual(indexGames(result.games).years, [])
  assert.deepEqual(scanBatch([trophy, same], 0).ids, ['psn-real'])
})
test('Xbox 分页只信有效总数，不能把有下一页的首屏长度当作总数', () => {
  assert.equal(
    xboxTotal({ achievements: [1, 2], pagingInfo: { totalRecords: 90, continuationToken: 'p' } }),
    90,
  )
  assert.equal(
    xboxTotal({ achievements: [1, 2], pagingInfo: { continuationToken: 'p' } }),
    undefined,
  )
  assert.equal(xboxTotal({ achievements: [1, 2], pagingInfo: { totalRecords: 1 } }), undefined)
  assert.equal(xboxTotal({ achievements: [1, 2] }), 2)
})
