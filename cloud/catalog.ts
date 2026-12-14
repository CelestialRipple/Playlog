import {
  type Activity,
  type MusicLibrary,
  livePlatforms as platforms,
  type LivePlatform,
  type Source,
  type Game,
  type Feed,
  type ProgressMap,
  type Movie,
} from '../lib/types.ts'
import { lookup, scope, keyFor, rows } from './runtime.ts'
import { owner } from './secure.ts'
import { mergeSongs } from '../lib/local-records.ts'
import { accountKey } from '../lib/identity.ts'
import { readLive } from './status.ts'
import { isTrophyOnly, mergeTrophyOnly } from '../lib/achievement-index.ts'
import { withSteamPlays } from '../lib/steam-import.ts'
import type { ProgressIndex } from './progress.ts'
import { mergeSwitch } from '../lib/nintendo-history.ts'
import { epicFeed } from '../lib/epic.ts'
export { accountKey }

declare const __INITIAL__: string

const base: Activity & { music?: MusicLibrary } = JSON.parse(__INITIAL__)

// Fast first reel while live providers are loading. Never revive a disconnected source.
export async function opening() {
  const local = await lookup('music-import')
  const seed = scope().uid === owner ? base.music : undefined
  const music = local
    ? {
        tracks: mergeSongs(seed?.tracks || [], JSON.parse(local.value)),
        importedAt: new Date(local.updated).toISOString(),
      }
    : seed
  const counts = new Map<string, number>()
  const films = baseFilms()
  const movies = films.movies.filter((m) => {
    const n = counts.get(m.action) || 0
    counts.set(m.action, n + 1)
    return n < 24
  })
  return {
    music: music || { tracks: [] },
    initial: {
      feeds: platforms.map((p) => {
        const f = fallback(p)
        return { ...f, history: f.history.slice(0, 6) }
      }),
      douban: { ...films, movies },
    },
  }
}

export const unknownPresence = { state: 'unknown' } as const

export function catalogKey(source: LivePlatform | 'douban', part: string) {
  const config = scope().config[source]
  const id =
    config &&
    (source === 'douban'
      ? config.id
      : accountKey(source, config) + (source === 'switch' ? config.revision || '' : ''))
  return keyFor(part + '-' + source, id || 'missing')
}

function original(p: Source) {
  const s = scope()
  return s.uid === owner && !s.overrides.has(p)
}

export async function steamOwnedIds() {
  const games = await lookup(catalogKey('steam', 'games'))
  const library: Game[] = games ? JSON.parse(games.value) : fallback('steam').history
  return library.filter((g) => !g.source || g.source === 'Steam 游戏库').map((g) => g.id)
}

export function fallback(platform: LivePlatform): Feed {
  const a = scope().config[platform]
  const seed = original(platform) && a && base.feeds.find((f) => f.platform === platform)
  return (
    seed || {
      platform,
      configured: !!a,
      history: [],
      stale: false,
      failed: false,
      presence: unknownPresence,
      ...(platform === 'switch' ? { historyConnected: !!a?.secret } : {}),
    }
  )
}

export function baseFilms(): Activity['douban'] {
  return original('douban') && scope().config.douban
    ? base.douban
    : { configured: !!scope().config.douban, movies: [], degraded: false, stale: false }
}

export async function getStatuses() {
  const records = await rows(platforms.map((p) => catalogKey(p, 'live')))
  const now = Date.now()
  return platforms.map((platform) => {
    const { presence, checkedAt } = readLive(records.get(catalogKey(platform, 'live')), now)
    return { platform, configured: fallback(platform).configured, presence, checkedAt }
  })
}

export function progressIndexKey(p: 'steam' | 'psn' | 'xbox') {
  return catalogKey(p, 'achievement-index')
}

export function progressKey() {
  const { steam, psn, xbox } = scope().config
  return keyFor('card-progress', JSON.stringify([steam?.id, psn?.revision, xbox?.revision]))
}

