import {cacheSeconds} from './sync-policy.ts'
import { setTimeout as delay } from 'node:timers/promises'
import { keyFor, sample } from './cache.ts'
import { request, mapCatalog } from './http.ts'
import { mergeMovies, parsePage, parseRss } from './movies.ts'
import type { Activity, Movie } from './types.ts'
import { withPoster } from './posters.ts'

const actions = { collect: '看过', do: '在看', wish: '想看' } as const
const lists = Object.keys(actions) as List[]
type List = keyof typeof actions
type Page = ReturnType<typeof parsePage>
type Archive = {
  movies: Movie[]
  batch?: Movie[]
  next?: number
  total?: number
  head: string
  failedAt?: number
  started: number
}

async function page(id: string, list: List, start = 0) {
  const query = start ? '?start=' + start + '&sort=time&mode=grid&filter=all&type=all' : ''
  const response = await request('https://movie.douban.com/people/' + id + '/' + list + query, {}, 9000)
  const data = parsePage(await response.text(), actions[list])
  if (data.next != null && (!Number.isSafeInteger(data.next) || data.next <= start))
    throw new Error('Invalid next page')
  return data
}

function front(id: string, list: List, snapshot = false) {
  return sample(keyFor('douban-head-' + list, id), cacheSeconds.movieHistory, () => page(id, list), { snapshot })
}
function signature(first: Page) {
  return [first.total, ...first.movies.map((m) => m.id)].join('/')
}
export function advance(
  previous: Archive | undefined,
  first: Page,
  part: Page,
  offset: number,
): Archive {
  const items = offset ? previous?.batch || [] : []
  const batch = mergeMovies(items, part.movies)
  if (offset && batch.length === items.length) throw new Error('Repeated collection page')
  if (offset && part.total != null && first.total != null && part.total !== first.total)
    throw new Error('Collection changed')
  const started = offset && previous ? previous.started : Date.now()
  const total = first.total
  if (!part.next && total != null && offset + part.movies.length < total && batch.length < total * 0.9)
    throw new Error('Unexpected end')
  return {
    head: signature(first),
    started,
    total,
    next: part.next,
    batch: part.next ? batch : undefined,
    movies: part.next ? mergeMovies(batch, previous?.movies || []) : batch,
  }
}
const archiveKey = (id: string, list: List) => keyFor('douban-library-' + list, id)
function readArchive(id: string, list: List) {
  return sample<Archive>(
    archiveKey(id, list),
    0,
    async () => {
      throw new Error('Read only')
    },
    { snapshot: true },
  )
}
function needsUpdate(a: Archive | undefined, first: Page) {
  return !a || a.head !== signature(first) || !!a.next || a.started < Date.now() - 7 * 86400000
}

// Persist each page. Keep the old complete collection visible during a rebuild.
const runs = new Map<string, Promise<void>>()
export function syncDouban(id: string, log?: (message: string) => void) {
  const existing = runs.get(id)
  if (existing) return existing
  const run = sync(id, log).finally(() => runs.delete(id))
  runs.set(id, run)
  return run
}
async function sync(id: string, log?: (message: string) => void) {
  if (!/^[\w-]{1,80}$/.test(id)) return
  for (const list of lists) {
    const { value: first, stale } = await front(id, list)
    if (!first || stale) continue
    let current = (await readArchive(id, list)).value
    if (!needsUpdate(current, first) || (current?.failedAt && Date.now() - current.failedAt < 900000))
      continue
    let offset = current?.head === signature(first) ? current.next || 0 : 0
    do {
      if (offset) await delay(2600)
      const row = await sample<Archive>(archiveKey(id, list), 0, async (previous) => {
        try {
          const part = offset ? await page(id, list, offset) : first
          return advance(previous, first, part, offset)
        } catch {
          if (!previous) throw new Error('No collection')
          return { ...previous, failedAt: Date.now() }
        }
      })
      current = row.value
      if (!current || current.failedAt || row.stale) {
        log?.(actions[list] + ' 暂停，已保留数据')
        break
      }
      log?.(
        actions[list] + ' ' + (current.batch || current.movies).length + ' / ' + (first.total ?? '?'),
      )
      offset = current.next || 0
    } while (offset)
  }
}

export async function douban(id: string | undefined, snapshot: boolean): Promise<Activity['douban']> {
  if (!id || !/^[\w-]{1,80}$/.test(id))
    return { configured: false, movies: [], degraded: false, stale: false }
  let degraded = false,
    syncing = false,
    total = 0,
    updatedAt: number | undefined
  const groups = await Promise.all(
    lists.map(async (list) => {
      const [head, { value: a }] = await Promise.all([front(id, list, snapshot), readArchive(id, list)])
      if (list === 'collect') updatedAt = head.at
      const value = head.value
      if (!value || head.stale || a?.failedAt) degraded = true
      if (value && needsUpdate(a, value) && !a?.failedAt && value.next) syncing = true
      let items = value && !value.next ? value.movies : mergeMovies(value?.movies || [], a?.movies || [])
      if (list === 'collect' && !snapshot && head.stale) {
        const feed = await sample(keyFor('douban-feed', id), cacheSeconds.movieHistory, async () =>
          parseRss(
            await (
              await request('https://www.douban.com/feed/people/' + id + '/interests?cat=movie')
            ).text(),
          ),
        )
        items = mergeMovies(feed.value || [], items)
      }
      total += value?.total ?? a?.total ?? items.length
      if (value?.total != null && value.total !== items.length && !syncing) degraded = true
      return items
    }),
  )
  const movies = mergeMovies(...groups).map((m) => ({ ...m }))
  // Only look up recent posters here. Older covers are resolved when viewed.
  const top = movies.filter((m) => m.action !== '想看').slice(0, 6)
  if (process.env.TMDB_POSTERS !== 'off')
    await mapCatalog(top, async (m) => Object.assign(m, await withPoster({ ...m }, snapshot)))
  return {
    configured: true,
    movies,
    total,
    degraded,
    syncing,
    updatedAt,
    stale: !updatedAt && !movies.length,
  }
}
