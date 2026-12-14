import type { Source } from './types.ts'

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

export function historyInterval(source: Source, paging = false) {
  if (source !== 'douban') return syncMs.history
  return paging ? syncMs.retry : syncMs.movies
}
