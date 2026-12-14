import { epicFeed } from '../lib/epic.ts'
import { presenceTTL, readLive, type LiveRecord } from './status.ts'
import { accountKey } from '../lib/identity.ts'
import {
  type ProgressMap,
  type Activity,
  type MusicLibrary,
  type Game,
  type Movie,
  livePlatforms as platforms,
  type LivePlatform,
  type Source,
  type Feed,
} from '../lib/types.ts'
import { withSteamPlays } from '../lib/steam-import.ts'
import { mergeSongs } from '../lib/local-records.ts'
import { isTrophyOnly, mergeTrophyOnly } from '../lib/achievement-index.ts'
import { getSteamGames, getSteamPresence, steamTitle } from '../lib/steam.ts'
import { getPsnGames, getPsnPresence } from '../lib/consoles.ts'
import { getXboxGames, getXboxPresence } from '../lib/xbox.ts'
import { nintendoHistory, mergeSwitch } from '../lib/nintendo-history.ts'
import { nintendo } from '../lib/nintendo.ts'
import { parsePage, mergeMovies, parseRss } from '../lib/movies.ts'
import { request } from '../lib/http.ts'
import { owner, db } from './secure.ts'
import type { ProgressIndex } from './progress.ts'
import { scope, storageKey, lookup, rows, keyFor, put, safeJSON } from './runtime.ts'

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
const unknown = { state: 'unknown' } as const
function name(source: LivePlatform | 'douban', part: string) {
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
  const games = await lookup(name('steam', 'games'))
  const library: Game[] = games ? JSON.parse(games.value) : fallback('steam').history
  return library.filter((g) => !g.source || g.source === 'Steam 游戏库').map((g) => g.id)
}
function fallback(platform: LivePlatform): Feed {
  const a = scope().config[platform]
  const seed = original(platform) && a && base.feeds.find((f) => f.platform === platform)
  return (
    seed || {
      platform,
      configured: !!a,
      history: [],
      stale: false,
      failed: false,
      presence: unknown,
      ...(platform === 'switch' ? { historyConnected: !!a?.secret } : {}),
    }
  )
}
function baseFilms(): Activity['douban'] {
  return original('douban') && scope().config.douban
    ? base.douban
    : { configured: !!scope().config.douban, movies: [], degraded: false, stale: false }
}
export async function getStatuses() {
  const records = await rows(platforms.map((p) => name(p, 'live')))
  const now = Date.now()
  return platforms.map((platform) => {
    const { presence, checkedAt } = readLive(records.get(name(platform, 'live')), now)
    return { platform, configured: fallback(platform).configured, presence, checkedAt }
  })
}
export function progressIndexKey(p: 'steam' | 'psn' | 'xbox') {
  return name(p, 'achievement-index')
}
function progressKey() {
  const { steam, psn, xbox } = scope().config
  return keyFor('card-progress', JSON.stringify([steam?.id, psn?.revision, xbox?.revision]))
}
async function readFeeds(selected: readonly LivePlatform[], all = false) {
  const keys = selected.flatMap((p) => [name(p, 'live'), name(p, 'games')])
  const steam = scope().config.steam
  const imports = steam && keyFor('import-steam', steam.id)
  if (imports && selected.includes('steam')) keys.push(imports)
  for (const p of ['steam', 'psn', 'xbox'] as const)
    if (scope().config[p] && selected.includes(p)) keys.push(progressIndexKey(p))
  if (all) keys.push(name('douban', 'movies'))
  const records = await rows([...keys, progressKey()])
  const index = records.get(progressKey())
  const progress: ProgressMap = index ? JSON.parse(index.value).progress : {}
  const feeds: Feed[] = selected.map((p) => {
    const seed = fallback(p)
    const live = records.get(name(p, 'live'))
    const games = records.get(name(p, 'games'))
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
  return { games: feeds[0].history, index, loaded: records.has(name(p, 'games')) }
}

export async function getActivity() {
  const { feeds, records } = await readFeeds(platforms, true)
  const epic = scope().config.epic
  if (epic) {
    const feed = await epicFeed(epic, true)
    feed.stale = !!feed.libraryUpdatedAt && feed.libraryUpdatedAt < Date.now() - 12 * 3600000
    feeds.push(feed)
  }
  const movies = records.get(name('douban', 'movies'))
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

async function refreshPresence(p: LivePlatform) {
  const account = scope().config[p]
  if (!account) return
  let result: LiveRecord
  try {
    if (p === 'switch') {
      if (!account.id) return
      const data = await nintendo(account.id)
      result = { presence: data.presence, observed: data.history, failed: data.failed }
    } else {
      const fetcher = { steam: getSteamPresence, psn: getPsnPresence, xbox: getXboxPresence }[p]
      result = { presence: await fetcher(account) }
    }
  } catch {
    result = { presence: unknown, failed: true }
  }
  await put(name(p, 'live'), safeJSON(result))
}

async function refreshLibrary(p: LivePlatform, force = false) {
  const account = scope().config[p]
  if (!account) return
  let data: Game[]
  if (p === 'switch') {
    if (!account.secret) return
    const result = await nintendoHistory(account, false, force)
    if (!result.value || result.stale) throw Error('No Switch history')
    data = result.value
  } else if (p === 'steam') {
    const old = await lookup(name(p, 'games'))
    const previous: Game[] = old ? JSON.parse(old.value) : fallback(p).history
    const index = new Map(previous.map((g) => [g.id, g]))
    data = (await getSteamGames(account)).map((game) => {
      const prior = index.get(game.id)
      const title = steamTitle(game)
      return prior
        ? {
            ...title,
            name: title.name.startsWith('Steam App ') ? prior.name : title.name,
            facts: { ...prior.facts, ...title.facts },
            software: title.software ?? prior.software,
          }
        : title
    })
  } else if (p === 'xbox') {
    const previous = await lookup(name(p, 'games'))
    const old: Game[] = previous ? JSON.parse(previous.value) : []
    const minutes = new Map(old.map((g) => [g.id, g.minutes]))
    data = (await getXboxGames(account)).map((g) => ({
      ...g,
      minutes: g.minutes ?? minutes.get(g.id),
    }))
  } else data = await getPsnGames(account)
  await put(name(p, 'games'), safeJSON(data))
}

const groups = { collect: '看过', do: '在看', wish: '想看' } as const
type List = keyof typeof groups
type Cursor = { list: List; next?: number; batch: Movie[] }
// Update one page per job. Keep the complete previous collection during pagination.
async function refreshMovies() {
  const id = scope().config.douban?.id
  if (!id || !/^[\w-]{1,80}$/.test(id)) return
  const key = name('douban', 'movies')
  const cursor = name('douban', 'cursor')
  const [saved, progress] = await Promise.all([lookup(key), lookup(cursor)])
  const old: Movie[] = saved ? JSON.parse(saved.value) : baseFilms().movies
  const { list, next, batch }: Cursor = progress
    ? JSON.parse(progress.value)
    : { list: 'collect', batch: [] }
  const action = groups[list]
  let page
  try {
    const url =
      'https://movie.douban.com/people/' +
      id +
      '/' +
      list +
      (next ? '?start=' + next + '&sort=time&mode=grid&filter=all&type=all' : '')
    page = parsePage(await (await request(url)).text(), action)
  } catch {
    const rss = await request('https://www.douban.com/feed/people/' + id + '/interests?cat=movie')
    const items = parseRss(await rss.text())
    if (!items.length) throw Error('No movies')
    await put(key, safeJSON(mergeMovies(items, old)))
    return
  }
  const found = mergeMovies(batch, page.movies)
  if (next && found.length === batch.length) throw Error('Unexpected repeat')
  const more = page.next && page.next > (next || 0) && page.next < 30000
  if (!more && page.total && found.length < page.total * 0.9) throw Error('Incomplete collection')
  const previous = more ? old : old.filter((m) => m.action !== action)
  const after = { collect: 'do', do: 'wish', wish: 'collect' } as const
  await put(key, safeJSON(mergeMovies(found, previous)))
  await put(
    cursor,
    safeJSON(more ? { list, next: page.next, batch: found } : { list: after[list], batch: [] }),
  )
}

// The conditional write is atomic across PoPs. Only the winner contacts the provider.
async function claim(key: string, age: number) {
  const now = Date.now()
  return !!(await db(
    scope().env,
    "INSERT INTO shelf(k,value,updated) VALUES(?,'',?) ON CONFLICT(k) DO UPDATE SET updated=excluded.updated WHERE shelf.updated<=? RETURNING k",
    storageKey(key),
    now,
    now - age,
  ).first())
}

function enabled(p: LivePlatform) {
  const a = scope().config[p]
  return a && (p !== 'switch' || a.id)
}
export async function ensureLive() {
  const current = await getStatuses()
  const due = current.filter(
    (f) => enabled(f.platform) && (!f.checkedAt || f.checkedAt <= Date.now() - presenceTTL),
  )
  if (!due.length) return current
  const key = keyFor('presence-lease', platforms.map((p) => name(p, 'live')).join('/'))
  if (await claim(key, presenceTTL)) {
    await Promise.all(
      current.filter((f) => enabled(f.platform)).map((f) => refreshPresence(f.platform)),
    )
  } else {
    // Another request has started polling. Let it publish without launching a second poll.
    await new Promise((r) => setTimeout(r, 400))
  }
  return getStatuses()
}

const hour = 3600000
export async function refreshHistory(source: Source, force = false) {
  if (source === 'douban') return refreshMovies()
  if (source === 'epic') {
    const a = scope().config.epic
    if (a && (await epicFeed(a, false, force)).stale) throw Error('No Epic history')
  } else await refreshLibrary(source, force)
}
function historyKey(p: Source) {
  if (p === 'epic') return keyFor('epic-games', scope().config.epic!.id)
  return name(p, p === 'douban' ? 'movies' : 'games')
}
// Stagger third-party calls. One collection per visit/tick, and no work for inactive users.
export async function refreshDue() {
  const cfg = scope().config
  const sources: Source[] = [...platforms, 'douban', 'epic']
  const active = sources.filter((p) => cfg[p] && (p !== 'switch' || cfg.switch?.secret))
  if (!active.length) return
  const keys = active.map(historyKey)
  const cursor = name('douban', 'cursor')
  const records = await rows([...keys, ...keys.map((k) => 'poll-' + k), cursor])
  const incomplete = records.get(cursor)
  const cursorState: Cursor | undefined = incomplete && JSON.parse(incomplete.value)
  const paging = cursorState && (cursorState.next || cursorState.list !== 'collect')
  const due = active
    .map((source, i) => {
      const updated = records.get(keys[i])?.updated || 0
      const wait =
        source === 'douban' && paging ? 120000 : source === 'douban' ? 12 * hour : 6 * hour
      return {
        source,
        k: keys[i],
        updated,
        wait,
        attempt: records.get('poll-' + keys[i])?.updated || 0,
      }
    })
    .filter((item) => Date.now() - item.updated >= item.wait && Date.now() - item.attempt >= 120000)
    .sort((a, b) => Math.max(a.updated, a.attempt) - Math.max(b.updated, b.attempt))
  for (const { source, k } of due) {
    if (await claim('poll-' + k, 120000)) {
      await refreshHistory(source)
      return
    }
  }
}
export async function syncProgress(run: () => Promise<void>, catchUp: () => Promise<void>) {
  if (!scope().config.steam && !scope().config.psn && !scope().config.xbox) return
  const key = 'scan-v3-' + progressKey()
  const last = await lookup(key)
  if (!last || last.updated < Date.now() - 6 * hour) {
    if (await claim(key, 6 * hour)) await run()
  } else if (last.updated < Date.now() - 120000) await catchUp()
}
