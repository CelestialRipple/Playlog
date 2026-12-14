import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('Switch 绑定验证一次性回调并校验 PKCE，保留独立的在线状态配置', async (t) => {
  const cwd = process.cwd()
  process.chdir(await mkdtemp(join(tmpdir(), 'playlog-switch-')))
  t.after(() => {
    process.chdir(cwd)
  })
  const { startHistory, switchFeed } = await import('../lib/nintendo-history.ts')
  const { connect } = await import('../lib/connections.ts')
  const { accounts, changeAccount } = await import('../lib/accounts.ts')
  const id = 'https://example.test/presence'
  await changeAccount('switch', { id, secret: '' })
  const url = new URL(startHistory())
  const state = url.searchParams.get('state')
  const redirect = url.searchParams.get('redirect_uri')
  assert.ok(state && redirect)
  const callback = redirect + '#session_token_code=example-code&state=' + state
  const history = { playHistories: [{ titleId: '01', titleName: 'Game', totalPlayedMinutes: 123 }] }
  const mock = t.mock.method(globalThis, 'fetch', async (input: string, opts: RequestInit) => {
    const path = new URL(input).pathname
    if (path.endsWith('/session_token')) {
      const params = new URLSearchParams(String(opts.body))
      const verifier = params.get('session_token_code_verifier')
      assert.ok(verifier)
      assert.equal(
        createHash('sha256').update(verifier).digest('base64url'),
        url.searchParams.get('session_token_code_challenge'),
      )
      assert.equal(params.get('session_token_code'), 'example-code')
      return Response.json({ session_token: 'example-secret' })
    }
    if (path.endsWith('/token')) {
      assert.equal(JSON.parse(String(opts.body)).session_token, 'example-secret')
      return Response.json({ access_token: 'example-access' })
    }
    assert.equal(new Headers(opts.headers).get('Authorization'), 'Bearer example-access')
    assert.equal(new Headers(opts.headers).get('Gentry-Locale'), 'en-GB')
    return Response.json(history)
  })
  const save = (secret: string) => connect({ source: 'switch', action: 'save-history', secret })
  await assert.rejects(() => save(callback + 'invalid'))
  await assert.rejects(() => save(callback.replace(redirect, 'https://example.test/auth')))
  assert.equal(mock.mock.callCount(), 0)
  const response = await save(callback)
  assert.equal(mock.mock.callCount(), 3)
  assert.equal(response.find((v) => v.source === 'switch')?.historyConnected, true)
  assert.equal(response.find((v) => v.source === 'switch')?.historyCount, 1)
  const a = (await accounts()).switch
  assert.equal(a?.id, id)
  assert.ok(a)
  const feed = await switchFeed(a, true)
  assert.equal(feed.history[0].minutes, 123)
  assert.ok(!JSON.stringify([response, feed]).includes('example-'))
  await assert.rejects(() => save(callback))
  await assert.rejects(() => connect({ source: 'switch', action: 'import-history', history }))
  await connect({ source: 'switch', action: 'remove-history' })
  assert.deepEqual((await accounts()).switch, { id, secret: '' })
  await connect({ source: 'switch', action: 'import-history', history })
  await assert.rejects(() => connect({ source: 'switch', action: 'import-history', history }))
  const imported = (await accounts()).switch
  assert.ok(imported)
  assert.equal((await switchFeed(imported, true)).history[0].minutes, 123)
  assert.equal(imported.id, id)
})
