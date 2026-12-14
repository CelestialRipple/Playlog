import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('service adapters share PSN authorization, isolate failures and do not expose secrets', async (t) => {
  // Run in an isolated process and working directory, with no real environment or API calls.
  const cwd = process.cwd()
  const originalEnv = process.env
  const temp = await mkdtemp(join(tmpdir(), 'playlog-test-'))
  process.chdir(temp)
  process.env = { NODE_ENV: 'test' }
  t.after(() => {
    process.chdir(cwd)
    process.env = originalEnv
  })
  const { getActivity } = await import('../lib/activity.ts')
  let exchanges = 0
  const mock = t.mock.method(globalThis, 'fetch', async (input: string | URL, opts: RequestInit) => {
    const url = new URL(input)
    const headers = new Headers(opts.headers)
    if (url.hostname === 'ca.account.sony.com') {
      exchanges++
      assert.equal(opts.method, 'POST')
      return Response.json({
        access_token: 'secretAccess',
        refresh_token: 'secretRenew',
        expires_in: 3600,
      })
    }
    if (url.hostname.endsWith('.playstation.com')) {
      assert.equal(headers.get('authorization'), 'Bearer secretAccess')
      if (url.pathname.endsWith('/me/titles/trophyTitles')) {
        assert.equal(url.searchParams.get('npTitleIds'), 'abc')
        return Response.json({
          titles: [
            {
              npTitleId: 'abc',
              trophyTitles: [
                {
                  earnedTrophies: { platinum: 1, gold: 2, silver: 3, bronze: 4 },
                  definedTrophies: { platinum: 1, gold: 2, silver: 3, bronze: 8 },
                },
              ],
            },
          ],
        })
      }
      if (url.pathname.endsWith('/me/titles'))
        return Response.json({ titles: [{ titleId: 'abc', name: 'Hi', playDuration: 'PT1H20M' }] })
      if (url.pathname.endsWith('/me/basicPresences'))
        return Response.json({ basicPresence: { primaryPlatformInfo: { onlineStatus: 'online' } } })
    }
    if (url.hostname === 'api.xbl.io') {
      assert.equal(headers.get('X-Authorization'), 'secretXbox')
      if (url.pathname === '/v2/titles')
        return Response.json({
          code: 200,
          content: {
            titles: [{ titleId: '12', name: 'Racer', titleHistory: { lastTimePlayed: '2025-02-13' } }],
          },
        })
      if (url.pathname === '/v2/achievements')
        return Response.json({
          titles: [
            {
              titleId: 12,
              currentAchievements: 5,
              totalAchievements: 25,
              currentGamerscore: 100,
              totalGamerscore: 1000,
            },
            { titleId: 777, currentAchievements: 10, totalAchievements: 25 },
          ],
        })
      if (url.pathname === '/v2/presence')
        return Response.json({
          code: 200,
          content: {
            state: 'Online',
            devices: [{ titles: [{ id: 12, name: 'Racer', state: 'Active' }] }],
          },
        })
    }
    if (url.hostname === 'api.steampowered.com') {
      assert.equal(headers.get('x-webapi-key'), 'secretSteam')
      if (url.pathname.includes('GetPlayerSummaries'))
        return Response.json({ response: { players: [{ personastate: 1 }] } })
      return Response.json({}, { status: 503 })
    }
    throw new Error('Unexpected request')
  })
  const blank = await getActivity()
  assert.ok(blank.feeds.every((f) => !f.configured))
  assert.equal(mock.mock.callCount(), 0)
  Object.assign(process.env, {
    PSN_REFRESH_TOKEN: 'secretPsn',
    OPENXBL_API_KEY: 'secretXbox',
    STEAM_WEB_API_KEY: 'secretSteam',
    STEAM_TARGET_STEAMID: '1234567890',
  })
  const first = await getActivity()
  const [steam, nx, psn, xbox] = first.feeds
  assert.equal(exchanges, 1)
  assert.equal(steam.stale, true)
  assert.equal(steam.presence.state, 'online')
  assert.equal(nx.configured, false)
  assert.equal(psn.history[0].minutes, 80)
  assert.equal(psn.presence.state, 'online')
  assert.equal(xbox.history[0].name, 'Racer')
  assert.equal(xbox.presence.state, 'playing')
  assert.doesNotMatch(JSON.stringify(first), /secret|1234567890/i)
  const { achievements } = await import('../lib/achievements.ts')
  const badges = await achievements()
  assert.equal(badges['psn-abc'].trophies?.platinum, 1)
  assert.equal(badges['psn-abc'].unlocked, 10)
  assert.equal(badges['psn-abc'].total, 14)
  assert.equal(badges['xbox-12'].score, 100)
  assert.equal(badges['xbox-12'].total, 25)
  assert.equal(badges['xbox-777'], undefined)
  assert.equal(exchanges, 1)
  const before = mock.mock.callCount()
  assert.deepEqual(await achievements(), badges)
  assert.deepEqual(await getActivity(), first)
  assert.equal(mock.mock.callCount(), before)
})
