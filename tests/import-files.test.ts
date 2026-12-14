import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFiles } from '../app/read-files.ts'
import { mergeSongs, trackRecord, steamRecord } from '../lib/local-records.ts'
import type { Song } from '../lib/types.ts'

test('本机预览排除在线 Steam 库、沿用库外名称、拒绝用户配置字段', async () => {
  const text = [
    '"UserLocalConfigStore"',
    '{',
    '"Unrelated" "private-example"',
    '"Software"',
    '{',
    '"Valve"',
    '{',
    '"Steam"',
    '{',
    '"apps"',
    '{',
    '"4"',
    '{',
    '"Playtime" "55"',
    '}',
    '"524220"',
    '{',
    '"Playtime" "365"',
    '"Secret" "private-example"',
    '}',
    '}',
    '}',
    '}',
    '}',
    '}',
  ].join('\n')
  const preview = await readFiles('steam', [new File([text], 'localconfig.vdf')], {
    binding: 'test',
    version: 0,
    owned: ['steam-4'],
    known: [{ appid: 524220, name: 'Known game', category: '游戏' }],
  })
  assert.deepEqual(preview.checked, [0])
  assert.deepEqual(preview.entries, [
    {
      name: 'Known game',
      appid: 524220,
      minutes: 365,
      last: undefined,
      category: '游戏',
      software: false,
    },
  ])
  assert.doesNotMatch(JSON.stringify(preview), /private-example/)
  assert.throws(() =>
    steamRecord({ name: 'Invalid', appid: 1, category: '游戏', minutes: -10, software: false }),
  )
})

test('Epic 只预选当前账号离线索引匹配项，拒绝错配账号和截断目录', async () => {
  const account = 'a'.repeat(32)
  const binding = createHash('sha256').update(account).digest('hex')
  const rows = ['Unverified', 'Verified'].map((title, i) => ({
    id: (i + 1).toString().repeat(32),
    title,
    namespace: 'ns' + i,
    keyImages: [
      { type: 'Thumbnail', url: 'https://cdn.epicgames.com/a.jpg?secret=private-example' },
    ],
    categories: [{ path: 'games' }],
    extra: 'private-example',
  }))
  const idx = Buffer.alloc(100)
  idx.writeUInt32LE(3)
  idx.writeUInt32LE(33, 4)
  idx.write(account, 8)
  idx.writeUInt32LE(1, 49)
  idx.write(rows[1].id, 53)
  const files = (list: unknown[]) => [
    new File([idx], 'index.dat'),
    new File([Buffer.from(JSON.stringify(list)).toString('base64')], 'catcache.bin'),
  ]
  const preview = await readFiles('epic', files(rows), { binding, version: 0 })
  assert.deepEqual(preview.checked, [0])
  assert.equal(preview.entries[0].name, 'Verified')
  assert.equal(preview.entries[1].name, 'Unverified')
  assert.doesNotMatch(JSON.stringify(preview), /private-example|aaaaaaa/)
  await assert.rejects(
    readFiles('epic', files(rows), { binding: 'other', version: 0 }),
    /账号不匹配/,
  )
  await assert.rejects(
    readFiles('epic', files(rows.slice(0, 1)), { binding, version: 0 }),
    /目录不匹配/,
  )
})

test('音乐合并保留较新日期、旧封面和独立专辑，移除非展示字段', () => {
  const old: Song = {
    id: 'song-old',
    kind: 'song',
    name: 'Music',
    artist: 'Singer',
    album: 'Debut',
    duration: 100,
    date: '2024-01-01T00:00:00.000Z',
    cover: '/music/sample.webp',
  }
  const raw = {
    ...old,
    date: '2025-05-05T00:00:00Z',
    location: 'file:///private-example',
    plays: 20,
  }
  const song: Song = { id: 'song-new', kind: 'song', ...trackRecord(raw) }
  const result = mergeSongs([old], [song, old, { ...song, id: 'song-live', album: 'Live' }])
  assert.equal(result.length, 2)
  assert.equal(result[0].id, old.id)
  assert.equal(result[0].date, song.date)
  assert.equal(result[0].cover, old.cover)
  assert.doesNotMatch(JSON.stringify(result), /private-example|location|plays/)
})
