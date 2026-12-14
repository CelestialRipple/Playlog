import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  completionistIds,
  isCompletionText,
  scanBatch,
  summaryProgress,
  withCompletionBadge,
} from '../lib/achievement-index.ts'
import { analyze, indexGames } from '../lib/analysis.ts'
import type { Game, Progress } from '../lib/types.ts'

function game(id: string, progress?: Progress, steamShowcase = false): Game {
  return {
    id,
    kind: 'game',
    name: id,
    platform: id.startsWith('psn') ? 'psn' : 'steam',
    minutes: 8,
    progress,
    steamShowcase,
  }
}

test('PSN 白金不要求额外奖杯，共用奖杯组只计一次，保留各版本游玩时间', () => {
  const partial = {
    unlocked: 44,
    total: 63,
    setId: 'shared',
    trophies: { platinum: 1, gold: 2, silver: 6, bronze: 35 },
  }
  const clean = summaryProgress({
    ...partial,
    recent: [{ name: 'omitted' }],
    lastEarned: '2023-06-02',
  })
  assert.deepEqual(clean, partial)
  const records = indexGames([
    game('psn-1', clean),
    game('psn-2', clean),
    game('psn-3', { ...clean, setId: 'separate' }),
    game('psn-4', {
      unlocked: 1,
      total: 1,
      trophies: { platinum: 0, gold: 1, silver: 0, bronze: 0 },
    }),
  ]).records
  const r = analyze(records)
  assert.deepEqual(
    r.platinum.map((p) => p.game.id),
    ['psn-1', 'psn-3'],
  )
  assert.equal(r.unlocked, 89)
  assert.equal(r.minutes, 32)
  assert.equal(analyze(records, '2026').platinum.length, 0)
  assert.equal(
    analyze(indexGames([game('psn-5', { unlocked: 1, total: 1 })]).records).hasPlatinumData,
    false,
  )
})

test('Steam 仅匹配已解锁的整体完成成就，不依赖最近三项或四舍五入', () => {
  for (const text of [
    '解锁所有成就。',
    '完成其余全部成就',
    'Unlock all other achievements!',
    '獲得所有獎盃。',
  ])
    assert.equal(isCompletionText(text), true, text)
  for (const text of [
    '收集所有道具',
    '解锁所有成就中的三个',
    '解锁所有成就（第一章）',
    'Earn all trophies in Chapter 1',
  ])
    assert.equal(isCompletionText(text), false, text)
  const raw = { unlocked: 51, total: 76 }
  const locked = withCompletionBadge(raw, [
    { earned: false, name: '仁王', description: '解锁所有成就。' },
  ])
  const earned = withCompletionBadge(raw, [
    { earned: true, name: '仁王', description: '解锁所有成就。' },
  ])
  assert.deepEqual(summaryProgress(earned), { ...raw, completionBadge: true })
  const records = indexGames([
    game('steam-1', locked),
    game('steam-2', earned),
    game('steam-3', { unlocked: 42, total: 42 }, true),
    game('steam-4', raw, true),
    game('steam-5', { unlocked: 999, total: 1000 }),
    game('steam-6', undefined, true),
    { ...game('steam-7', { unlocked: 14, total: 14 }), source: 'Steam 库外导入' },
  ]).records
  const r = analyze(records, '', 'steam')
  assert.deepEqual(r.platinum.map((p) => p.game.id).sort(), [
    'steam-2',
    'steam-3',
    'steam-4',
    'steam-6',
    'steam-7',
  ])
  assert.equal(r.progress.length, 6)
  assert.equal(r.unlocked, 51 + 51 + 42 + 51 + 999 + 14)
})

test('完满主义者展柜只采纳已启用的游戏 ID，后台批次覆盖库外记录和较早的奖杯组', () => {
  const featured = completionistIds([
    { customization_type: 23, active: true, slots: [{ appid: 7 }, { appid: 7 }, {}] },
    { customization_type: 23, active: false, slots: [{ appid: 5 }] },
    { customization_type: 22, active: true, slots: [{ appid: 6 }] },
  ])
  assert.deepEqual([...featured], ['steam-7'])
  for (const platform of ['steam', 'psn']) {
    const games = Array.from({ length: 203 }, (_, i) => game(platform + '-' + i))
    const seen = new Set<string>()
    let cursor = 0
    for (let i = 0; i < 35; i++) {
      const batch = scanBatch(games, cursor)
      assert.ok(batch.ids.length <= 20)
      for (const id of batch.ids) seen.add(id)
      cursor = batch.offset
      if (cursor === 0) break
    }
    assert.equal(seen.size, games.length)
    assert.equal(cursor, 0)
  }
})

