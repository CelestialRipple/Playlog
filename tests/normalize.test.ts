import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  steamPresence,
  steamGame,
  observeSwitch,
  switchPresence,
  psnGames,
  psnPresence,
  durationMinutes,
  xboxGames,
  xboxPresence,
} from '../lib/games.ts'
import { recentGames, type Movie } from '../lib/types.ts'
import { mergeMovies, parseCollection, parseRss } from '../lib/movies.ts'
import { firstReel, matchPoster, withPoster } from '../lib/posters.ts'
import { sample } from '../lib/cache.ts'
import type { BasicPresenceResponse, UserPlayedGamesResponse } from 'psn-api'

test('Steam distinguishes online idle, away, offline and playing', () => {
  assert.equal(steamPresence({ personastate: 1 }).state, 'online')
  assert.equal(steamPresence({ personastate: 3 }).state, 'away')
  assert.equal(steamPresence({ personastate: 0 }).state, 'offline')
  assert.throws(() => steamPresence())
  const presence = steamPresence({ personastate: 1, gameid: '11', gameextrainfo: 'Example' })
  const game = steamGame(
    { appid: 11, name: 'Example', rtime_last_played: 1000, playtime_forever: 222 },
    { name: '示例' },
  )
  const games = recentGames([
    { platform: 'steam', configured: true, history: [game], presence, stale: false, failed: false },
  ])
  assert.equal(games.length, 1)
  assert.equal(games[0].name, '示例')
  assert.equal(games[0].minutes, 222)
  assert.equal(games[0].date, '1970-01-01T00:16:40.000Z')
})

test('Switch and Switch 2 use observed titles, ignore empty and stale games and never add minutes twice', () => {
  const playing = (platform: number) =>
    switchPresence(
      {
        friend: {
          presence: {
            platform,
            state: 'ONLINE',
            game: { name: 'Run', totalPlayTime: 90, shopUri: 'javascript:alert()' },
          },
        },
      },
      platform * 100,
    )
  const game = playing(1).current!
  assert.equal(game.device, 'Switch')
  assert.equal(game.url, undefined)
  const history = observeSwitch([game], playing(2).current)
  assert.equal(history[0].device, 'Switch 2')
  assert.equal(history.length, 1)
  assert.equal(history[0].minutes, 90)
  const offline = switchPresence(
    { friend: { presence: { state: 'OFFLINE', game: { name: 'Old' } } } },
    300,
  )
  assert.equal(offline.current, undefined)
  assert.deepEqual(observeSwitch(history, offline.current), history)
  assert.equal(switchPresence({ friend: { presence: { state: 'ONLINE' } } }, 400).state, 'online')
})

test('PSN normalizes durations and suppresses stale titles when offline', () => {
  assert.equal(durationMinutes('PT228H56M33S'), 13736)
  assert.equal(durationMinutes('P1DT1H1M'), 1501)
  assert.equal(durationMinutes('PT0S'), 0)
  assert.equal(durationMinutes(''), undefined)
  const ps = {
    basicPresence: {
      primaryPlatformInfo: { onlineStatus: 'offline' },
      gameTitleInfoList: [{ npTitleId: '123', titleName: 'Run' }],
    },
  } as BasicPresenceResponse
  assert.equal(psnPresence(ps).current, undefined)
  ps.basicPresence.primaryPlatformInfo.onlineStatus = 'online'
  assert.equal(psnPresence(ps).current?.id, 'psn-123')
  const list = psnGames({
    titles: [{ titleId: '123', name: 'Run', category: 'ps5_native_game', playDuration: 'PT1H5M' }],
  } as UserPlayedGamesResponse)
  assert.equal(list[0].minutes, 65)
  assert.equal(list[0].device, 'PS5')
})

test('Xbox excludes the dashboard and background apps, does not substitute achievement dates for play dates', () => {
  const titles = [
    { name: 'Home', state: 'Active' },
    { name: 'Music', placement: 'Background', state: 'Active' },
    { id: 12, name: 'Run', state: 'Active' },
  ]
  assert.equal(xboxPresence({ state: 'Online', devices: [{ titles }] }).current?.name, 'Run')
  assert.equal(xboxPresence([{ state: 'Offline', devices: [{ titles }] }]).state, 'offline')
  const list = xboxGames({
    titles: [
      { name: 'Run', titleId: '12', lastUnlock: '2024-01-01' },
      { name: 'Play', titleHistory: { lastTimePlayed: '2026-07-08T12:34:56Z' } },
      { name: 'Browser', type: 'App' },
    ],
  })
  assert.deepEqual(
    list.map((i) => i.name),
    ['Play', 'Run'],
  )
  assert.equal(list[1].date, undefined)
})

test('Douban uses the mark date and personal rating and refuses login or challenge pages', () => {
  const source =
    '<div class="grid-view"><div class="item"><img src="https://img3.doubanio.com/view/test.jpg"><div class="title"><a href="https://movie.douban.com/subject/123/"><em>例子 / Example</em></a></div><div class="intro">2006-05-02</div><span class="rating4-t"></span><span class="date">2025-10-02</span></div></div>'
  const [m] = parseCollection(source, '看过')
  assert.equal(m.year, '2006')
  assert.equal(m.date, '2025-10-02T00:00:00+08:00')
  assert.equal(m.stars, 4)
  assert.equal(m.originalName, 'Example')
  assert.throws(() => parseCollection('<title>登录</title>', '看过'))
  assert.deepEqual(parseCollection('<title>测试在看的电视剧(0)</title>', '在看'), [])
})

