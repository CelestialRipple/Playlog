import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import type { Game } from '../lib/types.ts'
import {
  checked,
  issue,
  hour,
  minute,
  plan,
  report,
  trophyGame,
  type ProgressIndex,
  type Job,
} from '../cloud/achievement-scan.ts'
import { readSteamBadges } from '../lib/achievements.ts'
import { xboxTitleProgress } from '../lib/xbox.ts'
import { keyFor, within, put, type Env } from '../cloud/runtime.ts'

const game = (id: string): Game => ({
  id,
  name: id,
  platform: id.split('-')[0] as Game['platform'],
  kind: 'game',
  minutes: 10,
})
const now = 1700000000000
const job: Job = {
  uid: 'owner',
  provider: 'steam',
  binding: 'key',
  started: now,
  due: now,
  leased: 0,
  failures: 0,
  manual: 0,
}

test('500 款 Steam 首次补查可断点继续，包含库外与未玩，旧记录和查询失败不会堵塞后续批次', () => {
  const games = Array.from({ length: 500 }, (_, i) => ({
    ...game('steam-' + i),
    unplayed: i >= 495,
  }))
  const index: ProgressIndex = { progress: {}, checks: {} }
  const seen = new Set()
  for (let tick = 1; tick <= 36; tick++) {
    const { batch } = plan(tick % 2 ? games : [...games].reverse(), index, job, now + tick * minute)
    if (!batch.length) break
    assert.ok(batch.length <= 15)
    for (const g of batch) {
      assert.ok(!seen.has(g.id))
      seen.add(g.id)
      index.checks![g.id] = checked(g, 'unavailable', undefined, now + tick * minute)
    }
  }
  assert.equal(seen.size, 500)
  assert.equal(plan(games, index, { ...job, started: now + hour }, now + hour).batch.length, 0)
  assert.equal(
    plan(games, index, { ...job, manual: 1, started: now + hour }, now + hour).batch.length,
    15,
  )
  games[452].minutes = 30
  assert.equal(
    plan(games, index, { ...job, started: now + hour }, now + hour).batch[0].id,
    games[452].id,
  )
})

test('限流、失败重试、已查与有总数分别计算，延迟到期前不会重发请求', () => {
  const g = game('xbox-1')
  g.progress = { unlocked: 2 }
  const second = game('xbox-2')
  second.progress = { unlocked: 5, total: 7 }
  const index: ProgressIndex = {
    progress: {},
    checks: { [g.id]: checked(g, 'temporary', undefined, now) },
  }
  const retry = plan([g], index, { ...job, provider: 'xbox' }, now)
  assert.equal(retry.batch.length, 0)
  assert.equal(retry.retry, now + 3 * minute)
  assert.equal(plan([g], index, { ...job, provider: 'xbox' }, retry.retry).batch.length, 1)
  index.checks![g.id] = checked(g, 'limited', undefined, now)
  assert.equal(
    plan([g], index, { ...job, provider: 'xbox', manual: 1, started: now + minute }, now + minute)
      .batch.length,
    0,
  )
  const result = report([g, second], index, job)
  assert.equal(result.covered, 1)
  assert.equal(result.checked, 2)
  assert.equal(result.issues.limited, 1)
  assert.equal(result.active, true)
})

test('PSN 隐藏奖杯组不发布，零解锁保留，奖杯时间不作为游玩时间', () => {
  const row = {
    hiddenFlag: false,
    trophyTitleName: 'Vita',
    trophyTitlePlatform: 'PSVITA,PS4',
    trophyTitleIconUrl: 'javascript:bad',
    npCommunicationId: 'NPWR0123_00',
    lastUpdatedDateTime: '2026-01-01',
    definedTrophies: { bronze: 5 },
    earnedTrophies: { bronze: 0 },
  } as import('psn-api').TrophyTitle
  assert.equal(trophyGame({ ...row, hiddenFlag: true }), undefined)
  const extra = trophyGame(row)!
  assert.equal(extra.device, 'PS Vita / PS4')
  assert.equal(extra.source, '仅奖杯记录')
  assert.equal(extra.minutes, undefined)
  assert.equal(extra.date, undefined)
  assert.equal(extra.cover, undefined)
  assert.equal(extra.progress?.unlocked, 0)
  assert.equal(extra.progress?.total, 5)
})