test('Xbox 每次只补查三个缺总数的条目，失败和已补齐的条目都不会阻塞后续游戏', () => {
  const games: Game[] = Array.from({ length: 7 }, (_, i) => ({
    ...game('xbox-' + i, { unlocked: 1 }),
    platform: 'xbox',
  }))
  games[1].progress = { unlocked: 1, total: 3 }
  const first = scanBatch(games, 0)
  assert.deepEqual(first.ids, ['xbox-0', 'xbox-2', 'xbox-3'])
  games[2].progress = { unlocked: 1, total: 2 }
  const second = scanBatch([...games].reverse(), first.offset)
  assert.deepEqual(second.ids, ['xbox-4', 'xbox-5', 'xbox-6'])
  assert.deepEqual(scanBatch(games, second.offset).ids, ['xbox-0', 'xbox-3', 'xbox-4'])
  assert.deepEqual(scanBatch([games[1]], 0).ids, [])
})

test('云端分批写入不会覆盖别的游戏，按用户隔离并在合并 Steam 库外记录后应用进度', async () => {
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE shelf(k TEXT PRIMARY KEY,value TEXT NOT NULL,updated INTEGER NOT NULL)')
  const env = {
    PLATFORMS: JSON.stringify({
      steam: { id: '123', secret: 'not-used' },
      psn: { id: 'me', revision: 'p', secret: 'offline' },
      xbox: { id: '', revision: 'x', secret: 'offline' },
    }),
    DB: {
      prepare(sql: string) {
        const stmt = db.prepare(sql)
        return {
          bind(...args: (string | number)[]) {
            return { run: () => stmt.run(...args), all: () => ({ results: stmt.all(...args) }) }
          },
        }
      },
    },
  } as unknown as import('../cloud/runtime.ts').Env
  Object.assign(globalThis, {
    __INITIAL__: JSON.stringify({
      feeds: [
        { platform: 'steam', configured: true, history: [game('steam-1')] },
        {
          platform: 'psn',
          configured: true,
          history: [game('psn-trophy-a', { unlocked: 2, total: 8, setId: 'a' })],
        },
        {
          platform: 'xbox',
          configured: true,
          history: [{ id: 'xbox-2', platform: 'xbox', progress: { unlocked: 2, total: 32 } }],
        },
      ],
      douban: { movies: [] },
    }),
  })
  const { within, put, keyFor, scope } = await import('../cloud/runtime.ts')
  const { rememberProgress } = await import('../cloud/progress.ts')
  const { getActivity } = await import('../cloud/catalog.ts')
  try {
    await within(env, false, async () => {
      await put(keyFor('games-psn', 'p'), JSON.stringify([game('psn-1')]))
      await put(
        keyFor('games-xbox', 'x'),
        JSON.stringify([{ id: 'xbox-2', platform: 'xbox', progress: { unlocked: 4 } }]),
      )
      await rememberProgress({}, { xbox: { minutes: { 'xbox-2': 47 } } })
      const { feeds } = await getActivity()
      const xbox = feeds.find((f) => f.platform === 'xbox')!.history[0]
      assert.equal(xbox.minutes, 47)
      assert.deepEqual(xbox.progress, { unlocked: 4, total: 32 })
      assert.equal(feeds.find((f) => f.platform === 'psn')!.history.length, 2)
      await rememberProgress({}, { psn: { visible: [] } })
      assert.equal((await getActivity()).feeds.find((f) => f.platform === 'psn')!.history.length, 1)
      await put(
        keyFor('import-steam', '123'),
        JSON.stringify([
          { appid: 2, name: 'Example', minutes: 60, software: false, category: '游戏' },
        ]),
      )
      await rememberProgress(
        { 'steam-1': { unlocked: 51, total: 76, completionBadge: true } },
        { steam: { offset: 2, showcase: ['steam-1'] } },
      )
      await rememberProgress({ 'steam-2': { unlocked: 14, total: 14 } })
      const steam = (await getActivity()).feeds.find((f) => f.platform === 'steam')!
      assert.equal(steam.history.find((g) => g.id === 'steam-1')?.steamShowcase, true)
      assert.equal(analyze(indexGames(steam.history).records).platinum.length, 2)
      await rememberProgress({}, { steam: { offset: 0, showcase: [] } })
      const next = (await getActivity()).feeds.find((f) => f.platform === 'steam')!
      assert.ok(!next.history.find((g) => g.id === 'steam-1')?.steamShowcase)
      assert.equal(analyze(indexGames(next.history).records).platinum.length, 2)
    })
    await within(
      env,
      false,
      async () => {
        scope().config.steam = { id: '123', secret: 'not-used' }
        await rememberProgress({ 'steam-1': { unlocked: 1, total: 76 } })
        assert.equal(
          db.prepare('SELECT count(*) as count FROM shelf WHERE k LIKE ?').get('@reader/%')?.count,
          1,
        )
      },
      'reader',
    )
    await within(env, false, async () => {
      const steam = (await getActivity()).feeds.find((f) => f.platform === 'steam')!
      assert.equal(steam.history.find((g) => g.id === 'steam-1')?.progress?.unlocked, 51)
    })
  } finally {
    db.close()
    Reflect.deleteProperty(globalThis, '__INITIAL__')
  }
})
