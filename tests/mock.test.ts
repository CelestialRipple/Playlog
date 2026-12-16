import { test } from 'node:test'
import assert from 'node:assert/strict'
import { library, options, devices, encode, hours, sizes } from '../dev/mock/fixtures.ts'
import { roomState } from '../app/room/state.ts'
import { daylight } from '../app/room/daylight.ts'
import { roomLight, weatherTypes } from '../app/room/weather.ts'
import { formatFor } from '../app/collection/spec.ts'
import { platforms } from '../lib/types.ts'

const now = Date.UTC(2026, 2, 17)
test('Preview is bounded, deterministic and only uses local art', () => {
  assert.deepEqual(options('999999999.invalid.invalid.invalid.invalid'), options())
  assert.deepEqual(options(encode(options())), options())
  for (const n of sizes) {
    const sample = library(options(String(n)), now)
    const games = sample.activity.feeds.flatMap((f) => f.history)
    assert.equal(games.length, n)
    assert.equal(new Set(games.map((g) => g.id)).size, n)
    assert.deepEqual(
      sample.activity.feeds.map((f) => f.platform),
      platforms,
    )
    for (const item of [...games, ...sample.activity.douban.movies, ...sample.music.tracks])
      assert.match(item.cover!, /^\/prints\/\d+\.svg$/)
    if (!n) assert.equal(sample.music.tracks.length + sample.activity.douban.movies.length, 0)
  }
  const initial = library(options(), now)
  assert.deepEqual(initial, library(options(), now))
  const carts = initial.activity.feeds.find((f) => f.platform === 'switch')!.history
  assert.deepEqual(carts.slice(0, 2).map(formatFor), ['red', 'black'])
  assert.equal(
    carts.some((g) => !!g.progress),
    false,
  )
})

test('Weather and local hour can be previewed independently, including on older preview cookies', () => {
  const old = options('30.switch.playing.partial.sunset')
  assert.equal(old.weather, 'clear')
  assert.equal(options('30.switch.playing.partial.sunset.unknown').weather, 'clear')
  assert.equal(roomLight(now, 12).sunlight, 1)
  for (const weather of weatherTypes) {
    const view = { ...old, weather }
    assert.deepEqual(options(encode(view)), view)
    const noon = roomLight(now, hours.noon, weather)
    const night = roomLight(now, hours.night, weather)
    assert.equal(noon.day, 1)
    assert.equal(noon.night, false)
    assert.ok(noon.daylight > 0 && noon.daylight <= 1)
    assert.equal(night.daylight, 0)
    assert.equal(night.sunlight, 0)
    assert.equal(night.night, true)
    assert.equal(roomLight(now, hours.sunset, weather).phase, daylight(now, hours.sunset).phase)
  }
  assert.equal(roomLight(now, 12, 'rain').sunlight, 0)
  assert.ok(roomLight(now, 12, 'fog').range < roomLight(now, 12, 'rain').range)
})

test('All six device scenes and lighting overrides use the real room logic', () => {
  for (const device of devices) {
    const { feeds, app } = library({ ...options(), device }, now).activity
    const state = roomState(feeds, app, now)
    assert.equal(state.mode, device)
    assert.equal(state.live, !app)
  }
  const { feeds } = library(options('30.xbox.failed'), now).activity
  assert.equal(feeds.find((f) => f.platform === 'xbox')?.failed, true)
  assert.equal(roomState(feeds, undefined, now).live, false)
  assert.equal(daylight(now, hours.noon).day, 1)
  assert.equal(daylight(now, hours.night).day, 0)
  assert.ok(daylight(now, hours.sunset).day < 1 && daylight(now, hours.sunset).day > 0)
  for (const [mode, count] of [
    ['complete', 24],
    ['partial', 9],
    ['unknown', undefined],
  ] as const)
    assert.equal(
      library({ ...options(), award: mode }, now).activity.feeds.find(
        (f) => f.platform === 'steam',
      )!.history[0].progress?.unlocked,
      count,
    )
})
