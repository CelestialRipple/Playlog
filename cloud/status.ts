import {syncMs} from '../lib/sync-policy.ts'
import {
  appLifetime,
  displayTitle,
  gameActive,
  visibleApp,
  type AppEvent,
  type Feed,
  type Presence,
} from '../lib/types.ts'

export type StatusFeed = Pick<Feed, 'platform' | 'configured' | 'checkedAt' | 'presence'>
export type LiveRecord = { presence: Presence; observed?: Feed['history']; failed?: boolean }

export const presenceTTL = syncMs.presence
export function readLive(row: { value: string; updated: number } | undefined, now: number) {
  const live: LiveRecord | undefined =
    row && row.updated > now - presenceTTL ? JSON.parse(row.value) : undefined
  const failed = !!live?.failed || (!!row && !live)
  const presence: Presence = failed || !live ? { state: 'unknown' } : live.presence
  return { presence, checkedAt: row?.updated, failed, observed: live?.observed }
}

export function gameStatus(feeds: StatusFeed[]) {
  const states = feeds.filter((f) => f.configured).map((f) => f.presence.state)
  const state =
    (['playing', 'online', 'away', 'unknown', 'offline'] as const).find((s) =>
      states.includes(s),
    ) ?? 'unknown'
  const platforms = Object.fromEntries(
    feeds.map(({ platform, presence, checkedAt }) => {
      const game = presence.state === 'playing' ? presence.current : undefined
      const current =
        game && typeof game.name === 'string' && typeof game.id === 'string'
          ? {
              id: game.id,
              name: displayTitle(game),
              device: typeof game.device === 'string' ? game.device : null,
            }
          : null
      return [
        platform,
        {
          state: presence.state,
          checkedAt: checkedAt ? new Date(checkedAt).toISOString() : null,
          current,
        },
      ]
    }),
  )
  return { state, platforms }
}

// Do not even read the private app binding when a game platform takes priority.
export async function otherStatus(feeds: StatusFeed[], read: () => Promise<AppEvent | undefined>) {
  if (gameActive(feeds)) return { state: 'suppressed', app: null } as const
  try {
    const event = visibleApp(await read(), Date.now())
    if (!event) return { state: 'idle', app: null } as const
    const { app: name, device, at } = event
    return {
      state: 'recent',
      app: { name, device, at, expiresAt: new Date(Date.parse(at) + appLifetime).toISOString() },
    } as const
  } catch {
    return { state: 'unknown', app: null } as const
  }
}
