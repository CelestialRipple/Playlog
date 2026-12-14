import { test } from 'node:test'
import assert from 'node:assert/strict'
import { launcherGames } from '../scripts/epic-launcher.ts'
import { epicGames, mergeEpicGames, officialEpicGames, withLauncherGames } from '../lib/epic.ts'
import { candidate, InvalidConnection } from '../lib/connections.ts'
import { buildCard, initialProfile, parseCard } from '../lib/gamecard.ts'
import { safeJSON, scope, within, type Env } from '../cloud/runtime.ts'
import { livePlatforms, platforms, type Feed } from '../lib/types.ts'

const profile = { id: '11223344556677889900aabbccddeeff', secret: 'example-private-api-key' }
const game = {
  sandboxId: 'sandbox-0',
  totalUnlocked: 9,
  totalXP: 900,
  playerAwards: [],
  productAchievements: { totalAchievements: 10, totalProductXP: 1000 },
  completionPercentage: 0.9,
  baseOfferForSandbox: {
    keyImages: [
      { type: 'Thumbnail', url: 'https://cdn1.epicgames.com.evil.test/foo' },
      { type: 'OfferImageTall', url: 'https://cdn2.epicgames.com/game.jpg?token=xxx' },
      { type: 'OfferImageWide', url: 'https://cdn1.epicgames.com/banner.jpg' },
    ],
  },
  product: { name: 'Game 0', slug: 'game-0' },
  accountId: profile.id,
  displayName: 'unlisted-name',
}
const page = (items: unknown[], nextCursor: string | null = null) =>
  Response.json({
    data: { achievements: items },
    meta: { pagination: { hasMore: !!nextCursor, nextCursor } },
  })

test('Epic 只接受公开档案 URL 或账号 ID，Key 独立传递', () => {
  assert.deepEqual(
    candidate(
      'epic',
      'https://store.epicgames.com/zh-CN/u/' + profile.id + '/achievements',
      profile.secret,
    ),
    profile,
  )
  assert.deepEqual(candidate('epic', profile.id.toUpperCase(), profile.secret), profile)
  for (const id of ['nickname', 'https://other.test/u/' + profile.id, profile.id + '/games'])
    assert.throws(() => candidate('epic', id, profile.secret), InvalidConnection)
  assert.throws(() => candidate('epic', profile.id, ''), InvalidConnection)
})

test('Epic 依次读取游标、合并重复记录、只保留公开的游戏字段，不制造游玩时间', async (t) => {
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (input: string, init: RequestInit) => {
    requests++
    const url = new URL(input)
    assert.equal(url.origin, 'https://api.egdata.app')
    assert.equal(url.pathname, '/v1/profiles/' + profile.id + '/games')
    assert.equal(url.searchParams.get('limit'), '100')
    assert(!input.includes(profile.secret))
    assert.equal(new Headers(init.headers).get('X-API-Key'), profile.secret)
    assert.equal(init.redirect, 'error')
    if (requests === 1) return page([game], 'cursor+1/??')
    assert.equal(url.searchParams.get('cursor'), 'cursor+1/??')
    return page([
      game,
      {
        ...game,
        sandboxId: 'other',
        totalUnlocked: 10,
        product: { name: 'Game 1', slug: '//bad' },
      },
    ])
  })
  const results = await epicGames(profile)
  assert.equal(requests, 2)
  assert.equal(results.length, 2)
  const [first, last] = results
  assert.equal(first.url, 'https://store.epicgames.com/zh-CN/p/game-0')
  assert.equal(last.url, undefined)
  assert.equal(first.cover, 'https://cdn2.epicgames.com/game.jpg')
  assert.deepEqual(first.progress, { unlocked: 9, total: 10, score: 900, maxScore: 1000 })
  assert.equal(first.date, undefined)
  assert.equal(first.minutes, undefined)
  const out = JSON.stringify(results)
  for (const k of [profile.id, profile.secret, 'unlisted-name', 'evil.test', 'token=xxx'])
    assert(!out.includes(k))
  const epic: Feed = {
    platform: 'epic',
    configured: true,
    history: results,
    failed: false,
    stale: false,
    presence: { state: 'unknown' },
  }
  assert.deepEqual(buildCard(initialProfile, [epic]).games, [])
  const [completed] = buildCard({ ...initialProfile, mode: 'complete' }, [epic]).games
  assert.equal(completed.id, 'epic-other')
  assert.equal(completed.progress?.score, 900)
})

