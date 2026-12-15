import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appLifetime, gameActive, type Feed } from '../../lib/types.ts'
import { testCurrent } from '../../tests/app-storage.ts'
import worker, { CurrentApp, currentApp } from './worker.ts'

test('快捷指令只保留最新状态，拒绝额外字段、无权限请求、过期和倒序覆盖', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() })
  const env = {
    WRITE_KEY: 'w'.repeat(40),
    READ_KEY: 'r'.repeat(40),
    CURRENT: testCurrent(CurrentApp),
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
  assert.deepEqual(await read(), { app: event, appTimes: { Mac: event.at } })
  t.mock.timers.tick(3000)
  const latest = { app: '相机', device: 'iPhone', at: new Date().toISOString() }
  await send(latest)
  await send(event)
  assert.deepEqual(await read(), { app: latest, appTimes: { Mac: event.at, iPhone: latest.at } })
  assert.equal(appLifetime, 6 * 60 * 60 * 1000)
  t.mock.timers.tick(appLifetime - 1)
  assert.deepEqual(await read(), { app: latest, appTimes: { iPhone: latest.at } })
  t.mock.timers.tick(1)
  assert.deepEqual(await read(), {})
  for (const state of ['online', 'playing', 'away', 'unknown', 'offline'])
    assert.equal(
      gameActive([{ presence: { state } }] as Feed[]),
      ['online', 'playing'].includes(state),
    )
})

test('设备分开过期，重启及旧闹钟不会清除新状态，断开不恢复旧应用名', async (t) => {
  const start = Date.now()
  t.mock.timers.enable({ apis: ['Date'], now: start })
  const env = { CURRENT: testCurrent(CurrentApp), appOwner: 'alice' }
  const mac = { device: 'Mac' as const, app: 'Notes', at: new Date(start).toISOString() }
  await currentApp(env, mac)
  const storage = env.CURRENT.stores.get('current:alice')!
  const fire = () => new CurrentApp({ storage }).alarm()
  assert.equal(storage.alarmAt, start + appLifetime)
  t.mock.timers.tick(180_000)
  const app = { ...mac, app: 'Music', at: new Date().toISOString() }
  await currentApp(env, app)
  await currentApp(env, mac)
  await fire()
  assert.equal(storage.alarmAt, start + appLifetime + 180_000)
  assert.deepEqual(await (await currentApp(env)).json(), { app, appTimes: { Mac: app.at } })
  assert.deepEqual(await (await currentApp({ ...env, appOwner: 'bob' })).json(), {})
  t.mock.timers.tick(30_000)
  const phone = { device: 'iPhone' as const, app: 'Safari', at: new Date().toISOString() }
  await currentApp(env, phone)
  assert.equal(storage.values.size, 1)
  assert.deepEqual(await storage.get('latest'), {
    app: phone,
    appTimes: { Mac: app.at, iPhone: phone.at },
  })
  await currentApp({ ...env, appDevice: 'iPhone' }, null)
  assert.deepEqual(await (await currentApp(env)).json(), { appTimes: { Mac: app.at } })
  await currentApp(env, phone)
  t.mock.timers.tick(appLifetime - 30_000)
  await fire()
  assert.deepEqual(await storage.get('latest'), { app: phone, appTimes: { iPhone: phone.at } })
  assert.equal(storage.alarmAt, Date.parse(phone.at) + appLifetime)
  t.mock.timers.tick(30_000)
  assert.deepEqual(await (await currentApp(env)).json(), {})
  await fire()
  assert.equal(storage.values.size, 0)
  assert.equal(storage.alarmAt, undefined)
})
