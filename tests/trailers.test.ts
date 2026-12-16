import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Game } from '../lib/types.ts'

// Avoid the operator's local cache when testing the store adapter.
test('TV clips are bound to a playing game, scoped to its store ID, and cached', async (t) => {
  const cwd = process.cwd()
  process.chdir(await mkdtemp(join(tmpdir(), 'playlog-trailers-')))
  t.after(() => process.chdir(cwd))
  const { liveTrailer, exactApp, moviePath } = await import('../lib/trailers.ts')
  const current: Game = { kind: 'game', platform: 'steam', id: 'steam-42', name: 'Valley' }
  const playing = {
    configured: true,
    failed: false,
    presence: { state: 'playing' as const, current },
  }
  const params = new URLSearchParams('trailer=steam')
  const file = '42/13/' + 'a'.repeat(40) + '/123/microtrailer.mp4'
  const clip = (filename: string, all_ages = true) => ({
    all_ages,
    microtrailer: [{ type: 'video/mp4', filename }],
  })
  const app = { type: 'app', id: 42, name: 'Valley™' }
  assert.equal(exactApp(' valley ', [app]), 42)
  assert.equal(exactApp('Valley', [app, { ...app, id: 43 }]), undefined)
  assert.equal(exactApp('Valley', [{ ...app, name: 'Valley 2' }]), undefined)
  assert.equal(exactApp('Valley Deluxe', [app]), undefined)
  assert.equal(exactApp('Valley', [{ ...app, type: 'bundle' }]), undefined)
  assert.equal(moviePath(43, [clip(file)]), undefined)
  assert.equal(moviePath(42, [clip(file, false)]), file)
  assert.equal(moviePath(42, [{ microtrailer: clip(file).microtrailer }]), file)
  for (const path of [
    'https://example.org/' + file,
    '../' + file,
    file + '?key=secret',
    file + '/..',
  ])
    assert.equal(moviePath(42, [clip(path)]), undefined)

  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async (input: string | URL, init: RequestInit) => {
      const url = new URL(input)
      assert.deepEqual(init.headers, {})
      if (url.hostname === 'store.steampowered.com') {
        assert.equal(url.searchParams.get('term'), 'Valley')
        return Response.json({ items: [app] })
      }
      assert.equal(url.hostname, 'api.steampowered.com')
      assert.deepEqual(JSON.parse(url.searchParams.get('input_json')!).ids, [{ appid: 42 }])
      return Response.json({
        response: {
          store_items: [
            {
              appid: 42,
              type: 0,
              name: 'Valley',
              success: 1,
              trailers: { highlights: [clip(file, false)] },
            },
          ],
        },
      })
    },
  )
  for (const raw of ['trailer=epic', 'trailer=steam&appid=1', 'trailer=steam&trailer=steam'])
    assert.equal(
      await liveTrailer(new URLSearchParams(raw), async () => assert.fail('should not read')),
      null,
    )
  for (const reading of [
    undefined,
    { ...playing, configured: false },
    { ...playing, failed: true },
    { ...playing, presence: { state: 'offline' as const, current } },
    { ...playing, presence: { ...playing.presence, current: { ...current, software: true } } },
  ])
    assert.equal(await liveTrailer(params, async () => reading), null)
  assert.equal(fetch.mock.callCount(), 0)
  const result = {
    id: 'steam-42',
    src: 'https://video.akamai.steamstatic.com/store_trailers/' + file,
  }
  assert.deepEqual(await liveTrailer(params, async () => playing), result)
  assert.deepEqual(await liveTrailer(params, async () => playing), result)
  assert.equal(fetch.mock.callCount(), 1)
  const psn = { ...current, platform: 'psn' as const, id: 'psn-test' }
  const readPS = async () => ({ ...playing, presence: { ...playing.presence, current: psn } })
  assert.equal(await liveTrailer(params, readPS), null)
  assert.deepEqual(await liveTrailer(new URLSearchParams('trailer=psn'), readPS), {
    ...result,
    id: psn.id,
  })
  assert.equal(fetch.mock.callCount(), 3)
})
