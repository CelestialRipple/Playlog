import type { Account } from '../accounts.ts'
import { getSteamGames, getSteamPresence, info, steamTitle } from '../steam.ts'
import { sample, keyFor } from '../cache.ts'
import { accountKey } from '../identity.ts'
import { cacheSeconds } from '../sync-policy.ts'
import { request, mapCatalog } from '../http.ts'
import { withCompletionBadge } from '../achievement-index.ts'
import { InvalidConnection } from '../psn-input.ts'
import type { Badge, Extra, Progress, ProgressMap, Game } from '../types.ts'
import { tokenAccount, type GameProvider } from './contract.ts'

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
    cacheSeconds.achievements,
    () => readSteamBadges(account, appid),
  )
  // Apply to both cached and new detail records without another provider call.
  const extra = data.value
  if (!extra?.progress) return data
  const progress = withCompletionBadge(extra.progress, extra.badges)
  return { ...data, value: { ...extra, progress } }
}

export function mergeSteamMetadata(games: Game[], previous: Game[]) {
  const index = new Map(previous.map((g) => [g.id, g]))
  return games.map((game) => {
    const prior = index.get(game.id)
    const title = steamTitle(game)
    return prior
      ? {
          ...title,
          name: title.name.startsWith('Steam App ') ? prior.name : title.name,
          facts: { ...prior.facts, ...title.facts },
          software: title.software ?? prior.software,
        }
      : title
  })
}
export const steam = {
  parse(input, secret) {
    const id =
      input.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d{17})(?:[/?#].*)?$/i)?.[1] || input
    const account = tokenAccount(id, secret)
    if (!/^\d{17}$/.test(id) || !/^[a-f0-9]{32}$/i.test(secret))
      throw new InvalidConnection('请检查 17 位 SteamID 和 32 位 Web API Key。')
    return account
  },
  async verify(account) {
    await getSteamPresence(account)
    return account
  },
  present(feed) {
    return { ...feed, history: feed.history.map(steamTitle) }
  },
  async getPresence(account) {
    return { presence: await getSteamPresence(account) }
  },
  async getHistory(account, { previous = [] }) {
    return { history: mergeSteamMetadata(await getSteamGames(account), previous) }
  },
  async getAchievements({ account, selected }) {
    const result: ProgressMap = {}
    await mapCatalog(
      selected.filter((g) => !g.unplayed && /^steam-[0-9]+$/.test(g.id)),
      async (g) => {
        const response = await getSteamProgress(account, g.id.slice(6))
        if (response.value?.progress) result[g.id] = response.value.progress
      },
    )

    return result
  },
  async getDetails({ account, titleId }) {
    if (!/^[0-9]+$/.test(titleId)) return {}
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
  },
} satisfies GameProvider
