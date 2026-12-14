import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { psnInput } from '../lib/psn-input.ts'

const npsso = 'Ab12'.repeat(16)
test('PSN accepts raw NPSSO, Sony JSON, and the previous form; explicit refresh is unambiguous', () => {
  const expected = { npsso: true, value: npsso }
  assert.deepEqual(psnInput(npsso, undefined), expected)
  assert.deepEqual(psnInput(npsso, 'npsso'), expected)
  assert.deepEqual(psnInput(JSON.stringify({ npsso }, null, 2), 'npsso'), expected)
  assert.equal(psnInput('A'.repeat(64), 'refresh').npsso, false)
  assert.equal(psnInput('existing-refresh-token', undefined).npsso, false)
  assert.throws(() => psnInput('{"error":"unauthorized"}', 'npsso'), /没有找到 npsso/)
  assert.throws(() => psnInput(JSON.stringify({ npsso }), 'refresh'), /请切换/)
  assert.throws(() => psnInput(npsso.slice(1) + ';', 'npsso'), /64 位/)
  assert.throws(() => psnInput('too-short', 'npsso'), /64 位/)
})

test('authorization flow reuses the new session, stores only refresh and preserves it on errors', async (t) => {
  const cwd = process.cwd(),
    env = process.env
  process.chdir(await mkdtemp(join(tmpdir(), 'playlog-psn-')))
  process.env = { NODE_ENV: 'test' }
  t.after(() => {
    process.chdir(cwd)
    process.env = env
  })
  const { connect } = await import('../lib/connections.ts')
  const { accounts } = await import('../lib/accounts.ts')
  let failure = '',
    authorizeCalls = 0,
    exchanges = 0
  t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    const url = new URL(input)
    const headers = new Headers(options.headers)
    if (url.hostname === 'ca.account.sony.com' && url.pathname.endsWith('/authorize')) {
      authorizeCalls++
      assert.equal(headers.get('cookie'), 'npsso=' + npsso)
      assert.equal(options.redirect, 'manual')
      if (failure === 'login') return Response.json({ error: 'rejected' }, { status: 401 })
      return new Response(null, {
        status: 302,
        headers: { location: 'com.scee.psxandroid.scecompcall://redirect/?code=example' },
      })
    }
    if (url.hostname === 'ca.account.sony.com' && url.pathname.endsWith('/token')) {
      exchanges++
      const body = new URLSearchParams(String(options.body))
      assert.equal(body.get('grant_type'), 'authorization_code')
      assert.equal(body.get('code'), 'example')
      if (failure === 'token') return Response.json({ access_token: 'test-only', expires_in: 3600 })
      return Response.json({
        access_token: 'test-access',
        refresh_token: 'test-refresh',
        expires_in: 3600,
      })
    }
    if (url.hostname.endsWith('.playstation.com')) {
      assert.equal(headers.get('authorization'), 'Bearer test-access')
      if (failure === 'privacy') return Response.json({ error: { message: npsso } })
      if (url.pathname.endsWith('/me/titles')) return Response.json({ titles: [] })
      return Response.json({ basicPresence: { primaryPlatformInfo: { onlineStatus: 'online' } } })
    }
    throw new Error('Unexpected destination')
  })
  const save = { action: 'save', source: 'psn' as const, id: '', secret: npsso }
  const response = await connect(save)
  assert.ok(response.find((c) => c.source === 'psn')?.configured)
  assert.doesNotMatch(JSON.stringify(response), /Ab12|test-refresh|test-access/)
  const saved = (await accounts()).psn
  assert.equal(saved?.secret, 'test-refresh')
  assert.doesNotMatch(JSON.stringify(saved), /Ab12|test-access/)
  await connect({ action: 'test', source: 'psn' })
  assert.equal(authorizeCalls, 1)
  assert.equal(exchanges, 1)
  for (const [key, msg] of [
    ['login', '授权码'],
    ['token', '授权令牌'],
    ['privacy', '无法读取'],
  ]) {
    failure = key
    await assert.rejects(
      connect({ ...save, psnMethod: 'npsso', secret: JSON.stringify({ npsso }) }),
      (error) => {
        assert.match(String(error), new RegExp(msg))
        assert.doesNotMatch(String(error), /Ab12|test-refresh|test-access/)
        return true
      },
    )
    assert.deepEqual((await accounts()).psn, saved)
  }
})
