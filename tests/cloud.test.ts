import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetch as edgeFetch } from '../cloud/fetch.ts'
import { safeJSON, within, type Env } from '../cloud/runtime.ts'

test('Worker manually rejects redirects instead of forwarding provider credentials', async (t) => {
  const req = t.mock.method(globalThis, 'fetch', async (_input: URL, init: RequestInit) => {
    assert.equal(init.redirect, 'manual')
    return Response.redirect('https://example.test/another', 302)
  })
  await assert.rejects(
    edgeFetch('https://api.steampowered.com/game', {
      redirect: 'error',
      headers: { 'x-webapi-key': 'fake-test-value' },
    }),
    /redirect refused/,
  )
  await assert.rejects(edgeFetch('http://example.test/game'), /Invalid upstream/)
  assert.equal(req.mock.callCount(), 1)
})

test('Public JSON fails closed when any provider echoes a private value', async () => {
  const env = {
    PLATFORMS: JSON.stringify({
      switch: { id: 'https://example.test/private', secret: 'fake-token' },
    }),
    READ_KEY: 'private-read-key',
    WRITE_KEY: 'private-write-key',
    SESSION_KEY: 'private-encryption-key',
  } as Env
  await within(env, false, async () => {
    assert.equal(safeJSON({ name: '音乐' }), '{"name":"音乐"}')
    for (const value of [
      'fake-token',
      encodeURIComponent('https://example.test/private'),
      env.READ_KEY,
      env.WRITE_KEY,
      env.SESSION_KEY,
    ])
      assert.throws(() => safeJSON({ public: value }), /Unsafe response/)
  })
})