async function readFeeds(selected: readonly LivePlatform[], all = false) {
  const keys = selected.flatMap((p) => [catalogKey(p, 'live'), catalogKey(p, 'games')])
  const steam = scope().config.steam
  const imports = steam && keyFor('import-steam', steam.id)
  if (imports && selected.includes('steam')) keys.push(imports)
  for (const p of ['steam', 'psn', 'xbox'] as const)
    if (scope().config[p] && selected.includes(p)) keys.push(progressIndexKey(p))
  if (all) keys.push(catalogKey('douban', 'movies'))
  const records = await rows([...keys, progressKey()])
  const index = records.get(progressKey())
  const progress: ProgressMap = index ? JSON.parse(index.value).progress : {}
  const feeds: Feed[] = selected.map((p) => {
    const seed = fallback(p)
    const live = records.get(catalogKey(p, 'live'))
    const games = records.get(catalogKey(p, 'games'))
    const { presence, checkedAt, failed, observed } = readLive(live, Date.now())
    let history: Game[] = games ? JSON.parse(games.value) : seed.history
    if (games && (p === 'steam' || p === 'psn')) {
      const known = new Map(seed.history.map((g) => [g.id, g.progress]))
      history = history.map((g) => (g.progress ? g : { ...g, progress: known.get(g.id) }))
    }
    if (games && p === 'psn') history = history.concat(seed.history.filter(isTrophyOnly))
    const added = p === 'steam' && imports && records.get(imports)
    if (added) history = withSteamPlays(history, JSON.parse(added.value))
    if (p !== 'switch') {
      const saved = records.get(progressIndexKey(p))
      const stats: ProgressIndex | undefined = saved && JSON.parse(saved.value)
      const showcase = new Set(stats?.showcase)
      const hidden = new Set(stats?.hidden)
      const xboxSeed =
        p === 'xbox' && games ? new Map(seed.history.map((g) => [g.id, g])) : undefined
      if (index || stats || xboxSeed)
        history = history.map((g) => {
          const current = stats?.progress[g.id] ?? progress[g.id]
          const game = showcase.has(g.id) ? { ...g, steamShowcase: true } : g
          if (p === 'xbox') {
            const previous = xboxSeed?.get(g.id)
            const minutes = g.minutes ?? stats?.minutes?.[g.id] ?? previous?.minutes
            const total = g.progress?.total ?? current?.total ?? previous?.progress?.total
            const progress =
              g.progress && current && current.unlocked > g.progress.unlocked
                ? { ...g.progress, unlocked: current.unlocked }
                : (g.progress ?? current)
            return {
              ...g,
              minutes,
              progress:
                progress && total && total >= progress.unlocked ? { ...progress, total } : progress,
            }
          }
          const merged = current ? { ...game, progress: { ...g.progress, ...current } } : game
          if (p === 'psn' && merged.progress?.setId && hidden.has(merged.progress.setId))
            return { ...merged, progress: undefined }
          if (
            p === 'steam' &&
            merged.unplayed &&
            (merged.steamShowcase || merged.progress?.unlocked)
          )
            return { ...merged, unplayed: false }
          return merged
        })
      if (p === 'psn')
        history = mergeTrophyOnly(
          history.filter((g) => !isTrophyOnly(g)),
          stats?.extra ?? history.filter(isTrophyOnly),
          stats?.extra ? undefined : stats?.visible,
        )
    }
    if (p === 'switch' && observed?.length) history = mergeSwitch(history, observed)
    return {
      ...seed,
      history,
      presence,
      checkedAt,
      failed,
      stale: !!games && games.updated < Date.now() - 12 * 3600000,
    }
  })
  return { feeds, records }
}

export async function scanCatalog(p: 'steam' | 'psn' | 'xbox') {
  const { feeds, records } = await readFeeds([p])
  const saved = records.get(progressIndexKey(p))
  const index: ProgressIndex = saved ? JSON.parse(saved.value) : { progress: {} }
  return { games: feeds[0].history, index, loaded: records.has(catalogKey(p, 'games')) }
}

export async function getActivity() {
  const { feeds, records } = await readFeeds(platforms, true)
  const epic = scope().config.epic
  if (epic) {
    const feed = await epicFeed(epic, true)
    feed.stale = !!feed.libraryUpdatedAt && feed.libraryUpdatedAt < Date.now() - 12 * 3600000
    feeds.push(feed)
  }
  const movies = records.get(catalogKey('douban', 'movies'))
  const douban = movies
    ? {
        ...baseFilms(),
        movies: JSON.parse(movies.value) as Movie[],
        updatedAt: movies.updated,
        stale: movies.updated < Date.now() - 86400000,
      }
    : baseFilms()
  return { feeds, douban: { ...douban, total: douban.movies.length } }
}
