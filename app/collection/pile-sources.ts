import type { Game } from '../../lib/types.ts'

// Preserve subtitles and edition numbers. Some Xbox history records have
// no image, but the same player may own the exact title on another store.
export function titleKey(name: string) {
  return name
    .replace(/[™®©]/g, '')
    .trim()
    .toLowerCase()
}

export function pileSources(games: Game[]) {
  const byTitle = new Map<string, string>()
  for (const game of games) {
    const src = game.cover || game.banner
    if (!src) continue
    for (const name of [game.name, game.originalName]) {
      if (name) byTitle.set(titleKey(name), src)
    }
  }
  return games.map((game) => game.cover || game.banner || byTitle.get(titleKey(game.name)))
}
