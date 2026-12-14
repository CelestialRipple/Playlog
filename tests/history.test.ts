import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clientTimes } from '../lib/steam-client.ts'
import { mergeSteam } from '../lib/steam.ts'
import { advance } from '../lib/douban.ts'
import { parsePage } from '../lib/movies.ts'
import { displayTitle } from '../lib/types.ts'
import { steamPlays, withSteamPlays } from '../lib/steam-import.ts'
import { steamGame } from '../lib/games.ts'
import { playHistory, importHistory, mergeSwitch } from '../lib/nintendo-history.ts'

test('本机 Steam 只取本人 apps 游玩字段，忽略其它信息及未游玩项目', () => {
  const config = `"UserLocalConfigStore"
{
"Software"
{
"Valve"
{
"Steam"
{
"apps"
{
"524220"
{
"Playtime" "365"
"LastPlayed" "1600000000"
"Other" "123"
"Nested"
{
"Playtime" "900"
}
}
"20"
{
"Playtime" "0"
}
}
"Else"
{
"12"
{
"Playtime" "800"
}
}
}
}
}
}`
  const records = clientTimes(config)
  assert.deepEqual(records, [{ appid: 524220, playtime_forever: 365, rtime_last_played: 1600000000 }])
  assert.equal(displayTitle(steamGame(records[0])), '尼尔：机械纪元')
})

test('合并 Steam 时长不重复累加，仅标记额外项目，略过配置及 DLC', () => {
  const games = mergeSteam(
    [
      { appid: 2, playtime_forever: 88, rtime_last_played: 95 },
      { appid: 3, playtime_forever: 0 },
    ],
    [
      { appid: 2, playtime_forever: 78 },
      { appid: 4, playtime_forever: 30 },
      { appid: 5, playtime_forever: 235 },
    ],
    [
      { appid: 2, playtime_forever: 90, rtime_last_played: 90 },
      { appid: 5, playtime_forever: 365, rtime_last_played: 100 },
      { appid: 6, playtime_forever: 10, appType: 'config' },
      { appid: 7, playtime_forever: 1, appType: 'dlc' },
      { appid: 8, playtime_forever: 56 },
    ],
  )
  assert.equal(games.length, 5)
  assert.equal(games[0].playtime_forever, 365)
  assert.equal(games[0].source, '近期游玩与本机客户端')
  assert.equal(games[1].rtime_last_played, 95)
  assert.equal(games[1].source, undefined)
  assert.equal(games.filter((g) => g.source).length, 3)
})

test('豆瓣追踪下一页并保留旧记录，拒绝重复页和异常截断', () => {
  function page(ids: number[], next?: number) {
    const rows = ids
      .map(
        (id) =>
          `<div class="item"><div class="title"><a href="https://movie.douban.com/subject/${id}/"><em>测试 ${id}</em></a></div><span class="date">2020-01-01</span></div>`,
      )
      .join('')
    return parsePage(
      `<title>想看 (3)</title><div class="grid-view">${rows}</div>${next ? '<div class="paginator"><span class="next"><a href="?start=' + next + '">下一页</a></span></div>' : ''}`,
      '想看',
    )
  }
  const first = page([1, 2], 2)
  const a = advance(undefined, first, first, 0)
  assert.equal(a.next, 2)
  assert.throws(() => advance(a, first, first, 2), /Repeated/)
  assert.throws(() => advance(undefined, first, page([1]), 0), /Unexpected/)
  const done = advance(a, first, page([3]), 2)
  assert.equal(done.next, undefined)
  assert.deepEqual(
    done.movies.map((m) => m.action),
    ['想看', '想看', '想看'],
  )
  const updating = advance(done, first, page([2, 3], 2), 0)
  assert.equal(updating.movies.length, 3)
  assert.equal(updating.batch?.length, 2)
  assert.equal(parsePage('<title>在看 (0)</title>', '在看').movies.length, 0)
})

