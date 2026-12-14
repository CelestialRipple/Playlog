import type { Game } from '../../lib/types.ts'
import { printHosts, printSource } from '../../lib/designer.ts'
import { siteOwner } from '../../lib/site-config.ts'
import { artwork } from './cover-sheet.ts'
import { pileSources } from './pile-sources.ts'

type Cover = { image: HTMLImageElement; tile?: number }
type Strip = { games: string[][]; src: string }
type Job = { id: string; src: string; indices: number[] }

// The game objects belong to one activity snapshot. A global game ID can
// refer to different artwork on another profile or after a library refresh.
const packed = new WeakMap<Game, Cover | null>()

function preview(url: URL) {
  if (url.hostname === 'store-images.s-microsoft.com' && !url.search) url.search = '?w=128&h=128'
  if (url.hostname === 'cdn1.epicgames.com' && !url.search) url.search = '?resize=1&w=128&h=160'
  if (url.hostname.endsWith('.steamstatic.com'))
    url.pathname = url.pathname.replace(/\/header\.jpg$/, '/capsule_184x69.jpg')
  return url.href
}

export function coverJobs(games: Game[], missing: Set<number>) {
  const groups = new Map<string, Job>()
  const sources = pileSources(games)
  for (const i of missing) {
    const game = games[i]
    const src = printSource({ cover: sources[i], banner: game.banner })?.href
    if (!src) continue
    const match = groups.get(src)
    if (match) match.indices.push(i)
    else groups.set(src, { id: game.id, src, indices: [i] })
  }
  const direct: Job[] = []
  const relay: Job[][] = []
  for (const job of groups.values()) {
    if (!printHosts.has(new URL(job.src).hostname)) direct.push(job)
    else {
      if (!relay.length || relay.at(-1)!.length === 6) relay.push([])
      relay.at(-1)!.push(job)
    }
  }
  return { direct, relay }
}

async function decode(src: string, signal: AbortSignal) {
  if (signal.aborted) return
  const img = new Image()
  img.referrerPolicy = 'no-referrer'
  img.crossOrigin = 'anonymous'
  const cancel = () => img.removeAttribute('src')
  signal.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, 9000)
  try {
    img.src = src
    await img.decode()
    if (!signal.aborted && img.naturalWidth) return img
  } catch {
    // An unavailable image leaves the printed name intact.
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

export async function loadPileArt(
  games: Game[],
  signal: AbortSignal,
  paint: (i: number, cover: Cover) => void,
  endpoint?: string,
) {
  if (signal.aborted) return
  const missing = new Set(games.map((_, i) => i))
  function apply(i: number, cover: Cover) {
    if (signal.aborted || !missing.delete(i)) return
    if (cover.tile != null) packed.set(games[i], cover)
    paint(i, cover)
  }
  games.forEach((game, i) => {
    const cached = packed.get(game)
    if (cached) apply(i, cached)
  })
  if (!missing.size || signal.aborted) return
  async function request<T>(url: string): Promise<T | undefined> {
    if (signal.aborted) return
    try {
      const res = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      })
      if (res.ok) return await res.json()
    } catch {
      // Strips are optional. An empty cache must work on a fresh deployment.
    }
  }
  if (endpoint) {
    const strips = games.every((g) => packed.has(g)) ? [] : await request<Strip[]>(endpoint)
    const indices = new Map(games.map((g, i) => [g.id, i]))
    await Promise.all(
      (strips ?? []).map(async ({ games: rows, src }) => {
        const image = await decode(src, signal)
        if (!image) return
        rows.forEach((ids, tile) => {
          for (const id of ids) {
            const i = indices.get(id)
            if (i != null) apply(i, { image, tile })
          }
        })
      }),
    )
    if (strips && !signal.aborted) for (const i of missing) packed.set(games[i], null)
  } else {
    const sheet = await artwork().catch(() => null)
    if (sheet) {
      for (const i of missing) {
        const tile = sheet.indices[games[i].id]
        if (tile != null) apply(i, { image: sheet.image, tile })
      }
    }
  }
  if (signal.aborted || !missing.size) return
  const { direct, relay } = coverJobs(games, missing)
  async function load(job: Job, src?: string) {
    if (!src) return
    const image = await decode(src, signal)
    if (image) for (const i of job.indices) apply(i, { image })
    return !!image
  }
  async function next() {
    while (direct.length && !signal.aborted) {
      const job = direct.shift()!
      const src = preview(new URL(job.src))
      if (!(await load(job, src)) && src !== job.src) await load(job, job.src)
      if (missing.has(job.indices[0])) {
        const banner = printSource({ cover: games[job.indices[0]].banner })
        if (banner && banner.href !== job.src && !printHosts.has(banner.hostname))
          await load(job, banner.href)
        if (missing.has(job.indices[0]) && /^steam-\d{1,16}$/.test(job.id)) {
          const path = endpoint?.replace(/\/pile$/, '/cover') ?? '/api/cover'
          const info = await request<{ cover?: string }>(path + '?id=' + job.id)
          const replacement = info && printSource(info)
          if (replacement && replacement.href !== job.src) await load(job, replacement.href)
        }
      }
    }
  }
  async function sameOrigin() {
    for (const batch of relay) {
      if (signal.aborted) return
      if (endpoint) {
        const query = new URLSearchParams(batch.map(({ id }) => ['game', id]))
        const sources = await request<(string | null)[]>(endpoint + '?' + query)
        await Promise.all(batch.map((job, i) => load(job, sources?.[i] ?? undefined)))
      } else {
        await Promise.all(
          batch.map((job) =>
            load(
              job,
              '/api/designer/cover?' + new URLSearchParams({ player: siteOwner, game: job.id }),
            ),
          ),
        )
      }
    }
  }
  await Promise.all([sameOrigin(), ...Array.from({ length: 5 }, next)])
}