test('区分平台拒绝、无记录、限流和临时故障，不将 Xbox 第一页当成完结', async (t) => {
  const account = { id: '', secret: 'test-only' }
  let status = 403
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json(
      status === 200
        ? {
            content: {
              achievements: [{ isUnlocked: true }],
              pagingInfo: { continuationToken: 'next' },
            },
          }
        : {},
      { status },
    ),
  )
  for (const [code, reason] of [
    [403, 'restricted'],
    [429, 'limited'],
    [500, 'temporary'],
    [400, 'unavailable'],
  ] as const) {
    status = code
    await assert.rejects(readSteamBadges(account, '1'), (e) => issue(e) === reason)
    if (code !== 400)
      await assert.rejects(xboxTitleProgress(account, '1', 1), (e) => issue(e) === reason)
  }
  status = 200
  assert.equal(await xboxTitleProgress(account, '1', 1), undefined)
})

test('D1 队列只领取一次，断点恢复并按绑定隔离，失败时继续使用已知数据', async (t) => {
  const db = new DatabaseSync(':memory:')
  for (const name of ['0001_shelf', '0002_members', '0004_achievements', '0004_achievements'])
    db.exec(readFileSync('cloud/migrations/' + name + '.sql', 'utf8'))
  Object.assign(globalThis, { __INITIAL__: JSON.stringify({ feeds: [], douban: { movies: [] } }) })
  t.after(() => {
    db.close()
    Reflect.deleteProperty(globalThis, '__INITIAL__')
  })
  const { queueProgress, scanStatus, drainScan, rememberProgress } = await import(
    '../cloud/progress.ts'
  )
  const { scanCatalog } = await import('../cloud/catalog.ts')
  const env = {
    PLATFORMS: JSON.stringify({
      steam: { id: '123', secret: 'different-secret', revision: 'first' },
    }),
    DB: {
      prepare(query: string) {
        const st = db.prepare(query)
        let args: (string | number)[] = []
        return {
          bind(...params: (string | number)[]) {
            args = params
            return this
          },
          first: () => st.get(...args) ?? null,
          all: () => ({ results: st.all(...args) }),
          run: () => st.run(...args),
        }
      },
    },
  } as unknown as Env
  let requests = 0
  t.mock.method(globalThis, 'fetch', async (input: URL) => {
    const url = new URL(input)
    if (url.pathname.includes('GetProfileCustomization'))
      return Response.json({ response: { customizations: [] } })
    requests++
    if (url.searchParams.get('appid') === '0') return new Response('', { status: 403 })
    return Response.json({
      playerstats: {
        success: true,
        achievements: [{ achieved: 1, name: '解锁所有成就。' }, { achieved: 0 }],
      },
    })
  })
  const run = <T>(fn: () => Promise<T>) => within(env, true, fn)
  await run(async () => {
    await put(
      keyFor('games-steam', 'first'),
      JSON.stringify(Array.from({ length: 19 }, (_, i) => game('steam-' + i))),
    )
    await rememberProgress({ 'steam-0': { unlocked: 9, total: 12 } })
    await Promise.all([queueProgress(), queueProgress()])
    assert.equal((await scanStatus('steam')).active, true)
  })
  await drainScan(env, { uid: 'owner' })
  await drainScan(env, { uid: 'someone', provider: 'steam' })
  assert.equal(requests, 0)
  await Promise.all([drainScan(env), drainScan(env, { uid: 'owner', provider: 'steam' })])
  assert.equal(requests, 15)
  db.exec('UPDATE achievement_jobs SET due=1')
  await drainScan(env, { uid: 'owner' })
  assert.equal(requests, 19)
  await run(async () => {
    const report = await scanStatus('steam')
    assert.equal(report.active, false)
    assert.equal(report.issues.restricted, 1)
    const { games } = await scanCatalog('steam')
    assert.equal(games[0].progress?.unlocked, 9)
    assert.equal(games[1].progress?.completionBadge, true)
    assert.ok(!JSON.stringify(games).includes('restricted'))
    await queueProgress('steam', true)
  })
  env.PLATFORMS = JSON.stringify({ steam: { id: '456', secret: 'new', revision: 'second' } })
  await drainScan(env)
  assert.equal(requests, 19)
  await run(async () => assert.equal((await scanStatus('steam')).total, 0))
})
