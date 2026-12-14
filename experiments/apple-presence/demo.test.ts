import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appLifetime, gameActive, type Feed } from '../../lib/types.ts'
import worker, { CurrentApp } from './worker.ts'

test('快捷指令只保留最新状态，拒绝额外字段、无权限请求、过期和倒序覆盖', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() })
  const obj = new CurrentApp()
  const env = {
    WRITE_KEY: 'w'.repeat(40),
    READ_KEY: 'r'.repeat(40),
    CURRENT: {
      idFromName: () => 1,
      get: () => ({ fetch: (url: string, init?: RequestInit) => obj.fetch(new Request(url, init)) }),
    },
  }
  const send = (body?: object, key = env.WRITE_KEY) =>
    worker.fetch(
      new Request('https://example.test/v1/events', {
        method: body ? 'POST' : 'GET',
        body: body && JSON.stringify(body),
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      }),
      env,
    )
  const read = async () => (await send(undefined, env.READ_KEY)).json()
  const event = { app: '音乐', device: 'Mac', at: new Date().toISOString() }
  assert.equal((await send()).status, 401)
  assert.equal((await send(event, env.READ_KEY)).status, 401)
  for (const bad of [
    { ...event, device: 'private' },
    { ...event, path: '/a' },
    { ...event, app: '' },
    { ...event, app: env.WRITE_KEY },
    { app: '音乐', at: event.at },
    { ...event, at: new Date(Date.now() - appLifetime).toISOString() },
  ])
    assert.equal((await send(bad)).status, 400)
  assert.equal((await send({ ...event, app: 'a'.repeat(2300) })).status, 413)
  assert.equal((await send(event)).status, 204)
  assert.deepEqual(await read(), { app: event })
  t.mock.timers.tick(3000)
  const latest = { app: '相机', device: 'iPhone', at: new Date().toISOString() }
  await send(latest)
  await send(event)
  assert.deepEqual(await read(), { app: latest })
  assert.equal(appLifetime, 6 * 60 * 60 * 1000)
  t.mock.timers.tick(appLifetime - 1)
  assert.deepEqual(await read(), { app: latest })
  t.mock.timers.tick(1)
  assert.deepEqual(await read(), {})
  for (const state of ['online', 'playing', 'away', 'unknown', 'offline'])
    assert.equal(
      gameActive([{ presence: { state } }] as Feed[]),
      !['offline', 'unknown'].includes(state),
    )
})
