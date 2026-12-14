import {cacheSeconds} from './sync-policy.ts'
import { keyFor, sample } from './cache.ts'
import { observeSwitch, switchPresence } from './games.ts'
import { request } from './http.ts'
import type { Feed, Game, Presence } from './types.ts'

export async function nintendo(endpoint: string, snapshot = false): Promise<Feed> {
  const data = await sample<{ live: Presence; games: Game[] }>(
    keyFor('switch', endpoint),
    cacheSeconds.presence,
    async (previous) => {
      const url = new URL(endpoint)
      if (url.protocol !== 'https:') throw new Error('Expected https')
      const live = switchPresence(await (await request(url)).json(), Date.now())
      return { live, games: observeSwitch(previous?.games || [], live.current) }
    },
    { snapshot },
  )
  return {
    platform: 'switch',
    configured: true,
    checkedAt: data.at,
    failed: Boolean(data.stale),
    presence: (!data.stale && data.value?.live) || { state: 'unknown' },
    history: data.value?.games || [],
    stale: Boolean(data.stale),
  }
}
