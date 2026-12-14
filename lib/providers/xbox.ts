import {
  getXboxAchievements,
  getXboxGames,
  getXboxPresence,
  verifyXbox,
  xboxExtra,
} from '../xbox.ts'
import { xboxProgress } from '../games.ts'
import { InvalidConnection } from '../psn-input.ts'
import { sample, keyFor } from '../cache.ts'
import { accountKey } from '../identity.ts'
import { cacheSeconds } from '../sync-policy.ts'
import type { ProgressMap, Game } from '../types.ts'
import { tokenAccount, type GameProvider } from './contract.ts'

export function retainPlaytimes(games: Game[], previous: Game[]) {
  const minutes = new Map(previous.map((g) => [g.id, g.minutes]))
  return games.map((g) => ({ ...g, minutes: g.minutes ?? minutes.get(g.id) }))
}
export const xbox = {
  parse(id, secret) {
    const account = tokenAccount(id, secret)
    if (id && !/^\d{1,20}$/.test(id))
      throw new InvalidConnection('请输入数字 XUID，或留空使用本人账号。')
    return account
  },
  async verify(account) {
    await verifyXbox(account)
    return account
  },
  async getPresence(account) {
    return { presence: await getXboxPresence(account) }
  },
  async getHistory(account, { previous = [] }) {
    return { history: retainPlaytimes(await getXboxGames(account), previous) }
  },
  async getAchievements({ account, selected }) {
    const result: ProgressMap = {}
    const key = accountKey('xbox', account)
    const fallback = selected.some((g) => !g.progress || !g.progress.total)
      ? (
          await sample(keyFor('xbox-progress', key), cacheSeconds.achievements, async () =>
            xboxProgress(await getXboxAchievements(account)),
          )
        ).value
      : undefined
    for (const game of selected) {
      const other = fallback?.[game.id]
      const current = game.progress
      if (current)
        result[game.id] = {
          ...current,
          total: current.total ?? other?.total,
          score: current.score ?? other?.score,
          maxScore: current.maxScore ?? other?.maxScore,
          recent: other?.recent ?? current.recent,
        }
      else if (other) result[game.id] = other
    }

    return result
  },
  async getDetails({ account, game, titleId }) {
    if (!/^[0-9]+$/.test(titleId)) return {}
    const key = accountKey('xbox', account) + '-' + titleId
    const details = await sample(keyFor('xbox-detail', key), cacheSeconds.achievements, () =>
      xboxExtra(account, titleId, game.minutes),
    )
    const { total, ...extra } = details.value ?? {}
    const progress =
      game.progress && total && total >= game.progress.unlocked
        ? { ...game.progress, total: game.progress.total || total }
        : game.progress
    return { ...extra, progress }
  },
} satisfies GameProvider
