import {
  type Activity,
  type MusicLibrary,
  livePlatforms as platforms,
  catalogPlatforms,
  supportsScan,
  type ScanPlatform,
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
import { providers } from '../lib/providers/registry.ts'
import { syncMs } from '../lib/sync-policy.ts'
export { accountKey }

declare const __INITIAL__: string

const base: Activity & { music?: MusicLibrary } = JSON.parse(__INITIAL__)

// An operator can move an existing public shelf without transferring login material.
// A connection (including an explicit disconnect) always supersedes its archive.
function archived(source: Source) {
  return original(source) && !scope().config[source]
}
function archivedFeed(platform: Feed['platform'], history: Game[]): Feed {
  return {
    platform,
    history,
    configured: false,
    historyImported: true,
    presence: unknownPresence,
    stale: false,
    failed: false,
  }
}

// Fast first reel while live providers are loading. Never revive a disconnected source.
export async function opening() {
  const own = scope().uid === owner
  const data = await rows(
    own ? ['music-import', 'archive-preview-v1', 'archive-music-v1'] : ['music-import'],
  )
  const local = data.get('music-import')
  const preview = data.get('archive-preview-v1')
  const catalog: (Activity & { bindings?: Partial<Record<Source, string>> }) | undefined =
    preview && JSON.parse(preview.value)
  const matches = (p: LivePlatform | 'douban') =>
    scope().config[p]
      ? catalog?.bindings?.[p] === catalogKey(p, p === 'douban' ? 'movies' : 'games')
      : archived(p)
  const archivedMusic = data.get('archive-music-v1')
  const seed: MusicLibrary | undefined = archivedMusic
    ? JSON.parse(archivedMusic.value)
    : own
      ? base.music
      : undefined
  const music = local
    ? {
        tracks: mergeSongs(seed?.tracks || [], JSON.parse(local.value)),
        importedAt: new Date(local.updated).toISOString(),
      }
    : seed
  const counts = new Map<string, number>()
  const films =
    catalog && matches('douban')
      ? { ...catalog.douban, configured: !!scope().config.douban }
      : baseFilms()
  const movies = films.movies.filter((m) => {
    const n = counts.get(m.action) || 0
    counts.set(m.action, n + 1)
    return n < 24
  })
  return {
    music: music || { tracks: [] },
    initial: {
      feeds: platforms.map((p) => {
        const history = matches(p) && catalog?.feeds.find((f) => f.platform === p)?.history
        const f = history && archived(p) ? archivedFeed(p, history) : fallback(p)
        return { ...f, history: (history || f.history).slice(0, 6) }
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
    const live = readLive(records.get(catalogKey(platform, 'live')), now)
    return { platform, configured: fallback(platform).configured, ...live }
  })
}

// Switch may replace the status title with its matched library ID.
export async function trailerFeed(platform: LivePlatform) {
  if (platform === 'switch') return (await readFeeds([platform])).feeds[0]
  const row = await lookup(catalogKey(platform, 'live'))
  return { configured: !!scope().config[platform], ...readLive(row ?? undefined, Date.now()) }
}

export type LiveSnapshot = Awaited<ReturnType<typeof getStatuses>>

export function progressIndexKey(p: ScanPlatform) {
  return catalogKey(p, 'achievement-index')
}

export function progressKey() {
  const { steam, psn, xbox } = scope().config
  return keyFor('card-progress', JSON.stringify([steam?.id, psn?.revision, xbox?.revision]))
}

async function readFeeds(selected: readonly LivePlatform[], all = false, live?: LiveSnapshot) {
  const keys = selected.map((p) => catalogKey(p, 'games'))
  if (!live) keys.push(...selected.map((p) => catalogKey(p, 'live')))
  const steam = scope().config.steam
  const imports = steam && keyFor('import-steam', steam.id)
  if (imports && selected.includes('steam')) keys.push(imports)
  for (const p of platforms.filter(supportsScan))
    if (scope().config[p] && selected.includes(p)) keys.push(progressIndexKey(p))
  if (all) {
    keys.push(catalogKey('douban', 'movies'))
    for (const source of [...selected, 'douban', ...catalogPlatforms] as const) {
      if (archived(source)) keys.push('archive-v1-' + source)
    }
  }
  const records = await rows([...keys, progressKey()])
  const now = Date.now()
  const index = records.get(progressKey())
  const progress: ProgressMap = index ? JSON.parse(index.value).progress : {}
  const feeds: Feed[] = selected.map((p) => {
    const archive = records.get('archive-v1-' + p)
    if (archive) return archivedFeed(p, JSON.parse(archive.value))
    const seed = fallback(p)
    const games = records.get(catalogKey(p, 'games'))
    // A slow library query must not expire a reading already checked by ensureLive.
    const { presence, checkedAt, failed, observed } =
      live?.find((f) => f.platform === p) ?? readLive(records.get(catalogKey(p, 'live')), now)
    let history: Game[] = games ? JSON.parse(games.value) : seed.history
    if (games && (p === 'steam' || p === 'psn')) {
      const known = new Map(seed.history.map((g) => [g.id, g.progress]))
      history = history.map((g) => (g.progress ? g : { ...g, progress: known.get(g.id) }))
    }
    if (games && p === 'psn') history = history.concat(seed.history.filter(isTrophyOnly))
    const added = p === 'steam' && imports && records.get(imports)
    if (added) history = withSteamPlays(history, JSON.parse(added.value))
    if (supportsScan(p)) {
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
    const feed: Feed = {
      ...seed,
      history,
      presence,
      checkedAt,
      failed,
      stale: !!games && games.updated < Date.now() - 2 * syncMs.history,
    }
    return providers[p].present?.(feed, observed) ?? feed
  })
  return { feeds, records }
}

export async function scanCatalog(p: ScanPlatform) {
  const { feeds, records } = await readFeeds([p])
  const saved = records.get(progressIndexKey(p))
  const index: ProgressIndex = saved ? JSON.parse(saved.value) : { progress: {} }
  return { games: feeds[0].history, index, loaded: records.has(catalogKey(p, 'games')) }
}

// Shared achievement lookups call the Node adapter signature getActivity(true, config).
export async function getActivity(snapshot?: boolean | LiveSnapshot) {
  const live = Array.isArray(snapshot) ? snapshot : undefined
  const { feeds, records } = await readFeeds(platforms, true, live)
  for (const platform of catalogPlatforms) {
    const account = scope().config[platform]
    if (account) {
      const data = await providers[platform].getHistory(account, { snapshot: true })
      feeds.push({
        platform,
        configured: true,
        presence: unknownPresence,
        stale: false,
        failed: false,
        ...data,
      })
    } else {
      const archive = records.get('archive-v1-' + platform)
      if (archive) feeds.push(archivedFeed(platform, JSON.parse(archive.value)))
    }
  }
  const movies = records.get('archive-v1-douban') ?? records.get(catalogKey('douban', 'movies'))
  const douban = movies
    ? {
        ...baseFilms(),
        movies: JSON.parse(movies.value) as Movie[],
        updatedAt: movies.updated,
        stale: !!scope().config.douban && movies.updated < Date.now() - 2 * syncMs.movies,
      }
    : baseFilms()
  return { feeds, douban: { ...douban, total: douban.movies.length } }
}
