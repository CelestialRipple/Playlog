import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('音乐库只返回播放过的歌曲和本机封面，私有模式不公开', async (t) => {
  const cwd = process.cwd(),
    env = process.env
  const temp = await mkdtemp(join(tmpdir(), 'playlog-library-'))
  process.chdir(temp)
  process.env = { NODE_ENV: 'test' }
  t.after(() => {
    process.chdir(cwd)
    process.env = env
  })
  const { readMusic, readArtwork } = await import('../lib/music.ts')
  assert.equal((await readMusic(true)).tracks.length, 0)
  await mkdir('.data/music', { recursive: true })
  const entry = {
    id: 'song-' + 'a'.repeat(32),
    name: 'Song',
    artist: 'Artist',
    album: 'Album',
    plays: 12,
    duration: 200,
    date: '2026-01-01T10:00:00Z',
    private: 'secret',
    cover: 'https://invalid.example/path',
  }
  const other = {
    ...entry,
    id: 'song-' + 'b'.repeat(32),
    date: '2026-03-01T00:00:00Z',
    cover: '/api/music/cover?id=' + '1'.repeat(32),
  }
  await writeFile(
    '.data/music/library.json',
    JSON.stringify({
      tracks: [entry, other, entry, { ...other, plays: 0, id: 'song-' + 'c'.repeat(32) }],
    }),
  )
  assert.deepEqual((await readMusic(false)).tracks, [])
  const records = (await readMusic(true)).tracks
  assert.deepEqual(
    records.map((x) => x.id),
    [other.id, entry.id],
  )
  assert.ok(records.every((song) => !Object.hasOwn(song, 'plays')))
  assert.equal(records[0].cover, other.cover)
  assert.equal(records[1].cover, undefined)
  assert.ok(!JSON.stringify(records).includes('secret'))
  assert.equal(await readArtwork('../library.json'), null)
})

test('最近打开只从配置的服务读取设备别名、应用和时间，网页端拿不到读密钥', async (t) => {
  const env = process.env
  process.env = {
    NODE_ENV: 'test',
    PLAYLOG_APPS_URL: 'https://example.test/v1/events',
    PLAYLOG_APPS_READ_KEY: 'x'.repeat(36),
  }
  t.after(() => {
    process.env = env
  })
  const { recentApp } = await import('../lib/recent-apps.ts')
  const event = { device: 'iPhone', app: 'Example', at: new Date().toISOString() }
  const mock = t.mock.method(globalThis, 'fetch', async (_input: URL, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('authorization'), 'Bearer ' + 'x'.repeat(36))
    return Response.json({ app: { ...event, debug: 'never' } })
  })
  assert.deepEqual(await recentApp(false), {})
  assert.equal(mock.mock.callCount(), 0)
  assert.deepEqual(await recentApp(true), { app: event, appTimes: { iPhone: event.at } })
  assert.equal(mock.mock.callCount(), 1)
  assert.deepEqual(await recentApp(true, true), { appTimes: { iPhone: event.at } })
  event.at = new Date(Date.now() - 6 * 3600_000).toISOString()
  assert.deepEqual(await recentApp(true), {})
})
