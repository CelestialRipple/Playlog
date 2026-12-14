import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { observeSwitch, xboxGames, steamGame } from '../lib/games.ts'
import type { Game } from '../lib/types.ts'

test('Switch retains older observations and Xbox keeps valid cover, visibility and nested progress', () => {
  assert.ok(steamGame({ appid: 1 }, { type: 'game', facts: { 类型: '实用工具' } }).software)
  let games: Game[] = []
  for (let i = 0; i < 60; i++) {
    games = observeSwitch(games, {
      id: String(i),
      platform: 'switch',
      kind: 'game',
      name: 'Game',
      minutes: 30,
      date: '2026-01-15T08:00:00Z',
    })
  }
  assert.equal(games.length, 60)
  assert.equal(games[59].facts?.['首次观测'], '2026-01-15')
  const titles = Array.from({ length: 55 }, (_, i) => ({
    name: 'Game',
    titleId: String(i),
    displayImage: 'http://store-images.s-microsoft.com/image/example',
    achievement: {
      currentAchievements: 5,
      totalAchievements: 50,
      currentGamerscore: 150,
      totalGamerscore: 1000,
      progressPercentage: 15,
    },
    devices: ['PC'],
    titleHistory: { visible: i !== 3 },
  }))
  const normalized = xboxGames({ titles })
  assert.equal(normalized.length, 54)
  assert.equal(normalized[0].progress?.percent, 15)
  assert.equal(normalized[0].progress?.score, 150)
  assert.match(normalized[0].cover!, /^https:/)
  assert.ok(!normalized.find((t) => t.id === 'xbox-3'))
})

test('paging, enrichment and selected achievement details are scoped to configured games', async (t) => {
  const cwd = process.cwd(),
    env = process.env
  process.chdir(await mkdtemp(join(tmpdir(), 'playlog-library-')))
  process.env = {
    NODE_ENV: 'test',
    STEAM_WEB_API_KEY: 'testKey',
    STEAM_TARGET_STEAMID: '1234',
    OPENXBL_API_KEY: 'testXBL',
    PSN_REFRESH_TOKEN: 'testRefresh',
  }
  t.after(() => {
    process.chdir(cwd)
    process.env = env
  })
  const { getActivity } = await import('../lib/activity.ts')
  const { achievements, gameDetails } = await import('../lib/achievements.ts')
  const positions: number[] = []
  let steamAwards = 0
  const mock = t.mock.method(globalThis, 'fetch', async (input: URL | string) => {
    const url = new URL(input)
    const path = url.pathname
    if (url.hostname === 'ca.account.sony.com')
      return Response.json({
        access_token: 'testAccess',
        refresh_token: 'testRefresh',
        expires_in: 3600,
      })
    if (url.hostname.endsWith('.playstation.com')) {
      if (path.endsWith('/me/titles')) {
        const offset = Number(url.searchParams.get('offset'))
        positions.push(offset)
        return Response.json({
          titles: Array.from({ length: offset ? 7 : 100 }, (_, i) => ({
            titleId: String(offset + i),
            name: 'Game',
            playDuration: 'PT2H1M34S',
            playCount: 4,
            firstPlayedDateTime: '2024-09-10T08:00:00Z',
          })),
          totalItemCount: 107,
          nextOffset: offset ? undefined : 100,
        })
      }
      if (path.endsWith('/basicPresences'))
        return Response.json({ basicPresence: { onlineStatus: 'offline' } })
    }
    if (url.hostname === 'api.steampowered.com') {
      if (path.includes('GetOwnedGames'))
        return Response.json({
          response: {
            games: Array.from({ length: 50 }, (_, appid) => ({
              appid,
              name: 'Example',
              playtime_forever: appid === 1 ? 0 : 20,
              playtime_windows_forever: 20,
            })),
          },
        })
      if (path.includes('GetPlayerAchievements')) {
        steamAwards++
        return Response.json({
          playerstats: {
            success: true,
            achievements: [{ name: 'First win', achieved: 1, description: 'Win one', unlocktime: 200 }],
          },
        })
      }
      return Response.json({ response: { players: [{ personastate: 1 }] } })
    }
    if (url.hostname === 'store.steampowered.com') {
      return Response.json({
        [url.searchParams.get('appids')!]: {
          data: { name: '游戏', short_description: '<b>游戏介绍</b>', developers: ['A'] },
        },
      })
    }
    if (url.hostname === 'api.xbl.io') {
      const wrap = (content: object) => Response.json({ code: 200, content })
      if (path === '/v2/presence') return wrap({ state: 'Offline' })
      if (path === '/v2/player/stats')
        return wrap({
          statlistscollection: [
            {
              stats: [
                { name: 'MinutesPlayed', value: '34', titleid: '7', xuid: '1234567890' },
                { name: 'MinutesPlayed', value: '45', titleid: '7', xuid: '0000000000' },
              ],
            },
          ],
        })
      if (path === '/v2/titles')
        return wrap({
          xuid: '1234567890',
          titles: [
            {
              name: 'Example',
              titleId: '7',
              achievement: { currentAchievements: 1, totalAchievements: 2 },
            },
          ],
        })
      if (path === '/v2/achievements/stats/7')
        return wrap({
          statlistscollection: [{ stats: [{ name: 'MinutesPlayed', value: '34', titleid: '7' }] }],
        })
      if (path === '/v2/achievements/title/7')
        return url.searchParams.has('continuationToken')
          ? wrap({ achievements: [{ name: 'Secret', isSecret: true }] })
          : wrap({
              achievements: [
                {
                  name: 'Won',
                  progressState: 'Achieved',
                  rewards: [{ type: 'Gamerscore', value: '50' }],
                },
              ],
              pagingInfo: { continuationToken: 'next' },
            })
    }
    throw new Error('unexpected URL')
  })
  const {
    feeds: [steam, , psn, ms],
  } = await getActivity()
  assert.equal(ms.history[0].minutes, 34)
  assert.doesNotMatch(JSON.stringify(ms), /1234567890/)
  assert.deepEqual(positions, [0, 100])
  assert.equal(psn.history.length, 107)
  assert.equal(psn.history.at(-1)?.seconds, 34)
  assert.equal(psn.history[0].playCount, 4)
  assert.equal(steam.history.length, 50)
  assert.equal(steam.history.filter((g) => g.unplayed).length, 1)
  assert.equal(steam.history[5].devices?.Windows, 20)
  const before = mock.mock.callCount()
  assert.equal(await gameDetails('xbox-999'), undefined)
  assert.deepEqual(await achievements(['steam-888', 'psn-missing', 'xbox-999']), {})
  assert.equal(mock.mock.callCount(), before)
  assert.equal((await achievements(['steam-42']))['steam-42'].unlocked, 1)
  const details = await gameDetails('steam-42')
  assert.equal(steamAwards, 1)
  assert.equal(details?.facts?.['开发商'], 'A')
  assert.equal(details?.summary, '游戏介绍')
  assert.equal(details?.badges?.[0].name, 'First win')
  const xbox = await gameDetails('xbox-7')
  assert.equal(xbox?.badges?.length, 2)
  assert.equal(xbox?.badges?.[1].name, '隐藏成就')
  assert.equal(xbox?.badges?.[0].points, 50)
  assert.equal(xbox?.minutes, 34)
  assert.doesNotMatch(JSON.stringify(xbox), /testXBL|Secret|continuationToken/)
})
