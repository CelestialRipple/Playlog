import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('已有授权可跳过旧空缓存，手动刷新会核对空列表并保留有效历史', async (t) => {
  const cwd = process.cwd()
  process.chdir(await mkdtemp(join(tmpdir(), 'playlog-nintendo-cache-')))
  t.after(() => {
    process.chdir(cwd)
  })
  const { changeAccount, connectionInfo } = await import('../lib/accounts.ts')
  const { nintendoHistory } = await import('../lib/nintendo-history.ts')
  const { connect } = await import('../lib/connections.ts')
  const { sample, keyFor } = await import('../lib/cache.ts')
  const account = { id: '', secret: 'example', revision: 'sample' }
  await changeAccount('switch', account)
  await sample(keyFor('nintendo-history', account.revision), 3600, async () => [])
  const calls: string[] = []
  let mode = 'first'
  t.mock.method(globalThis, 'fetch', async (input: string, opts: RequestInit) => {
    if (new URL(input).pathname.endsWith('/token')) return Response.json({ access_token: 'ok' })
    const locale = new Headers(opts.headers).get('Gentry-Locale') || ''
    calls.push(locale)
    const titles = [{ titleName: 'Example', titleId: '11', platform: 'HAC', totalPlayedMinutes: 123 }]
    if (mode === 'hidden') return Response.json({ playHistories: [], hiddenTitleList: ['11'] })
    if (mode === 'first' && locale === 'en-GB') return Response.json({ playHistories: titles })
    if (mode === 'alternate' && locale === 'ja-JP')
      return Response.json({ playHistories: [...titles, { ...titles[0], platform: 'BEE' }] })
    return Response.json({ playHistories: [] })
  })
  const refresh = () => connect({ source: 'switch', action: 'refresh-history' })
  const count = async () => (await connectionInfo()).find((i) => i.source === 'switch')?.historyCount
  assert.equal((await nintendoHistory(account, false)).value?.length, 1)
  assert.equal(await count(), 1)
  assert.deepEqual(calls, ['en-GB'])
  mode = 'alternate'
  await refresh()
  assert.equal(await count(), 2)
  assert.deepEqual(calls, ['en-GB', 'en-GB', 'ja-JP'])
  mode = 'empty'
  await assert.rejects(refresh, /保留上次记录/)
  assert.equal(await count(), 2)
  assert.equal((await nintendoHistory(account, true)).stale, true)
  mode = 'hidden'
  await refresh()
  assert.equal(await count(), 0)
  assert.equal(calls.at(-1), 'en-GB')
  await connect({ source: 'switch', action: 'remove-history' })
  await assert.rejects(refresh, /先连接/)
})
