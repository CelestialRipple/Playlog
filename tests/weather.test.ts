import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gridCell, readArea } from '../lib/area.ts'
import { publicSky, skyFor } from '../lib/forecast.ts'

test('only integer tenths leave the location control, and extra fields are discarded', () => {
  const coords = { latitude: 51.5072, longitude: -0.1276 }
  const cell = { lat10: 515, lon10: -1 }
  assert.deepEqual(gridCell(coords), cell)
  assert.deepEqual(readArea({ ...cell, ...coords }), cell)
  for (const input of [
    null,
    [],
    {},
    coords,
    { ...cell, lat10: 901 },
    { ...cell, lon10: -1801 },
    { ...cell, lat10: 0.1 },
    { ...cell, lon10: '0' },
  ])
    assert.equal(readArea(input), undefined)
})

test('local sunrise and sunset set the solar arc independent of the server timezone', () => {
  const sunrise = Date.UTC(2026, 3, 1, 21)
  const sunset = sunrise + 14 * 3600000
  function at(now: number) {
    return publicSky({ at: now, weather: 'snow', day: true, sunrise, sunset }, now)
  }
  assert.deepEqual(at(sunrise), { weather: 'snow', lightHour: 6 })
  assert.deepEqual(at(sunrise + 7 * 3600000), { weather: 'snow', lightHour: 12 })
  assert.deepEqual(at(sunset), { weather: 'snow', lightHour: 18 })
  assert.deepEqual(at(sunset + 3 * 3600000), { weather: 'snow', lightHour: 0 })
  assert.deepEqual(
    publicSky({ at: sunrise, weather: 'snow', day: true, sunrise, sunset }, sunset),
    {},
  )
  assert.deepEqual([0, 3, 48, 57, 73, 82, 86, 95, 99, 999].map(skyFor), [
    'clear',
    'cloudy',
    'fog',
    'rain',
    'snow',
    'rain',
    'snow',
    'rain',
    'rain',
    undefined,
  ])
})

test('the local location survives provider edits but never becomes a platform credential', async (t) => {
  const cwd = process.cwd()
  process.chdir(await mkdtemp(join(tmpdir(), 'playlog-weather-')))
  t.after(() => process.chdir(cwd))
  const { accounts, changeAccount, localArea, saveLocalArea } = await import('../lib/accounts.ts')
  const point = { lat10: 515, lon10: -1 }
  const account = { id: 'test', secret: 'mock' }
  await Promise.all([saveLocalArea(point), changeAccount('steam', account)])
  assert.deepEqual(await localArea(), point)
  assert.equal('weatherArea' in (await accounts()), false)
  await saveLocalArea(null)
  assert.equal(await localArea(), undefined)
  assert.deepEqual((await accounts()).steam, account)
})