const game = {
  titleId: '01000001',
  titleName: 'Adventure',
  totalPlayedMinutes: 130,
  platform: 'HAC',
  lastPlayedAt: '2024-01-01T00:00:00Z',
}
test('Switch 导入保留可见记录，去除登录字段，按设备和游戏 ID 合并观测', () => {
  const raw = {
    playHistories: [
      { ...game, imageUrl: 'https://invalid.test/test.jpg', token: 'omit-me' },
      { ...game, platform: 'Nintendo_Switch_2' },
      { ...game, titleId: '2' },
      { ...game, platform: 'Wii U' },
    ],
    hiddenTitleList: ['2'],
    recentPlayHistories: [
      { playedDate: '2024-01-01', dailyPlayHistories: [{ ...game, totalPlayedMinutes: 40 }] },
    ],
  }
  const games = importHistory(raw)
  assert.equal(games.length, 2)
  assert.equal(games[0].cover, undefined)
  assert.equal(games[0].facts?.['2024-01-01'], '40 分钟')
  assert.equal(games[1].device, 'Switch 2')
  assert.ok(!JSON.stringify(games).includes('omit-me'))
  const observed = { ...games[0], name: 'Another language', minutes: 120, date: '2024-01-02T00:00:00Z' }
  const all = mergeSwitch(playHistory(raw), [observed])
  assert.equal(all.length, 2)
  assert.equal(all[0].minutes, 130)
  assert.equal(all[0].date, observed.date)
  assert.throws(() => importHistory({ playHistories: [{ ...game, totalPlayedMinutes: -1 }] }))
  assert.throws(() => importHistory({ session_token: 'bad' }))
})

test('Switch 兼容带时间的每日历史，并区分同名跨设备游玩', () => {
  const second = { ...game, platform: 'BEE' }
  const all = playHistory({
    playHistories: [game, second],
    recentPlayHistories: [
      {
        playedDate: '2026-12-01T00:00:00Z',
        dailyPlayHistories: [{ ...second, totalPlayedMinutes: 37 }],
      },
      { playedDate: 'invalid', dailyPlayHistories: [game] },
    ],
  })
  assert.equal(all[0].device, 'Switch')
  assert.equal(all[1].device, 'Switch 2')
  assert.equal(all[1].facts?.['2026-12-01'], '37 分钟')
  assert.equal(all[0].facts?.['2026-12-01'], undefined)
  assert.equal(all[0].facts?.invalid, undefined)
})

test('Steam 库外快照仅包含展示字段，网络库同步后不重复计时或覆盖已有成就', () => {
  const other = {
    appid: 524220,
    name: 'NieR',
    playtime_forever: 365,
    rtime_last_played: 1600000000,
    secret: 'hidden',
  }
  const owned = steamGame({ appid: 1, name: 'owned' })
  const extra = steamPlays(
    [
      other,
      other,
      { appid: 1, playtime_forever: 7 },
      { appid: 2, name: 'Tiny Demo', playtime_forever: 4 },
      { appid: 3, appType: 'tool', playtime_forever: 1 },
      { appid: 4, playtime_forever: 0 },
    ],
    [owned],
    [],
  )
  assert.equal(extra.length, 3)
  assert(!JSON.stringify(extra).includes('hidden'))
  const library = withSteamPlays([owned], extra)
  assert.equal(library.length, 4)
  assert.equal(library.find((g) => g.id === 'steam-2')?.facts?.应用类型, '试玩版')
  assert.equal(library.find((g) => g.id === 'steam-3')?.software, true)
  const purchased = {
    ...steamGame({ ...other, playtime_forever: 400, rtime_last_played: 1590000000 }),
    progress: { unlocked: 2, total: 8 },
  }
  const [game] = withSteamPlays([purchased], extra)
  assert.equal(game.minutes, 400)
  assert.equal(game.date, new Date(1600000000000).toISOString())
  assert.equal(game.source, undefined)
  assert.equal(game.progress?.unlocked, 2)
  assert.equal(withSteamPlays(library, extra).length, library.length)
})
