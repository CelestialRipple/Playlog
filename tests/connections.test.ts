import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdtemp, readFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { localWrite, localSettings } from '../lib/local.ts'

test('settings are opt-in and writes require a same-origin local JSON request', () => {
  const headers = new Headers({
    host: '127.0.0.1:3231',
    origin: 'http://127.0.0.1:3231',
    'x-playlog-settings': '1',
    'sec-fetch-site': 'same-origin',
    'content-type': 'application/json',
    'x-forwarded-for': '127.0.0.1',
  })
  const previous = process.env.PLAYLOG_LOCAL_SETTINGS
  try {
    delete process.env.PLAYLOG_LOCAL_SETTINGS
    assert.equal(localSettings(headers), false)
    assert.equal(localWrite(headers), false)
    process.env.PLAYLOG_LOCAL_SETTINGS = '1'
    assert.equal(localWrite(headers), true)
    for (const [key, value] of Object.entries({
      origin: 'https://external.example',
      host: 'external.example',
      'x-forwarded-host': 'external.example',
      'x-forwarded-for': '192.0.2.42',
      'x-playlog-settings': '',
      'sec-fetch-site': 'cross-site',
      'content-type': 'application/x-www-form-urlencoded',
    })) {
      const copy = new Headers(headers)
      copy.set(key, value)
      assert.equal(localWrite(copy), false)
    }
  } finally {
    if (previous === undefined) delete process.env.PLAYLOG_LOCAL_SETTINGS
    else process.env.PLAYLOG_LOCAL_SETTINGS = previous
  }
})

test('validate before replacing, encrypt secrets, isolate accounts and restore environment values', async (t) => {
  const cwd = process.cwd(),
    env = process.env
  process.chdir(await mkdtemp(join(tmpdir(), 'playlog-settings-')))
  process.env = { NODE_ENV: 'test', OPENXBL_API_KEY: 'initial-account' }
  t.after(() => {
    process.chdir(cwd)
    process.env = env
  })
  const { candidate, connect } = await import('../lib/connections.ts')
  const { accounts, changeAccount } = await import('../lib/accounts.ts')
  const { steamProgress, xboxProgress } = await import('../lib/achievements.ts')
  assert.throws(() => candidate('switch', 'https://outside.example/api/presence/1234567890abcdef', ''))
  assert.throws(() => candidate('steam', 'invalid', 'bad'))
  assert.throws(() => candidate('douban', 'https://outside.example/people/abc', ''))
  assert.equal(candidate('douban', 'https://www.douban.com/people/abc/?abc', '').id, 'abc')
  assert.equal(candidate('psn', '', 'test-secret').id, 'me')
  assert.equal(candidate('psn', undefined, 'test-secret').id, 'me')
  assert.equal(candidate('xbox', undefined, 'test-secret').id, '')
  assert.equal(candidate('switch', '1234567890abcdef', undefined).secret, '')
  assert.equal(candidate('douban', 'https://www.douban.com/people/abc/', undefined).id, 'abc')
  assert.equal(
    candidate('steam', 'https://steamcommunity.com/profiles/76561111111111111/', 'a'.repeat(32)).id,
    '76561111111111111',
  )
  assert.throws(() => candidate('steam', '76561111111111111', undefined))
  t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    const key = new Headers(options.headers).get('x-authorization')
    if (key === 'valid-secret' && new URL(input).pathname === '/v2/account')
      return Response.json({ code: 200, content: { profileUsers: [{ id: '123' }] } })
    if (key === 'throttled') return Response.json({ code: 429, content: {} })
    return Response.json({ error: 'private' }, { status: 401 })
  })
  const saved = await connect({ source: 'xbox', action: 'save', id: '', secret: 'valid-secret' })
  assert.doesNotMatch(JSON.stringify(saved), /valid-secret|initial-account/)
  assert.equal((await accounts()).xbox?.secret, 'valid-secret')
  assert.equal((await readFile('.data/connections.enc')).includes('valid-secret'), false)
  assert.equal((await stat('.data/connections.enc')).mode & 0o777, 0o600)
  assert.equal((await stat('.playlog.key')).mode & 0o777, 0o600)
  await assert.rejects(
    connect({ source: 'xbox', action: 'save', id: '', secret: 'failed-secret' }),
    /401/,
  )
  await assert.rejects(connect({ source: 'xbox', action: 'save', id: '', secret: 'throttled' }), /429/)
  assert.equal((await accounts()).xbox?.secret, 'valid-secret')
  await connect({ source: 'xbox', action: 'disconnect' })
  assert.equal((await accounts()).xbox, null)
  await connect({ source: 'xbox', action: 'restore' })
  assert.equal((await accounts()).xbox?.secret, 'initial-account')
  const psn = { id: 'me', secret: 'secret-old', revision: 'uid-1' }
  await Promise.all([changeAccount('psn', psn), changeAccount('douban', { id: 'example', secret: '' })])
  await changeAccount('psn', { ...psn, secret: 'secret-new' }, 'secret-old')
  await changeAccount('psn', { ...psn, secret: 'competing' }, 'secret-old')
  assert.equal((await accounts()).psn?.secret, 'secret-new')
  assert.equal((await accounts()).douban?.id, 'example')
  assert.deepEqual(
    steamProgress([
      { name: 'A', achieved: 1, unlocktime: 2 },
      { name: 'B', achieved: 0 },
    ]),
    {
      total: 2,
      unlocked: 1,
      recent: [{ name: 'A', date: '1970-01-01T00:00:02.000Z' }],
    },
  )
  assert.equal(
    xboxProgress({
      titles: [{ titleId: '2', achievement: { currentAchievements: 0, totalAchievements: 100 } }],
    })['xbox-2'].unlocked,
    0,
  )
})
