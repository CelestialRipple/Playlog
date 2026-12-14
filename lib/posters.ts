import { load } from 'cheerio'
import type { Movie } from './types.ts'
import { keyFor, sample } from './cache.ts'
import { request } from './http.ts'

// Verified TMDB poster paths for works with ambiguous search results.
// Only used for films in the account's public collection.
const posterBySubject: Readonly<Record<string, string>> = {
  'douban-1292220': 'ux1pNQKM3MP2mdOENEXf41UU08b.jpg', // Love Letter (1995)
  'douban-1308865': 'pWDtjs568ZfOTMbURQBYuT4Qxka.jpg', // Oldboy (2003)
  'douban-36808876': 'Aj0Uykxj0vhwVsyrRJka0aM3SP1.jpg', // The Odyssey (2026)
}

const posterRoot = 'https://image.tmdb.org/t/p/w500/'
const posterLifetime = 30 * 86400

// Read only previously matched posters, in one bounded query. Never perform
// new searches while serving activity or send arbitrary cache values to clients.
export async function firstReel(
  movies: Movie[],
  read: (keys: string[]) => Promise<Map<string, { value: string; updated: number }>>,
) {
  if (process.env.TMDB_POSTERS === 'off' || !movies.length) return movies
  const keys = movies.slice(0, 24).map((film) => [
    keyFor('poster', film.id),
    keyFor('poster-original', film.id),
  ])
  const records = await read(keys.flat())
  const result = movies.slice()
  const cutoff = Date.now() - posterLifetime * 1000
  for (const [index, pair] of keys.entries()) {
    const film = movies[index]
    if (!film.year || film.cover?.startsWith(posterRoot)) continue
    let path = posterBySubject[film.id]
    for (const key of pair) {
      if (path) break
      const row = records.get(key)
      if (row && row.updated > cutoff) path = /^"([a-zA-Z0-9]+\.jpg)"$/.exec(row.value)?.[1] ?? ''
    }
    if (path) result[index] = { ...film, posterPreview: posterRoot + path }
  }
  return result
}

// Match the work, never the user's mark date. Some regional releases differ by a year.
export function matchPoster(html: string, film: Movie) {
  if (!film.year) return null
  const $ = load(html)
  const matches = new Map<string, number>()
  for (const image of $('a[data-media-type="movie"] img, a[data-media-type="tv"] img')) {
    const link = $(image).closest('a')
    const href = link.attr('href')
    const file = $(image)
      .attr('src')
      ?.match(/\/([a-zA-Z0-9]+\.jpg)$/)?.[1]
    if (!file || !href) continue
    const label = $('a[data-media-type]')
      .filter((_, a) => $(a).attr('href') === href && !!$(a).text().trim())
      .first()
    const year = label
      .parent()
      .parent()
      .text()
      .match(/(\d{4})\s*年/)?.[1]
    const [name, original] = label.text().trim().split(' (')
    if (!year || (name !== film.name && name !== film.originalName)) continue
    const distance = Math.abs(Number(year) - Number(film.year))
    const exactOriginal =
      film.originalName && (name === film.originalName || original === film.originalName + ')')
    if (distance <= 1) matches.set(file, distance * 2 + (exactOriginal ? 0 : 1))
  }
  const best = [...matches].sort((a, b) => a[1] - b[1])
  if (!best.length || best[0][1] === best[1]?.[1]) return null
  return best[0][0]
}

export async function withPoster(film: Movie, snapshot: boolean): Promise<Movie> {
  if (!film.year || process.env.TMDB_POSTERS === 'off') return film
  const pinned = posterBySubject[film.id]
  if (pinned) return { ...film, cover: posterRoot + pinned }
  const lookup = (title: string, key: string) =>
    sample(
      key,
      posterLifetime,
      async () => {
        const query = new URLSearchParams({ language: 'zh-CN', query: title })
        const r = await request('https://www.themoviedb.org/search?' + query, {}, 3000)
        return matchPoster(await r.text(), film)
      },
      { snapshot },
    )
  let result = await lookup(film.name, keyFor('poster', film.id))
  // A translated title can match several works. Only retry a confirmed miss,
  // never double the traffic when the upstream is temporarily unavailable.
  if (
    result.value === null &&
    !result.stale &&
    film.originalName &&
    film.originalName !== film.name
  )
    result = await lookup(film.originalName, keyFor('poster-original', film.id))
  return result.value ? { ...film, cover: posterRoot + result.value } : film
}
