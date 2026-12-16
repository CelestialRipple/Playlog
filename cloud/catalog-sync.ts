import {
  type LivePlatform,
  type Game,
  type Movie,
  livePlatforms as platforms,
  hasPresence,
  catalogPlatforms,
  supportsScan,
  type Source,
} from '../lib/types.ts'
import { scope, put, safeJSON, lookup, storageKey, keyFor, rows } from './runtime.ts'
import { type LiveRecord, presenceTTL } from './status.ts'
import { providers } from '../lib/providers/registry.ts'
import { historyInterval, syncMs } from '../lib/sync-policy.ts'
import {
  unknownPresence,
  catalogKey,
  fallback,
  baseFilms,
  getStatuses,
  type LiveSnapshot,
  progressKey,
} from './catalog.ts'
import { parsePage, parseRss, mergeMovies } from '../lib/movies.ts'
import { request } from '../lib/http.ts'
import { db } from './secure.ts'

async function refreshPresence(p: LivePlatform) {
  const account = scope().config[p]
  if (!account) return
  let result: LiveRecord
  try {
    result = await providers[p].getPresence(account)
  } catch {
    result = { presence: unknownPresence, failed: true }
  }
  await put(catalogKey(p, 'live'), safeJSON(result))
}

async function refreshLibrary(p: LivePlatform, force = false) {
  const account = scope().config[p]
  const provider = providers[p]
  if (!account || provider.canSync?.(account) === false) return
  const key = catalogKey(p, 'games')
  const old = await lookup(key)
  const previous: Game[] = old ? JSON.parse(old.value) : fallback(p).history
  const result = await provider.getHistory(account, { previous, force })
  if (result.stale || result.failed) throw Error('No library')
  await put(key, safeJSON(result.history))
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
  return a && providers[p].canPoll?.(a) !== false
}

function needsRefresh(feeds: LiveSnapshot) {
  const expiresBefore = Date.now() - presenceTTL
  return feeds.some((f) => enabled(f.platform) && (!f.checkedAt || f.checkedAt <= expiresBefore))
}

export async function ensureLive() {
  let current = await getStatuses()
  if (!needsRefresh(current)) return current
  const key = keyFor('presence-lease', platforms.map((p) => catalogKey(p, 'live')).join('/'))
  if (await claim(key, presenceTTL)) {
    await Promise.all(
      current.filter((f) => enabled(f.platform)).map((f) => refreshPresence(f.platform)),
    )
    return getStatuses()
  }
  // Another visitor owns this poll. Providers publish independently, so a single
  // fixed sleep can leave the slower platforms expired. Only re-read local rows.
  for (const delay of [250, 500, 1000, 2000, 4000]) {
    await new Promise((r) => setTimeout(r, delay))
    current = await getStatuses()
    if (!needsRefresh(current)) break
  }
  return current
}

export async function refreshHistory(source: Source, force = false) {
  if (source === 'douban') return refreshMovies()
  if (hasPresence(source)) return refreshLibrary(source, force)
  const account = scope().config[source]
  if (!account) return
  const result = await providers[source].getHistory(account, { force })
  if (result.failed || result.stale) throw Error('History unavailable')
}

function historyKey(p: Source) {
  if (p !== 'douban' && !hasPresence(p)) return providers[p].historyKey(scope().config[p]!)
  return catalogKey(p, p === 'douban' ? 'movies' : 'games')
}

// Stagger third-party calls. One collection per visit/tick, and no work for inactive users.
export async function refreshDue() {
  const cfg = scope().config
  const sources: Source[] = [...platforms, 'douban', ...catalogPlatforms]
  const active = sources.filter(
    (p) => cfg[p] && (p === 'douban' || providers[p].canSync?.(cfg[p]) !== false),
  )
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
      const wait = historyInterval(source, !!paging)
      return {
        source,
        k: keys[i],
        updated,
        wait,
        attempt: records.get('poll-' + keys[i])?.updated || 0,
      }
    })
    .filter(
      (item) => Date.now() - item.updated >= item.wait && Date.now() - item.attempt >= syncMs.retry,
    )
    .sort((a, b) => Math.max(a.updated, a.attempt) - Math.max(b.updated, b.attempt))
  for (const { source, k } of due) {
    if (await claim('poll-' + k, syncMs.retry)) {
      await refreshHistory(source)
      return
    }
  }
}

export async function syncProgress(run: () => Promise<void>, catchUp: () => Promise<void>) {
  if (!platforms.some((p) => supportsScan(p) && scope().config[p])) return
  const key = 'scan-v3-' + progressKey()
  const last = await lookup(key)
  if (!last || last.updated < Date.now() - syncMs.history) {
    if (await claim(key, syncMs.history)) await run()
  } else if (last.updated < Date.now() - syncMs.retry) await catchUp()
}