test('Epic 权限错误、截断和重复游标不会发布部分结果，也不回显服务端内容', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => page([game], 'same'))
  await assert.rejects(epicGames(profile), /cursor/)
  assert.equal(mock.mock.callCount(), 2)
  mock.mock.mockImplementation(async () => page([{ ...game, product: { name: profile.secret } }]))
  await assert.rejects(epicGames(profile), /Unsafe/)
  mock.mock.mockImplementation(async () =>
    Response.json({
      data: { achievements: [game] },
      meta: { pagination: { hasMore: false, total: 2 } },
    }),
  )
  await assert.rejects(epicGames(profile), /Incomplete/)
  for (const status of [401, 403, 404, 429]) {
    mock.mock.mockImplementation(async () => new Response(profile.secret, { status }))
    await assert.rejects(
      epicGames(profile),
      (err: Error) => err instanceof InvalidConnection && !err.message.includes(profile.secret),
    )
  }
})

test('旧版名片兼容 Epic，档案源不影响实时状态，绑定与其他平台分开', async () => {
  const ids = { steam: 'Demo', psn: '', switch: '', xbox: '' }
  const legacy = parseCard({ ...initialProfile, ids })
  assert.deepEqual(legacy.ids, { ...ids, epic: '' })
  assert(platforms.includes('epic'))
  assert(!livePlatforms.some((p) => String(p) === 'epic'))
  const env = {
    PLATFORMS: JSON.stringify({ psn: { id: 'me', secret: 'private-psn' } }),
    EPIC_PROFILE: JSON.stringify(profile),
  } as Env
  await within(env, false, async () => {
    assert.deepEqual(scope().config.epic, profile)
    assert.equal(scope().config.psn?.id, 'me')
    assert.throws(() => safeJSON({ key: profile.secret }))
    assert.throws(() => safeJSON({ id: profile.id }))
  })
  await within({ ...env, EPIC_PROFILE: 'null' }, false, async () => {
    assert.equal(scope().config.epic, null)
    assert.equal(scope().config.psn?.id, 'me')
  })
})

test('空档案只在用户 ID 匹配且公开游戏总数为零时验证成功', async (t) => {
  let accountId = profile.id
  let totalGames = 0
  const mock = t.mock.method(globalThis, 'fetch', async (input: string) => {
    if (input.includes('/games?')) return page([])
    assert.equal(input, 'https://api.egdata.app/v1/profiles/' + profile.id + '/information')
    return Response.json({ data: { epicAccountId: accountId, stats: { totalGames } } })
  })
  assert.deepEqual(await epicGames(profile), [])
  assert.equal(mock.mock.callCount(), 2)
  totalGames = 1
  await assert.rejects(epicGames(profile), InvalidConnection)
  totalGames = 0
  accountId = '0'.repeat(32)
  await assert.rejects(epicGames(profile), InvalidConnection)
})

const importedGame = {
  sandboxId: 'abc',
  name: 'Demo',
  slug: 'demo',
  cover: 'https://cdn1.epicgames.com/cover.jpg?token=hidden',
  banner: 'https://cdn1.epicgames.com.evil.test/banner',
  unlocked: 3,
  total: 10,
  score: 25,
  maxScore: 100,
  accountId: profile.id,
  secret: profile.secret,
  minutes: 300,
  date: '2025-01-01',
}

test('官方成就只导入公开字段，保留零进度，拒绝重复或矛盾的记录', () => {
  const [saved] = officialEpicGames([{ ...importedGame, unlocked: 0, score: 0 }])
  assert.equal(saved.cover, 'https://cdn1.epicgames.com/cover.jpg')
  assert.equal(saved.banner, undefined)
  assert.equal(saved.date, undefined)
  assert.equal(saved.minutes, undefined)
  assert.equal(saved.progress?.unlocked, 0)
  assert.equal(saved.progress?.score, 0)
  assert(!JSON.stringify(saved).includes(profile.id))
  assert(!JSON.stringify(saved).includes(profile.secret))
  assert.throws(() => officialEpicGames([importedGame, importedGame]))
  assert.throws(() => officialEpicGames([{ ...importedGame, unlocked: 11 }]))
  assert.throws(() => officialEpicGames([{ ...importedGame, score: 101 }]))
  assert.throws(() => officialEpicGames([{ ...importedGame, score: -1 }]))
  assert.throws(() => officialEpicGames([]))
})

