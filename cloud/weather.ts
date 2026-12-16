import { readArea, type Area } from '../lib/area.ts'
import { forecast, publicSky, weatherTTL, type Forecast } from '../lib/forecast.ts'
import type { Env } from './runtime.ts'
import { db, limit, one, Problem, seal, unseal } from './secure.ts'

type Station = { area: Area; next: number; last?: Forecast }
const key = (uid: string) => 'weather:' + uid

export async function hasWeather(env: Env, uid: string) {
  return !!(await one(env, 'SELECT 1 FROM site WHERE k=?', key(uid)))
}

export async function saveWeather(env: Env, uid: string, input: unknown) {
  const k = key(uid)
  if (input === null) {
    await db(env, 'DELETE FROM site WHERE k=?', k).run()
    return
  }
  const area = readArea(input)
  if (!area) throw new Problem('定位无效，请重新定位。')
  await limit(env, k, 8, 600000)
  await db(
    env,
    'INSERT OR REPLACE INTO site(k,v) VALUES(?,?)',
    k,
    seal(env, k, { area, next: 0 } satisfies Station),
  ).run()
}

// Claim refresh with a short lease. Conditional writes cannot recreate a
// removed location or overwrite a newer position from another device.
export async function roomWeather(env: Env, uid: string) {
  const k = key(uid)
  const row = await one<{ v: string }>(env, 'SELECT v FROM site WHERE k=?', k)
  if (!row) return {}
  const station = unseal<Station>(env, k, row.v)
  const now = Date.now()
  if (station.next > now) return publicSky(station.last)
  const lease = seal(env, k, { ...station, next: now + 120000 })
  const replace = (previous: string, next: string) =>
    one(env, 'UPDATE site SET v=? WHERE k=? AND v=? RETURNING k', next, k, previous)
  if (!(await replace(row.v, lease))) return publicSky(station.last)
  try {
    const last = await forecast(station.area)
    const saved = seal(env, k, {
      area: station.area,
      next: last.at + weatherTTL * 1000,
      last,
    } satisfies Station)
    if (!(await replace(lease, saved))) return {}
    return publicSky(last)
  } catch {
    return publicSky(station.last)
  }
}
