import { indexGames } from './analysis.ts'
import { featured, type CardProfile } from './gamecard.ts'
import { distinctTitles, displayTitle, recentGames, type Feed, type Game } from './types.ts'

// Only these CDNs need a same-origin copy for Canvas. The client supplies a game
// ID, never a remote URL. Resolve it against the same player's saved library.
export const printHosts = new Set([
  'image.api.playstation.com',
  'atum-img-lp1.cdn.nintendo.net',
  'nxapi-presence.fancy.org.uk',
])
export function printSource(game: Pick<Game, 'cover' | 'banner'>) {
  for (const src of [game.cover, game.banner]) {
    if (!src || !URL.canParse(src)) continue
    const url = new URL(src)
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.port ||
      [...url.searchParams.keys()].some((k) => /key|token|auth|secret|sig/i.test(k))
    )
      continue
    return url
  }
}

export function designerData(uid: string, signedIn: boolean, profile: CardProfile, feeds: Feed[]) {
  const entries = recentGames(feeds).filter((g) => !g.software)
  // Keep every original ID for saved drafts. Annual picks use the same
  // merged Switch titles and dated play records as the year in review.
  const years = new Map<string, string[]>()
  for (const { game, played, dates } of indexGames(entries).records) {
    if (played && dates.length) years.set(game.id, [...new Set(dates.map((d) => d.slice(0, 4)))])
  }
  const selected = distinctTitles([
    ...featured(profile, entries),
    ...entries.filter((g) => !g.unplayed),
    ...entries,
  ]).slice(0, 3)
  return {
    uid,
    signedIn,
    name: profile.name,
    bio: profile.bio,
    ids: profile.ids,
    picks: selected.map((g) => g.id),
    games: entries.map((g) => libraryGame(g, years.get(g.id))),
  }
}
export function libraryGame(g: Game, years?: string[]) {
  const url = printSource(g)
  const title = displayTitle(g)
  return {
    id: g.id,
    platform: g.platform,
    title,
    years,
    device: g.device,
    alias: [g.name, g.originalName].filter((n) => n && n !== title).join(' '),
    cover: url?.href,
    relay: !!url && printHosts.has(url.hostname),
  }
}
export type PlayerLibrary = ReturnType<typeof designerData>
export type LibraryGame = PlayerLibrary['games'][number]

export async function printCover(feeds: Feed[], id: string) {
  const game = recentGames(feeds).find((g) => !g.software && g.id === id)
  return fetchPrintCover(game && printSource(game))
}

export async function fetchPrintCover(url?: URL, small = false) {
  const missing = () =>
    new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (!url || url.protocol !== 'https:' || url.port || !printHosts.has(url.hostname))
    return missing()
  if (small && url.hostname === 'image.api.playstation.com' && !url.search)
    url.search = '?w=128&h=128'
  try {
    const res = await fetch(url.href, {
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.timeout(9000),
    })
    const type = res.headers.get('content-type')?.split(';')[0] || ''
    const max = (small ? 2 : 6) * 1024 * 1024
    if (
      !res.ok ||
      !/^image\/(jpeg|png|webp|avif)$/i.test(type) ||
      Number(res.headers.get('content-length')) > max ||
      !res.body
    )
      return missing()
    const reader = res.body.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > max) {
        await reader.cancel()
        return missing()
      }
      chunks.push(value)
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.length
    }
    return new Response(bytes, {
      headers: {
        'Content-Type': type,
        'Cache-Control': 'private, no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch {
    return missing()
  }
}
