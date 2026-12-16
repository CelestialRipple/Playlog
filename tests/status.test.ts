import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gameStatus, otherStatus, readLive, type StatusFeed } from '../cloud/status.ts'
import { appLifetime, type Presence } from '../lib/types.ts'
import { presenceDelay } from '../lib/sync-policy.ts'
import { getSteamPresence } from '../lib/steam.ts'

const time = Date.parse('2026-12-12T10:00:00Z')
function feed(state: Presence['state']): StatusFeed {
  return { platform: 'steam', configured: true, checkedAt: time, presence: { state } }
}
test('Public game status only contains the current title and observation time', () => {
  const steam = feed('playing')
  steam.presence.current = {
    kind: 'game',
    platform: 'steam',
    id: 'steam-42',
    name: 'Example',
    device: 'PC',
    cover: 'https://example.test/private',
    facts: { private: 'never' },
    minutes: 456,
  }
  const games = gameStatus([{ ...feed('online'), platform: 'psn' }, steam])
  assert.equal(games.state, 'playing')
  assert.deepEqual(games.platforms.steam, {
    state: 'playing',
    checkedAt: '2026-12-12T10:00:00.000Z',
    current: { id: 'steam-42', name: 'Example', device: 'PC' },
  })
  assert.equal(games.platforms.psn.current, null)
  assert.equal(
    gameStatus([feed('offline'), { ...feed('unknown'), platform: 'xbox' }]).state,
    'unknown',
  )
  assert.equal(
    gameStatus([feed('offline'), { ...feed('unknown'), platform: 'xbox', configured: false }])
      .state,
    'offline',
  )
})
test('Two-minute expiration and failed readings never imply offline or continue to show a live game', () => {
  const row = { value: JSON.stringify({ presence: { state: 'playing' } }), updated: time }
  assert.equal(readLive(row, time + 119999).presence.state, 'playing')
  assert.equal(readLive(row, time + 120000).presence.state, 'unknown')
  assert.equal(
    readLive(
      { ...row, value: JSON.stringify({ presence: { state: 'playing' }, failed: true }) },
      time,
    ).presence.state,
    'unknown',
  )
  assert.equal(readLive(undefined, time).checkedAt, undefined)
})
test('Open dashboards schedule from the oldest checked platform using the server clock', () => {
  const steam = feed('playing')
  const later = { ...feed('offline'), checkedAt: time + 900 }
  const at = (age: number) => new Date(time + age).toUTCString()
  assert.equal(presenceDelay([later, steam], at(0)), 120000)
  assert.equal(presenceDelay([later, steam], at(67000)), 53000)
  assert.equal(presenceDelay([steam], at(119000)), 5000)
  assert.equal(presenceDelay([steam], at(120000)), 5000)
  assert.equal(presenceDelay([steam], at(300000)), 120000)
  assert.equal(presenceDelay([steam], null), 120000)
  assert.equal(presenceDelay([{ ...steam, configured: false }], at(67000)), 120000)
})
test('Steam retries a transient failure once and respects rate limits and authorization', async (t) => {
  const account = { id: 'test-player', secret: 'test-key' }
  const codes = [503, 200, 403, 429, 502, 503]
  const request = t.mock.method(globalThis, 'fetch', async () => {
    const status = codes.shift()
    return status === 200
      ? Response.json({ response: { players: [{ gameid: '42', gameextrainfo: 'Example' }] } })
      : new Response(null, { status })
  })
  assert.equal((await getSteamPresence(account)).state, 'playing')
  for (const status of [403, 429, 503]) await assert.rejects(getSteamPresence(account), { status })
  assert.equal(request.mock.callCount(), 6)
})

test('Separate other endpoint respects game priority, app expiry, and field filtering', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: time })
  const event = {
    device: 'Mac' as const,
    app: 'Music',
    at: new Date(time).toISOString(),
    debug: 'private',
  }
  const read = t.mock.fn(async () => event)
  for (const state of ['online', 'playing'] as const) {
    assert.deepEqual(await otherStatus([feed(state)], read), { state: 'suppressed', app: null })
  }
  assert.equal(read.mock.callCount(), 0)
  assert.equal((await otherStatus([feed('away')], read)).state, 'recent')
  const feeds = [feed('offline')]
  assert.deepEqual(await otherStatus(feeds, read), {
    state: 'recent',
    app: {
      device: 'Mac',
      name: 'Music',
      at: event.at,
      expiresAt: new Date(time + appLifetime).toISOString(),
    },
  })
  t.mock.timers.tick(30 * 60 * 1000)
  assert.equal((await otherStatus(feeds, read)).state, 'recent')
  t.mock.timers.tick(appLifetime - 30 * 60 * 1000)
  assert.deepEqual(await otherStatus(feeds, read), { state: 'idle', app: null })
  assert.deepEqual(
    await otherStatus(feeds, async () => {
      throw Error('private')
    }),
    { state: 'unknown', app: null },
  )
})
