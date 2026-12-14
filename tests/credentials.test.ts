import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { fetch as upstream } from '../cloud/fetch.ts'
import { safeJSON, within, changeAccount, scope, keyFor, type Env } from '../cloud/runtime.ts'
import { authorize } from '../cloud/psn-session.ts'
import { seal, unseal } from '../cloud/secure.ts'
import { sessionCookie } from '../cloud/account/session.ts'

test('Worker allows only pinned provider destinations for authenticated requests', async (t) => {
  const requests = t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
  const cookie = 'npsso=' + 'a'.repeat(64)
  const sony = 'https://ca.account.sony.com/api/authz/v3/oauth/authorize'
  const allowed = [
    [sony, 'Cookie', cookie],
    ['https://api.xbl.io/v2', 'X-Authorization', 'test-xbox'],
    ['https://api.steampowered.com/', 'X-WebAPI-Key', 'test-steam'],
    ['https://api.egdata.app/', 'X-API-Key', 'test-epic'],
    ['https://m.np.playstation.com/', 'Authorization', 'Bearer test-psn'],
    ['https://app-api.znej.nintendo.com/', 'Authorization', 'Bearer test-nintendo'],
  ]
  for (const [url, name, value] of allowed) {
    const headers = { [name]: value }
    await upstream(url, { headers })
    await assert.rejects(upstream(new Request('https://example.test/', { headers })), /Untrusted/)
  }
  await assert.rejects(
    upstream(sony, { headers: { cookie: cookie + '; other=unexpected' } }),
    /Untrusted/,
  )
  await assert.rejects(upstream(sony + '/other', { headers: { cookie } }), /Untrusted/)
  await assert.rejects(
    upstream('https://example.test/', { method: 'POST', body: 'test' }),
    /Untrusted/,
  )
  assert.equal(requests.mock.callCount(), allowed.length)
})
test('A transient token cannot appear in a response and is isolated per request', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('{}'))
  const env = {} as Env
  const token = 'short-lived-sample+value'
  await within(env, false, async () => {
    await upstream('https://app-api.znej.nintendo.com/', {
      headers: { Authorization: 'Bearer ' + token },
    })
    assert.throws(() => safeJSON({ title: token }), /Unsafe/)
    assert.throws(() => safeJSON({ title: encodeURIComponent(token) }), /Unsafe/)
    await within(
      env,
      false,
      async () => assert.equal(safeJSON(token), JSON.stringify(token)),
      'other',
    )
  })
})
test('PSN session is bound to the member, cleared on disconnect and never restored by a late rotation', async (t) => {
  const sql = new DatabaseSync(':memory:')
  t.after(() => sql.close())
  sql.exec(
    'CREATE TABLE links(uid TEXT,provider TEXT,sealed TEXT,changed INTEGER, PRIMARY KEY(uid,provider)); CREATE TABLE shelf(k TEXT PRIMARY KEY,value TEXT,updated INTEGER);',
  )
  const env = {
    SESSION_KEY: 'a'.repeat(64),
    DB: {
      prepare(q: string) {
        return {
          bind(...args: string[]) {
            const stmt = sql.prepare(q)
            return { first: async () => stmt.get(...args), run: async () => stmt.run(...args) }
          },
        }
      },
    },
  } as unknown as Env
  const login = { id: 'me', secret: 'fixture-stored-token', revision: 'v1' }
  const fixture = {
    access_token: 'fixture-access-token',
    refresh_token: 'fixture-rotated-token',
    expires_in: 900,
    scope: 'psn',
    token_type: 'bearer',
  }
  t.mock.method(globalThis, 'fetch', async () => Response.json(fixture))
  const original = seal(env, 'provider/alice/psn', login)
  const links = [{ provider: 'psn' as const, sealed: original }]
  sql.prepare('INSERT INTO links VALUES(?,?,?,1)').run('alice', 'psn', original)
  const key = keyFor('psn-session', 'v1')
  const row = () => sql.prepare('SELECT value FROM shelf WHERE k=?').get('@alice/' + key)
  const refresh = () =>
    within(
      env,
      true,
      async () => {
        await authorize(scope().config.psn!)
        assert.throws(() => safeJSON(fixture.refresh_token))
      },
      'alice',
      links,
    )
  await refresh()
  const encoded = String(row()?.value)
  assert.ok(encoded.startsWith('v2.') && !encoded.includes(fixture.access_token))
  assert.throws(() => unseal(env, 'psn-session/bob/' + key, encoded.slice(3)))
  assert.equal(
    unseal<{ refreshToken: string }>(env, 'psn-session/alice/' + key, encoded.slice(3))
      .refreshToken,
    fixture.refresh_token,
  )
  await within(env, true, () => changeAccount('psn', null), 'alice', links)
  assert.equal(row(), undefined)
  await refresh()
  assert.equal(row(), undefined)
})
test('Account forms have a same-site POST fallback and session cookies are host-only', () => {
  for (const page of ['access', 'admin', 'analytics', 'provider', 'security', 'notice']) {
    const src = readFileSync('app/account/' + page + '.tsx', 'utf8')
    assert.doesNotMatch(src, /<form\b(?!\s+method="post"\s+action="\/api\/account")/)
  }
  assert.match(
    sessionCookie('test'),
    /^__Host-playlog=test; Path=\/; HttpOnly; Secure; SameSite=Lax;/,
  )
})