test('egdata 为空、漏游戏、进度滞后时保留官方快照，追平后按 ID 接管', () => {
  const saved = officialEpicGames([importedGame, { ...importedGame, sandboxId: 'second' }])
  assert.deepEqual(mergeEpicGames([], saved), saved)
  const current = { ...saved[0], source: 'egdata', cover: undefined }
  for (const progress of [
    undefined,
    { unlocked: 3, score: 25 },
    { unlocked: 2, total: 10, score: 25, maxScore: 100 },
    { unlocked: 3, total: 10, score: 10, maxScore: 100 },
  ])
    assert.deepEqual(mergeEpicGames([{ ...current, progress }], saved), saved)
  const recovered = mergeEpicGames([current], saved)
  assert.equal(recovered[0].source, 'egdata')
  assert.equal(recovered[0].cover, saved[0].cover)
  assert.equal(recovered[1].source, 'Epic Games Store')
  const newer = { ...current, progress: { unlocked: 5, total: 10, score: 55, maxScore: 100 } }
  const merged = mergeEpicGames([newer, { ...current, id: 'epic-new' }], saved)
  assert.equal(merged.length, 3)
  assert.equal(merged.find((g) => g.id === saved[0].id)?.progress?.score, 55)
  assert.equal(saved[0].progress?.score, 25)
})

const base = {
  id: '1'.repeat(32),
  namespace: 'abc',
  title: 'Example',
  categories: [{ path: 'games' }, { path: 'applications' }],
  developer: 'Example Studio',
  releaseInfo: [{ platform: ['Mac', 'Windows'] }],
  keyImages: [
    { type: 'DieselGameBoxTall', url: 'https://cdn1.epicgames.com/item/image.png?token=hidden' },
    { type: 'DieselGameBox', url: 'https://cdn1.epicgames.com.evil.test/x.jpg' },
  ],
  customAttributes: { OwnershipToken: profile.secret, FolderName: '/Users/private' },
  accountId: profile.id,
  lastModifiedDate: '2026-01-01',
}
test('启动器仅导入游戏本体和独立版本，过滤 DLC、测试服、内部字段和重复项', () => {
  const id = '2'.repeat(32)
  const games = launcherGames([
    { ...base, id, title: 'Example Redux' },
    base,
    base,
    { ...base, id: '3'.repeat(32), mainGameItem: { id: base.id } },
    { ...base, id: '4'.repeat(32), categories: [{ path: 'games' }, { path: 'digitalextras' }] },
    { ...base, id: '5'.repeat(32), title: 'Example - Public Testing' },
    { ...base, id: '6'.repeat(32), categories: [{ path: 'software' }] },
  ])
  assert.equal(games.length, 2)
  assert.equal(games[0].id, 'epic-abc')
  assert.equal(games[1].id, 'epic-abc-' + id)
  assert.equal(games[0].facts?.支持平台, 'Windows / macOS')
  assert.equal(games[0].cover, 'https://cdn1.epicgames.com/item/image.png')
  assert.equal(games[0].banner, undefined)
  assert.equal(games[0].date, undefined)
  assert.equal(games[0].minutes, undefined)
  assert.equal(games[0].unplayed, undefined)
  for (const text of [profile.id, profile.secret, 'hidden', '/Users/', '2026-01-01'])
    assert(!JSON.stringify(games).includes(text))
  assert.throws(() => launcherGames([{ ...base, title: 'x@example.com' }]))
  assert.throws(() => launcherGames([{ ...base, title: '????' }]))
  assert.throws(() => launcherGames([]))
})

test('Epic 启动器按游戏补充，无论成就源是否为空都保留独有记录，版本不重复计成就', () => {
  const games = launcherGames([base, { ...base, id: '2'.repeat(32), title: 'Example Redux' }])
  const saved = officialEpicGames([importedGame, { ...importedGame, sandboxId: 'other' }])
  assert.deepEqual(withLauncherGames([], games), games)
  const combined = withLauncherGames(saved, games)
  assert.equal(combined.length, 3)
  assert.equal(combined[0].source, 'Epic Games Store')
  assert.equal(combined[0].progress?.unlocked, 3)
  assert.equal(combined[0].facts?.开发商, base.developer)
  assert.equal(combined[1].id, 'epic-other')
  assert.equal(combined[2].progress, undefined)
  assert.deepEqual(withLauncherGames(combined, games), combined)
})
