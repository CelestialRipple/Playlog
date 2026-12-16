import 'server-only'
import { keyFor, sample } from './cache.ts'
import { request } from './http.ts'
import { livePlatforms, type LivePlatform, type Feed, type Game } from './types.ts'

type Reading = Pick<Feed, 'configured' | 'presence' | 'failed'>
type Listing = { type: string; name: string; id: number }
type Highlight = { microtrailer?: { type: string; filename: string }[] }

function title(name: string) {
  return name
    .replace(/[™®©]/gu, '')
    .normalize('NFKC')
    .replace(/\s+/gu, ' ')
    .trim()
}

// Keep edition names and sequel numbers. A search ranking isn't proof of identity.
export function exactApp(name: string, items: Listing[]) {
  const key = title(name).toLowerCase()
  const matches = items.filter(
    (item) =>
      item.type === 'app' &&
      typeof item.name === 'string' &&
      title(item.name).toLowerCase() === key,
  )
  return matches.length === 1 ? matches[0].id : undefined
}

export function moviePath(appid: number, highlights: Highlight[]) {
  for (const movie of highlights) {
    if (!Array.isArray(movie.microtrailer)) continue
    for (const file of movie.microtrailer) {
      if (file.type !== 'video/mp4' || typeof file.filename !== 'string') continue
      // Accept only a relative file belonging to this AppID, never a supplied origin or query.
      if (
        file.filename.startsWith(appid + '/') &&
        /^\d+\/\d+\/[a-f0-9]{40}\/\d+\/microtrailer\.mp4$/.test(file.filename)
      )
        return file.filename
    }
  }
}

async function lookup(game: Game) {
  const name = title(game.name)
  const language = /\p{Script=Hiragana}|\p{Script=Katakana}/u.test(name)
    ? 'japanese'
    : /\p{Script=Han}/u.test(name)
      ? 'schinese'
      : 'english'
  let appid: number | undefined
  if (game.platform === 'steam') {
    appid = Number(/^steam-([1-9]\d{0,9})$/.exec(game.id)?.[1])
  } else {
    if (name.length < 2 || name.length > 140) return null
    const query = new URLSearchParams({ term: name, l: language, cc: 'us' })
    const res = await request('https://store.steampowered.com/api/storesearch/?' + query, {}, 3000)
    appid = exactApp(name, (await res.json()).items ?? [])
  }
  if (!appid || !Number.isSafeInteger(appid) || appid < 1 || appid > 0xffffffff) return null
  const url = new URL('https://api.steampowered.com/IStoreBrowseService/GetItems/v1/')
  url.searchParams.set(
    'input_json',
    JSON.stringify({
      ids: [{ appid }],
      context: { language, country_code: 'US' },
      data_request: { include_trailers: true },
    }),
  )
  const res = await request(url, {}, 4000)
  const item = (await res.json()).response?.store_items?.[0]
  if (item?.appid !== appid || item.success !== 1 || item.type !== 0) return null
  if (game.platform !== 'steam' && title(item.name).toLowerCase() !== name.toLowerCase())
    return null
  return moviePath(appid, item.trailers?.highlights ?? []) ?? null
}

// Only the platform is client supplied. Derive the title from this profile's
// existing live snapshot, without triggering another login or presence refresh.
export async function liveTrailer(
  params: URLSearchParams,
  read: (platform: LivePlatform) => Promise<Reading | undefined>,
) {
  const platform = livePlatforms.find((p) => p === params.get('trailer'))
  if (!platform || params.size !== 1) return null
  const feed = await read(platform)
  const game = feed?.presence.current
  if (
    !feed?.configured ||
    feed.failed ||
    feed.presence.state !== 'playing' ||
    !game ||
    game.software ||
    game.platform !== platform
  )
    return null
  const key = keyFor('microtrailer-v2', JSON.stringify([platform, game.id, game.name]))
  const path = (await sample(key, 86400, () => lookup(game))).value
  return path
    ? { id: game.id, src: 'https://video.akamai.steamstatic.com/store_trailers/' + path }
    : null
}
