import { Buffer } from 'node:buffer'
import { pileKey } from './pile-key.ts'
import { fetchPrintCover, printSource } from '../lib/designer.ts'
import { recentGames } from '../lib/types.ts'
import { getActivity } from './catalog.ts'
import { lookup, rows } from './runtime.ts'

type Strip = { keys: string[]; image: string }

// Optional precomputed WebP strips live in the player's own shelf. Never
// serve a strip containing even one image no longer in the current library.
export async function pileStrips() {
  const count = Number((await lookup('pile-v1'))?.value)
  if (!Number.isInteger(count) || count < 1 || count > 256) return []
  const games = recentGames((await getActivity()).feeds)
  const ids = new Map<string, string[]>()
  for (const game of games) {
    const key = pileKey(game)
    const list = ids.get(key) ?? []
    list.push(game.id)
    ids.set(key, list)
  }
  const strips = []
  for (let start = 0; start < count; start += 32) {
    const pages = await rows(
      Array.from({ length: Math.min(32, count - start) }, (_, i) => 'pile-v1-' + (start + i)),
    )
    for (const row of pages.values()) {
      const { keys, image }: Strip = JSON.parse(row.value)
      if (keys.every((k) => ids.has(k)))
        strips.push({ games: keys.map((k) => ids.get(k)), src: 'data:image/webp;base64,' + image })
    }
  }
  return strips
}

// Nintendo and PlayStation images cannot be uploaded directly to WebGL.
// Resolve a bounded batch of IDs against the authorized snapshot, never a URL
// supplied by the caller. Other stores are loaded directly by the browser.
export async function pileCovers(ids: string[]) {
  const games = recentGames((await getActivity()).feeds)
  return Promise.all(
    ids.map(async (id) => {
      const game = games.find((g) => g.id === id)
      const res = await fetchPrintCover(game && printSource(game), true)
      if (!res.ok) return null
      const data = Buffer.from(await res.arrayBuffer()).toString('base64')
      return 'data:' + res.headers.get('Content-Type') + ';base64,' + data
    }),
  )
}
