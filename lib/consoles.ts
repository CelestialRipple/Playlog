import {
  getBasicPresence,
  getUserPlayedGames,
  getUserTrophiesEarnedForTitle,
  getTitleTrophies,
  getUserTrophiesForSpecificTitle,
} from 'psn-api'
import type { Account } from './accounts.ts'
import { deadline } from './http.ts'
import { psnGames, psnPresence } from './games.ts'
import type { Badge, Game, Progress } from './types.ts'
import { authorize } from './psn-session.ts'

export async function getPsnPresence(account: Account) {
  return psnPresence(await deadline(getBasicPresence(await authorize(account), account.id), 5000))
}
export async function getPsnGames(account: Account, verifyOnly = false) {
  const session = await authorize(account)
  const seen = new Map<string, Game>()
  const limit = verifyOnly ? 1 : 100
  let offset = 0
  while (true) {
    const page = await deadline(getUserPlayedGames(session, account.id, { limit, offset }), 7500)
    const entries = psnGames(page)
    const before = seen.size
    for (const game of entries) if (!seen.has(game.id)) seen.set(game.id, game)
    const count = offset + entries.length
    if (verifyOnly || count >= page.totalItemCount) break
    const next = page.nextOffset > offset ? page.nextOffset : count
    if (!page.nextOffset && !page.totalItemCount && entries.length < limit) break
    if (before === seen.size || next <= offset) throw new Error('Incomplete PSN history')
    offset = next
  }
  return [...seen.values()]
}
export async function getPsnTrophies(account: Account, ids: string[]) {
  return deadline(
    getUserTrophiesForSpecificTitle(await authorize(account), account.id, { npTitleIds: ids.join(',') }),
    5500,
  )
}

export async function getPsnBadges(account: Account, info: Progress): Promise<Badge[]> {
  const session = await authorize(account)
  if (!info.setId || !info.service) return []
  const { setId, service } = info
  const options = { npServiceName: service, limit: 200, headerOverrides: { 'Accept-Language': 'zh-CN' } }
  const [names, earned] = await Promise.all([
    deadline(getTitleTrophies(session, setId, 'all', options), 6500),
    deadline(getUserTrophiesEarnedForTitle(session, account.id, setId, 'all', options), 6500),
  ])
  const unlocked = new Map(earned.trophies.map((t) => [t.trophyId, t]))
  return names.trophies.map((t) => {
    const state = unlocked.get(t.trophyId)
    const hidden = t.trophyHidden && !state?.earned
    return {
      name: hidden ? '隐藏奖杯' : t.trophyName || '奖杯 ' + t.trophyId,
      description: hidden ? undefined : t.trophyDetail,
      earned: Boolean(state?.earned),
      date: state?.earnedDateTime,
      grade: t.trophyType,
      rate: state?.trophyEarnedRate,
    }
  })
}
