import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readLive, presenceTTL } from '../cloud/status.ts'
import {
  capabilities,
  platforms,
  livePlatforms,
  sources,
  supportsScan,
  type Game,
} from '../lib/types.ts'
import { cacheSeconds, historyInterval, syncMs } from '../lib/sync-policy.ts'

test('Offline reads, live expiry, refresh and recovery all use the registered adapters', async (t) => {
  const cwd = process.cwd()
  const folder = mkdtempSync(join(tmpdir(), 'playlog-registry-'))
  process.chdir(folder)
  t.after(() => {
    process.chdir(cwd)
    rmSync(folder, { recursive: true, force: true })
  })
  // Cache paths are chosen when the server modules first load.
  const { getActivity, readLibrary } = await import('../lib/activity.ts')
  const { providers } = await import('../lib/providers/registry.ts')
  const { achievements, gameDetails } = await import('../lib/achievements.ts')
  const network = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected network request')
  })
  assert.deepEqual(Object.keys(providers).sort(), [...platforms].sort())
  assert.deepEqual([...sources].sort(), [...platforms, 'douban'].sort())
  for (const p of platforms) {
    const provider = providers[p]
    assert.equal(!!provider.getPresence, capabilities[p].presence)
    assert.equal(!!provider.getAchievements, supportsScan(p))
    assert.equal(!!provider.getDetails, supportsScan(p))
    assert.equal(typeof provider.verify, 'function')
    assert.equal(typeof provider.parse, 'function')
    assert.equal(typeof provider.getHistory, 'function')
  }
  let now = Date.UTC(2025, 2, 12)
  t.mock.method(Date, 'now', () => now)
  const account = { id: 'fictional-user', secret: 'fictional-secret', revision: 'playlog-test' }
  const empty = { steam: null, psn: null, xbox: null, switch: null, epic: null, douban: null }
  const config = { ...empty, xbox: account }
  const sample: Game = {
    platform: 'xbox',
    kind: 'game',
    id: 'xbox-13',
    name: 'Autumn',
    minutes: 70,
  }
  let fail = false
  const presence = t.mock.method(providers.xbox, 'getPresence', async () => {
    if (fail) throw Error('No activity')
    return { presence: { state: 'playing', current: sample } }
  })
  const history = t.mock.method(providers.xbox, 'getHistory', async () => {
    if (fail) throw Error('No history')
    return { history: [sample] }
  })
  const get = async (snapshot = false) =>
    (await getActivity(snapshot, config)).feeds.find((f) => f.platform === 'xbox')!
  assert.equal((await get(true)).presence.state, 'unknown')
  assert.equal(presence.mock.callCount() + history.mock.callCount(), 0)
  const first = await get()
  assert.equal(first.presence.state, 'playing')
  assert.doesNotMatch(JSON.stringify(first), /fictional-/)
  now += syncMs.presence - 1
  assert.deepEqual(await get(), first)
  assert.equal(presence.mock.callCount(), 1)
  now++
  fail = true
  const stale = await get()
  assert.equal(stale.presence.state, 'unknown')
  assert.equal(stale.failed, true)
  assert.equal(presence.mock.callCount(), 2)
  assert.equal(history.mock.callCount(), 1)
  const forced = await readLibrary('xbox', account, false, true)
  assert.equal(forced.stale, true)
  assert.deepEqual(forced.history, [sample])
  fail = false
  await readLibrary('xbox', account, false, true)
  assert.equal(history.mock.callCount(), 3)
  now += syncMs.history - 1
  assert.equal((await get()).presence.state, 'playing')
  assert.equal(history.mock.callCount(), 3)
  now++
  await get()
  assert.equal(history.mock.callCount(), 4)
  const progress = t.mock.method(providers.xbox, 'getAchievements', async () => ({
    'xbox-13': { unlocked: 1 },
    'xbox-14': { unlocked: 2 },
  }))
  assert.deepEqual(await achievements(['xbox-14'], config), {})
  assert.equal(progress.mock.callCount(), 0)
  assert.deepEqual(await achievements(['xbox-13'], config), { 'xbox-13': { unlocked: 1 } })
  assert.equal(await gameDetails('unknown-99'), undefined)
  assert.equal(network.mock.callCount(), 0)
})

test('Both backends expire live activity at two minutes; paging has a shorter delay than a rescan', () => {
  assert.equal(presenceTTL, 120000)
  assert.equal(cacheSeconds.presence * 1000, presenceTTL)
  const row = { updated: 1000, value: JSON.stringify({ presence: { state: 'online' } }) }
  assert.equal(readLive(row, 1000 + syncMs.presence - 1).presence.state, 'online')
  assert.equal(readLive(row, 1000 + syncMs.presence).presence.state, 'unknown')
  assert.equal(cacheSeconds.history, 21600)
  for (const p of platforms) assert.equal(historyInterval(p), cacheSeconds.history * 1000)
  assert.equal(historyInterval('douban'), cacheSeconds.movieHistory * 1000)
  assert.equal(historyInterval('douban', true), 120000)
  assert.deepEqual(livePlatforms, ['steam', 'switch', 'psn', 'xbox'])
})

test('A sparse update retains Steam metadata and Xbox time but never resurrects removed games', async () => {
  const { mergeSteamMetadata } = await import('../lib/providers/steam.ts')
  const { retainPlaytimes } = await import('../lib/providers/xbox.ts')
  const old: Game = {
    platform: 'steam',
    kind: 'game',
    id: 'steam-91',
    name: 'Pine',
    software: true,
    facts: { Genre: 'Music' },
  }
  const games = mergeSteamMetadata(
    [{ ...old, name: 'Steam App 91', software: undefined, facts: { OS: 'PC' } }],
    [old, { ...old, id: 'steam-92' }],
  )
  assert.deepEqual(games, [{ ...old, facts: { Genre: 'Music', OS: 'PC' } }])
  const xbox: Game = { ...old, id: 'xbox-17', platform: 'xbox' }
  assert.equal(retainPlaytimes([xbox], [{ ...xbox, minutes: 42 }])[0].minutes, 42)
  assert.equal(retainPlaytimes([{ ...xbox, minutes: 0 }], [{ ...xbox, minutes: 42 }])[0].minutes, 0)
  assert.equal(retainPlaytimes([xbox], [])[0].minutes, undefined)
})
