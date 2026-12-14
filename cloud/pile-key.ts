import { createHash } from 'node:crypto'
import type { Game } from '../lib/types.ts'

// A replacement cover or a removed title must invalidate the old print.
export function pileKey(game: Game) {
  const source = game.cover || game.banner || JSON.stringify([game.id, game.name])
  return createHash('sha256').update(source).digest('hex')
}
