import { designerData, printCover } from '../lib/designer.ts'
import { analyze, indexGames } from '../lib/analysis.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { completed, featured, parseCard, initialProfile, buildCard } from '../lib/gamecard.ts'
import type { Feed, Game } from '../lib/types.ts'

const game = (n: number): Game => ({
  kind: 'game',
  id: 'steam-' + n,
  platform: 'steam',
  name: 'Example ' + n,
  minutes: n * 10,
  date: new Date(n * 10000000).toISOString(),
})
const pool = [
  game(1),
  game(2),
  game(3),
  game(4),
  game(5),
  { ...game(6), unplayed: true },
  { ...game(7), software: true },
]
test('名片只接受手动填写的展示字段，隐藏未发布的精选', () => {
  assert.deepEqual(
    parseCard({ ...initialProfile, token: 'bad', picks: ['steam-1'] }),
    initialProfile,
  )
  for (const input of [
    { mode: 'custom' },
    { mode: 'constructor' },
    { name: ' ' },
    { name: 'a'.repeat(25) },
    { mode: 'custom', picks: ['steam-1', 'steam-1'] },
    { ids: {} },
    { mode: 'custom', picks: pool.map((g) => g.id) },
  ])
    assert.throws(() => parseCard({ ...initialProfile, ...input }))
})
test('名片按动态游玩顺序或手动精选顺序取最多四款，忽略未玩及软件', () => {
  const feed: Feed = {
    platform: 'steam',
    configured: true,
    stale: false,
    failed: false,
    presence: { state: 'playing', current: game(2) },
    history: pool,
  }
  const card = buildCard(initialProfile, [feed])
  assert.deepEqual(
    card.games.map((g) => g.id),
    ['steam-2', 'steam-5', 'steam-4', 'steam-3'],
  )
  assert.equal(card.total, 5)
  assert.deepEqual(
    featured({ ...initialProfile, mode: 'longest' }, pool).map((g) => g.minutes),
    [50, 40, 30, 20],
  )
  const picks = ['steam-1', 'steam-4', 'steam-3']
  assert.deepEqual(
    featured({ ...initialProfile, mode: 'custom', picks }, pool).map((g) => g.id),
    picks,
  )
})
test('全成就排除部分进度、缺失总数和零成就', () => {
  assert(!completed({ unlocked: 0, total: 0 }))
  assert(!completed({ unlocked: 5, percent: 100 }))
  assert(!completed({ unlocked: 7, total: 8 }))
  const full = { ...game(5), progress: { unlocked: 5, total: 5 } }
  assert.deepEqual(featured({ ...initialProfile, mode: 'complete' }, [...pool, full]), [full])
})

test('自动展示同一个 Switch Title ID 只保留一个位置，最近和最久各自排序', () => {
  const onSwitch: Game = {
    ...game(1),
    platform: 'switch',
    id: 'switch-hac',
    minutes: 80,
    facts: { 'Title ID': 'AC01' },
  }
  const onSwitch2: Game = {
    ...onSwitch,
    id: 'switch-bee',
    minutes: 50,
    facts: { 'Title ID': 'ac01' },
  }
  const games = [onSwitch2, onSwitch, game(3)]
  assert.deepEqual(featured(initialProfile, games), [onSwitch2, game(3)])
  assert.deepEqual(featured({ ...initialProfile, mode: 'longest' }, games), [onSwitch, game(3)])
  assert.equal(games.length, 3)
})

test('名片与排行共用可搜索的游戏列表，包含未玩游戏，排除工具和私人字段', () => {
  const feed: Feed = {
    platform: 'steam',
    configured: true,
    stale: false,
    failed: false,
    presence: { state: 'offline' },
    history: [
      ...pool,
      {
        ...game(524220),
        name: 'NieR:Automata',
        facts: { note: 'private' },
        cover: 'https://example.org/a?token=private',
      },
    ],
  }
  const result = designerData(
    'alice',
    true,
    { ...initialProfile, mode: 'custom', picks: ['steam-1'] },
    [feed],
  )
  assert.deepEqual(result.picks, ['steam-1', 'steam-524220', 'steam-5'])
  assert.equal(result.games.length, 7)
  assert.equal(result.games[0].title, '尼尔：机械纪元')
  assert.equal(result.games[0].alias, 'NieR:Automata')
  assert.ok(!JSON.stringify(result).includes('private'))
})
test('名片和排行按年度总结筛选，跨年只计有记录的年份，保留原有草稿 ID', () => {
  const steam: Game[] = [
    { ...game(1), firstDate: '2022-09-01', date: '2026-01-01' },
    { ...game(2), firstDate: '2026-02-01', date: '2026-03-12' },
    { ...game(3), date: '2026-01-01', unplayed: true },
    { ...game(4), date: undefined },
    { ...game(5), date: 'invalid' },
    { ...game(250820), date: '2026-05-01' },
  ]
  const original: Game = {
    ...game(6),
    id: 'switch-hac',
    platform: 'switch',
    date: '2023-02-01',
    facts: { 'Title ID': 'ac01', '2025-12-01': '35 分钟', '2024-10-01': '0 分钟' },
  }
  const newer: Game = {
    ...original,
    id: 'switch-bee',
    minutes: 90,
    date: '2026-05-01',
    facts: { 'Title ID': 'AC01', '2026-05-02': '15 分钟' },
  }
  const feeds: Feed[] = [steam, [original, newer]].map((history) => ({
    history,
    platform: history[0].platform,
    configured: true,
    stale: false,
    failed: false,
    presence: { state: 'offline' },
  }))
  const { games } = designerData('alice', true, initialProfile, feeds)
  const ids = (year: string) => games.filter((g) => g.years?.includes(year)).map((g) => g.id).sort()
  assert.deepEqual(ids('2026'), ['steam-1', 'steam-2', 'switch-bee'])
  assert.deepEqual(ids('2025'), ['switch-bee'])
  assert.deepEqual(ids('2024'), [])
  assert.deepEqual(ids('2022'), ['steam-1'])
  assert.deepEqual(games.find((g) => g.id === 'steam-2')?.years, ['2026'])
  assert.ok(games.some((g) => g.id === original.id))
  assert.ok(games.some((g) => g.id === 'steam-3'))
  assert.ok(!JSON.stringify(games).includes('2025-12-01'))
  const { records, years } = indexGames([...steam, original, newer])
  for (const year of years) {
    assert.deepEqual(ids(year), analyze(records, year).played.map((p) => p.game.id).sort())
  }
})

test('导出仅代取本库指定图片域名，不跟随重定向且限制返回类型', async (t) => {
  const src = 'https://image.api.playstation.com/cover.jpg'
  const feeds: Feed[] = [
    {
      platform: 'psn',
      configured: true,
      stale: false,
      failed: false,
      presence: { state: 'offline' },
      history: [
        { ...game(1), id: 'psn-1', platform: 'psn', cover: src },
        { ...game(2), id: 'psn-2', platform: 'psn', cover: 'https://example.org/no.jpg' },
      ],
    },
  ]
  let type = 'image/jpeg'
  const mock = t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    assert.equal(input, src)
    assert.equal(init.redirect, 'error')
    assert.equal(init.credentials, 'omit')
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': type } })
  })
  assert.equal((await printCover(feeds, 'psn-2')).status, 404)
  assert.equal((await printCover(feeds, src)).status, 404)
  assert.equal(mock.mock.callCount(), 0)
  const res = await printCover(feeds, 'psn-1')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'private, no-store')
  type = 'text/html'
  assert.equal((await printCover(feeds, 'psn-1')).status, 404)
})