test('RSS keeps only public movie marks and drops wishlist, non-movies and duplicates', () => {
  const xml = `<rss><channel>
    <item><title>想看片</title><link>https://movie.douban.com/subject/2/</link></item>
    <item><title>看过书</title><link>https://book.douban.com/subject/11/</link></item>
    <item><title>看过例子</title><link>https://movie.douban.com/subject/1/</link>
    <description><![CDATA[<p>推荐: 力荐</p>]]></description><pubDate>Sat, 05 Dec 2026 07:17:57 GMT</pubDate></item>
    </channel></rss>`
  const list = parseRss(xml)
  assert.equal(list.length, 1)
  assert.equal(list[0].stars, 5)
  assert.equal(mergeMovies(list, list).length, 1)
  assert.throws(() => parseRss('<title>登录</title>'))
})

test('胶卷只批量读取首屏新鲜、已验证的 TMDB 路径，保留原始海报', async () => {
  const films: Movie[] = Array.from({ length: 25 }, (_, i) => ({
    kind: 'movie',
    id: 'douban-' + i,
    year: '2020',
    action: '看过',
    name: '电影',
    cover: 'original',
  }))
  const result = await firstReel(films, async (keys) => {
    assert.equal(keys.length, 48)
    const updated = Date.now()
    return new Map([
      [keys[0], { value: '"poster1.jpg"', updated }],
      [keys[3], { value: '"poster2.jpg"', updated }],
      [keys[4], { value: '"https://example.org/secret.jpg"', updated }],
      [keys[6], { value: '"expired.jpg"', updated: 0 }],
    ])
  })
  assert.equal(result[0].posterPreview, 'https://image.tmdb.org/t/p/w500/poster1.jpg')
  assert.equal(result[1].posterPreview, 'https://image.tmdb.org/t/p/w500/poster2.jpg')
  assert(result.slice(2).every((f) => !f.posterPreview))
  assert(films.every((f) => !f.posterPreview))
  assert(result.every((f) => f.cover === 'original'))
})

test('poster match requires the title and the release year and refuses ambiguous matches', () => {
  const html = (
    year: number,
    file: string,
  ) => `<div><div><a data-media-type="movie" href="/movie/${file}"><img src="https://media.themoviedb.org/t/p/w94_and_h141_face/${file}.jpg"></a></div>
  <div><a data-media-type="movie" href="/movie/${file}">情书 (Love Letter)</a></div><span>${year} 年 03 月</span></div>`
  const film: Movie = {
    kind: 'movie',
    name: '情书',
    action: '看过',
    year: '1995',
    id: 'douban-123',
  }
  assert.equal(matchPoster(html(1995, 'a') + html(2005, 'b'), film), 'a.jpg')
  assert.equal(matchPoster(html(1995, 'a') + html(1995, 'b'), film), null)
  assert.equal(matchPoster(html(2005, 'a'), film), null)
  const bilingual = { ...film, originalName: 'Love Letter' }
  const other = html(1995, 'b').replace('Love Letter', 'Something Else')
  assert.equal(matchPoster(html(1995, 'a') + other, bilingual), 'a.jpg')
  assert.equal(matchPoster(html(1995, 'a') + html(1995, 'b'), bilingual), null)
  assert.equal(
    matchPoster(html(1995, 'a').replace('情书 (Love Letter)', 'Love Letter'), bilingual),
    'a.jpg',
  )
})

test('verified poster overrides are keyed by subject and respect the poster opt-out', async () => {
  const movie: Movie = {
    kind: 'movie',
    name: '情书',
    action: '看过',
    year: '1995',
    id: 'douban-1292220',
  }
  const setting = process.env.TMDB_POSTERS
  try {
    process.env.TMDB_POSTERS = 'on'
    const recovered = await withPoster(movie, true)
    assert.match(
      recovered.cover ?? '',
      /^https:\/\/image\.tmdb\.org\/t\/p\/w500\/[a-zA-Z0-9]+\.jpg$/,
    )
    assert.equal((await withPoster({ ...movie, id: 'douban-9999999999' }, true)).cover, undefined)
    process.env.TMDB_POSTERS = 'off'
    assert.equal(await withPoster(movie, true), movie)
  } finally {
    if (setting == null) delete process.env.TMDB_POSTERS
    else process.env.TMDB_POSTERS = setting
  }
})

test('parallel requests share one load, stale history survives failed updates', async () => {
  let calls = 0
  const load = async () => ++calls
  const [a, b] = await Promise.all([
    sample('test-cache', 0, load, { disk: false }),
    sample('test-cache', 0, load, { disk: false }),
  ])
  assert.equal(calls, 1)
  assert.deepEqual(a, b)
  const old = await sample(
    'test-cache',
    0,
    async () => {
      throw new Error('offline')
    },
    { disk: false },
  )
  assert.equal(old.value, 1)
  assert.equal(old.stale, true)
})
