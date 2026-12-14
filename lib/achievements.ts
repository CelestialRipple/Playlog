import 'server-only'
import type { TrophyCounts, UserTrophiesBySpecificTitleResponse } from 'psn-api'
import { accounts, type Account } from './accounts.ts'
import { accountKey, getActivity } from './activity.ts'
import { sample, keyFor } from './cache.ts'
import { info } from './steam.ts'
import { xboxProgress } from './games.ts'
import { getPsnBadges, getPsnTrophies } from './consoles.ts'
import { xboxExtra, getXboxAchievements } from './xbox.ts'
import { request, mapCatalog } from './http.ts'
import type { Badge, Extra, Progress, ProgressMap } from './types.ts'
import { isTrophyOnly, withCompletionBadge } from './achievement-index.ts'

type SteamBadge = { achieved: number; name?: string; description?: string; unlocktime?: number }

export function steamProgress(items: SteamBadge[]): Progress | null {
  if (!items.length) return null
  const unlocked = items.filter((a) => a.achieved === 1)
  const recent = unlocked
    .filter((a) => a.name)
    .sort((a, b) => (b.unlocktime || 0) - (a.unlocktime || 0))
    .slice(0, 3)
    .map((a) => ({
      name: a.name!,
      date: a.unlocktime ? new Date(a.unlocktime * 1000).toISOString() : undefined,
    }))
  return { unlocked: unlocked.length, total: items.length, recent }
}

export async function readSteamBadges(account: Account, appid: string): Promise<Extra> {
  const params = new URLSearchParams({ appid, steamid: account.id, l: 'schinese' })
  const response = await request(
    'https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?' + params,
    { 'x-webapi-key': account.secret },
    3800,
  )
  const stats = (await response.json()).playerstats
  if (!stats?.success || !Array.isArray(stats.achievements)) {
    if (/private|not public/i.test(stats?.error ?? ''))
      throw Object.assign(Error('Restricted'), { status: 403 })
    if (/no stats|no achievements/i.test(stats?.error ?? '')) return {}
    throw Error('Invalid response')
  }
  const items: SteamBadge[] = stats.achievements
  const badges: Badge[] = items.map((a) => ({
    earned: a.achieved === 1,
    name: a.name || '隐藏成就',
    description: a.description,
    date: a.unlocktime ? new Date(a.unlocktime * 1000).toISOString() : undefined,
  }))
  const progress = steamProgress(items)
  return { progress: progress ? withCompletionBadge(progress, badges) : undefined, badges }
}

async function getSteamProgress(account: Account, appid: string) {
  const data = await sample<Extra>(
    keyFor('steam-badges', accountKey('steam', account) + '-' + appid),
    1800,
    () => readSteamBadges(account, appid),
  )
  // Apply to both cached and new detail records without another provider call.
  const extra = data.value
  if (!extra?.progress) return data
  const progress = withCompletionBadge(extra.progress, extra.badges)
  return { ...data, value: { ...extra, progress } }
}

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

export { xboxProgress }

// Filter against the configured account's library before any provider call.
export async function achievements(
  requested?: string[],
  config?: Awaited<ReturnType<typeof accounts>>,
): Promise<ProgressMap> {
  const settings = config ?? (await accounts())
  const { feeds } = await getActivity(true, settings)
  const result: ProgressMap = {}
  const wanted = requested && new Set(requested)
  await Promise.all(
    feeds.map(async (feed) => {
      const platform = feed.platform
      const account = settings[platform]
      if (!account || !feed.history.length || platform === 'switch') return
      const selected = wanted
        ? feed.history.filter((g) => wanted.has(g.id))
        : feed.history.slice(0, 24)
      if (!selected.length) return
      if (platform === 'epic') {
        for (const item of selected) if (item.progress) result[item.id] = item.progress
        return
      }
      const allowed = new Set(selected.map((g) => g.id))
      const key = accountKey(platform, account)
      if (platform === 'steam') {
        await mapCatalog(
          selected.filter((g) => !g.unplayed && /^steam-[0-9]+$/.test(g.id)),
          async (g) => {
            const response = await getSteamProgress(account, g.id.slice(6))
            if (response.value?.progress) result[g.id] = response.value.progress
          },
        )
        return
      }
      if (platform === 'psn') {
        for (const item of selected)
          if (isTrophyOnly(item) && item.progress) result[item.id] = item.progress
        const playable = feed.history.filter((g) => !isTrophyOnly(g))
        // Stable groups let detail requests, sorting and paging reuse the same responses.
        const groups: string[][] = []
        for (let start = 0; start < playable.length; start += 5) {
          const group = playable.slice(start, start + 5)
          if (group.some((g) => allowed.has(g.id))) groups.push(group.map((g) => g.id.slice(4)))
        }
        await mapCatalog(groups, async (group) => {
          const data = await sample(
            keyFor('psn-progress', key + '-' + group.join(',')),
            1800,
            async () => psnProgress(await getPsnTrophies(account, group)),
          )
          for (const [id, value] of Object.entries(data.value || {}))
            if (allowed.has(id)) result[id] = value
        })
      } else {
        const fallback = selected.some((g) => !g.progress || !g.progress.total)
          ? (
              await sample(keyFor('xbox-progress', key), 1800, async () =>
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
      }
    }),
  )
  return result
}

export async function gameDetails(id: string): Promise<Extra | undefined> {
  const config = await accounts()
  const { feeds } = await getActivity(true, config)
  const game = feeds.flatMap((f) => f.history).find((g) => g.id === id)
  if (!game) return
  if (game.platform === 'epic') return { progress: game.progress }
  const account = config[game.platform]
  if (!account) return
  const titleId = id.slice(game.platform.length + 1)
  const key = accountKey(game.platform, account) + '-' + titleId
  if (game.platform === 'steam' && /^[0-9]+$/.test(titleId)) {
    const [store, data] = await Promise.all([
      info(Number(titleId)),
      getSteamProgress(account, titleId),
    ])
    return {
      name: store.value?.name,
      summary: store.value?.summary,
      facts: store.value?.facts,
      ...data.value,
    }
  }
  if (game.platform === 'xbox' && /^[0-9]+$/.test(titleId)) {
    const details = await sample(keyFor('xbox-detail', key), 1800, () =>
      xboxExtra(account, titleId, game.minutes),
    )
    const { total, ...extra } = details.value ?? {}
    const progress =
      game.progress && total && total >= game.progress.unlocked
        ? { ...game.progress, total: game.progress.total || total }
        : game.progress
    return { ...extra, progress }
  }
  if (game.platform === 'psn') {
    const progress = (await achievements([id], config))[id]
    if (!progress?.setId) return { progress }
    const data = await sample(keyFor('psn-detail', key + '-' + progress.setId), 1800, () =>
      getPsnBadges(account, progress),
    )
    return { progress, badges: data.value }
  }
  return {}
}
