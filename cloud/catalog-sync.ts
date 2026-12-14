import {
  type LivePlatform,
  type Game,
  type Movie,
  livePlatforms as platforms,
  type Source,
} from '../lib/types.ts'
import { scope, put, safeJSON, lookup, storageKey, keyFor, rows } from './runtime.ts'
import { type LiveRecord, presenceTTL } from './status.ts'
import { nintendo } from '../lib/nintendo.ts'
import { getSteamPresence, getSteamGames, steamTitle } from '../lib/steam.ts'
import { getPsnPresence, getPsnGames } from '../lib/consoles.ts'
import { getXboxPresence, getXboxGames } from '../lib/xbox.ts'
import {
  unknownPresence,
  catalogKey,
  fallback,
  baseFilms,
  getStatuses,
  progressKey,
} from './catalog.ts'
import { nintendoHistory } from '../lib/nintendo-history.ts'
import { parsePage, parseRss, mergeMovies } from '../lib/movies.ts'
import { request } from '../lib/http.ts'
import { db } from './secure.ts'
import { epicFeed } from '../lib/epic.ts'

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
    result = { presence: unknownPresence, failed: true }
  }
  await put(catalogKey(p, 'live'), safeJSON(result))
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
    const old = await lookup(catalogKey(p, 'games'))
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
    const previous = await lookup(catalogKey(p, 'games'))
    const old: Game[] = previous ? JSON.parse(previous.value) : []
    const minutes = new Map(old.map((g) => [g.id, g.minutes]))
    data = (await getXboxGames(account)).map((g) => ({
      ...g,
      minutes: g.minutes ?? minutes.get(g.id),
    }))
  } else data = await getPsnGames(account)
  await put(catalogKey(p, 'games'), safeJSON(data))
}

const groups = { collect: '看过', do: '在看', wish: '想看' } as const

type List = keyof typeof groups

type Cursor = { list: List; next?: number; batch: Movie[] }

// Update one page per job. Keep the complete previous collection during pagination.
async function refreshMovies() {
  const id = scope().config.douban?.id
  if (!id || !/^[\w-]{1,80}$/.test(id)) return
  const key = catalogKey('douban', 'movies')
  const cursor = catalogKey('douban', 'cursor')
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
  const key = keyFor('presence-lease', platforms.map((p) => catalogKey(p, 'live')).join('/'))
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
  return catalogKey(p, p === 'douban' ? 'movies' : 'games')
}

// Stagger third-party calls. One collection per visit/tick, and no work for inactive users.
export async function refreshDue() {
  const cfg = scope().config
  const sources: Source[] = [...platforms, 'douban', 'epic']
  const active = sources.filter((p) => cfg[p] && (p !== 'switch' || cfg.switch?.secret))
  if (!active.length) return
  const keys = active.map(historyKey)
  const cursor = catalogKey('douban', 'cursor')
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
