import type { TrophyCounts, UserTrophiesBySpecificTitleResponse } from 'psn-api'
import { getPsnGames, getPsnPresence, getPsnTrophies, getPsnBadges } from '../consoles.ts'
import { authorize } from '../psn-session.ts'
import { InvalidConnection } from '../psn-input.ts'
import { sample, keyFor } from '../cache.ts'
import { accountKey } from '../identity.ts'
import { cacheSeconds } from '../sync-policy.ts'
import { mapCatalog } from '../http.ts'
import { isTrophyOnly } from '../achievement-index.ts'
import type { ProgressMap } from '../types.ts'
import { tokenAccount, type GameProvider } from './contract.ts'

export function psnProgress(data: UserTrophiesBySpecificTitleResponse) {
  const result: ProgressMap = {}
  const grades = ['platinum', 'gold', 'silver', 'bronze'] as const
  const sum = (counts: TrophyCounts) =>
    grades.reduce((total, grade) => total + (counts[grade] || 0), 0)
  for (const row of data.titles) {
    const title = row.trophyTitles?.find(
      (t) => !t.hiddenFlag && t.earnedTrophies && t.definedTrophies,
    )
    if (!title) continue
    const { platinum = 0, gold = 0, silver = 0, bronze = 0 } = title.earnedTrophies
    result['psn-' + row.npTitleId] = {
      unlocked: sum(title.earnedTrophies),
      total: sum(title.definedTrophies),
      trophies: { platinum, gold, silver, bronze },
      possible: {
        platinum: title.definedTrophies.platinum,
        gold: title.definedTrophies.gold,
        silver: title.definedTrophies.silver,
        bronze: title.definedTrophies.bronze,
      },
      percent: title.progress,
      lastEarned: title.lastUpdatedDateTime,
      setId: title.npCommunicationId,
      service: title.npServiceName,
      version: title.trophySetVersion,
      trophyPlatform: title.trophyTitlePlatform,
    }
  }
  return result
}

const getAchievements: NonNullable<GameProvider['getAchievements']> = async ({
  account,
  selected,
  history,
}) => {
  const result: ProgressMap = {}
  const allowed = new Set(selected.map((g) => g.id))
  const key = accountKey('psn', account)
  for (const item of selected)
    if (isTrophyOnly(item) && item.progress) result[item.id] = item.progress
  const playable = history.filter((g) => !isTrophyOnly(g))
  // Stable groups let detail requests, sorting and paging reuse the same responses.
  const groups: string[][] = []
  for (let start = 0; start < playable.length; start += 5) {
    const group = playable.slice(start, start + 5)
    if (group.some((g) => allowed.has(g.id))) groups.push(group.map((g) => g.id.slice(4)))
  }
  await mapCatalog(groups, async (group) => {
    const data = await sample(
      keyFor('psn-progress', key + '-' + group.join(',')),
      cacheSeconds.achievements,
      async () => psnProgress(await getPsnTrophies(account, group)),
    )
    for (const [id, value] of Object.entries(data.value || {}))
      if (allowed.has(id)) result[id] = value
  })

  return result
}
export const playstation = {
  parse(id, secret) {
    const account = tokenAccount(id || 'me', secret)
    if (id && id !== 'me' && !/^\d{1,20}$/.test(id))
      throw new InvalidConnection('请输入数字 Account ID，或留空使用本人账号。')
    return account
  },
  async verify(account) {
    const session = await authorize(account)
    try {
      await Promise.any([getPsnPresence(account), getPsnGames(account, true)])
    } catch {
      throw new InvalidConnection(
        'PSN 已授权，但无法读取在线状态和游戏记录。请检查网络与账户隐私设置，查询本人时将 Account ID 留空。',
      )
    }
    return { ...account, secret: session.refreshToken }
  },
  async getPresence(account) {
    return { presence: await getPsnPresence(account) }
  },
  async getHistory(account) {
    return { history: await getPsnGames(account) }
  },
  getAchievements,
  async getDetails(args) {
    const { account, game, titleId } = args
    const key = accountKey('psn', account) + '-' + titleId
    const progress = (await getAchievements(args))[game.id]
    if (!progress?.setId) return { progress }
    const data = await sample(
      keyFor('psn-detail', key + '-' + progress.setId),
      cacheSeconds.achievements,
      () => getPsnBadges(account, progress),
    )
    return { progress, badges: data.value }
  },
} satisfies GameProvider
