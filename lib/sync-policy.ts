import type { Feed, Source } from './types.ts'

// Cache adapters take seconds. D1 leases, timestamps and browser timers use milliseconds.
const minute = 60
const hour = 60 * minute
export const cacheSeconds = {
  presence: 2 * minute,
  history: 6 * hour,
  movieHistory: 12 * hour,
  achievements: 30 * minute,
  retry: 2 * minute,
} as const

export const syncMs = {
  presence: cacheSeconds.presence * 1000,
  history: cacheSeconds.history * 1000,
  movies: cacheSeconds.movieHistory * 1000,
  retry: cacheSeconds.retry * 1000,
}

// HTTP Date and checkedAt come from the server. A tab can open halfway through
// another visitor's two-minute cache window, regardless of its own clock.
export function presenceDelay(feeds: Pick<Feed, 'checkedAt' | 'configured'>[], date: string | null) {
  const now = Date.parse(date ?? '')
  let delay = syncMs.presence
  if (!Number.isFinite(now)) return delay
  for (const { configured, checkedAt } of feeds) {
    if (!configured || !checkedAt) continue
    const remaining = checkedAt + syncMs.presence - now
    // Allow a short retry at the boundary, but don't hammer a stalled provider.
    if (remaining >= -10000) delay = Math.min(delay, Math.max(5000, remaining))
  }
  return delay
}

export function historyInterval(source: Source, paging = false) {
  if (source !== 'douban') return syncMs.history
  return paging ? syncMs.retry : syncMs.movies
}
