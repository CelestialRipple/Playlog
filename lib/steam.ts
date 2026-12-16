import type { Account } from './accounts.ts'
import { localSteam } from './steam-client.ts'
import { keyFor, sample } from './cache.ts'
import { facts, steamGame, steamPresence, type SteamApp, type StoreInfo } from './games.ts'
import { load } from 'cheerio'
import type { Extra, Game } from './types.ts'
import { request, mapCatalog } from './http.ts'
import { completionistIds } from './achievement-index.ts'

// The Steam store no longer returns these demos. Names checked against
// https://steamdb.info/app/1541780/ and https://steamdb.info/app/3035190/
const demos: Record<string, string> = {
  'steam-1541780': 'Resident Evil Village Gameplay Demo',
  'steam-3035190': 'KARMA: The Dark World Demo',
}
export function steamTitle(game: Game) {
  const name = demos[game.id]
  if (!name || !game.name.startsWith('Steam App ')) return game
  return { ...game, name, facts: { ...game.facts, 应用类型: '试玩版' } }
}

async function steam(account: Account, path: string, args: Record<string, string>, timeout?: number) {
  const url = new URL('https://api.steampowered.com/' + path + '/')
  url.search = new URLSearchParams(args).toString()
  const response = await request(url, { 'x-webapi-key': account.secret }, timeout)
  return (await response.json()).response
}

export async function getSteamPresence(account: Account) {
  const read = (timeout?: number) =>
    steam(account, 'ISteamUser/GetPlayerSummaries/v2', { steamids: account.id }, timeout)
  // Retry a transient read once before caching a failure. Respect rate limits,
  // rejected credentials and valid responses that contain no visible player.
  const data = await read().catch(async (error: unknown) => {
    const status = Number((error as { status?: number })?.status)
    const network = error instanceof TypeError || (error instanceof Error && error.name === 'TimeoutError')
    if (!(status >= 500 && status < 600) && !network) throw error
    await new Promise((resolve) => setTimeout(resolve, 250))
    return read(2000)
  })
  return steamPresence(data.players[0])
}

export async function getSteamCompletionist(account: Account) {
  const data = await steam(account, 'IPlayerService/GetProfileCustomization/v1', {
    steamid: account.id,
    include_inactive_customizations: 'false',
  })
  if (!Array.isArray(data?.customizations)) throw Error('Showcases unavailable')
  return completionistIds(data.customizations)
}

export async function info(appid: number, snapshot = false) {
  return sample<StoreInfo & Extra>(
    keyFor('store', String(appid)),
    7 * 86400,
    async () => {
      const r = await request(
        `https://store.steampowered.com/api/appdetails?appids=${appid}&l=schinese`,
        {},
        3800,
      )
      const item = (await r.json())[appid]?.data
      if (!item) throw new Error('No store entry')
      const list = (values?: { description: string }[]) => values?.map((v) => v.description).join(' · ')
      const os = Object.entries(item.platforms || {})
        .filter(([, yes]) => yes)
        .map(([name]) => name)
        .join(' · ')
      const plain = (value?: string) => (value ? load(value).text().trim() : undefined)
      return {
        name: item.name,
        header_image: item.header_image,
        type: item.type,
        summary: plain(item.short_description),
        facts: facts({
          类型: list(item.genres),
          发售日期: item.release_date?.date,
          开发商: item.developers?.join(' · '),
          发行商: item.publishers?.join(' · '),
          支持系统: os,
          手柄支持:
            item.controller_support === 'full'
              ? '完整'
              : item.controller_support === 'partial'
                ? '部分'
                : undefined,
          商店成就: item.achievements?.total,
          推荐数: item.recommendations?.total,
          Metacritic: item.metacritic?.score,
          'DLC 数量': item.dlc?.length,
          特性: list(item.categories),
          语言: plain(item.supported_languages)
            ?.replace(/\*[^*]*完全音频.*/, '')
            .replaceAll('*', ''),
        }),
      }
    },
    { snapshot },
  )
}

// Additional playtime proves the configured user has played the app, not who owns it.
// Merge cumulative counters by max; only the most recent play date is retained.
export function mergeSteam(owned: SteamApp[], recent: SteamApp[], local: SteamApp[]) {
  const ownedIds = new Set(owned.map((g) => g.appid))
  const records = new Map<number, SteamApp>(owned.map((g) => [g.appid, { ...g }]))
  for (const game of recent) {
    if (!game.playtime_forever) continue
    const g = records.get(game.appid)
    records.set(game.appid, {
      ...game,
      ...g,
      playtime_forever: Math.max(g?.playtime_forever || 0, game.playtime_forever),
      playtime_2weeks: game.playtime_2weeks ?? g?.playtime_2weeks,
      rtime_last_played: Math.max(g?.rtime_last_played || 0, game.rtime_last_played || 0) || undefined,
      source: ownedIds.has(game.appid) ? undefined : 'Steam 近期游玩',
    })
  }
  for (const client of local) {
    if (!client.playtime_forever || ['config', 'dlc', 'depot'].includes(client.appType || '')) continue
    const g = records.get(client.appid)
    const source = ownedIds.has(client.appid) ? undefined : g ? '近期游玩与本机客户端' : '本机客户端'
    records.set(client.appid, {
      ...g,
      appid: client.appid,
      name: g?.name || client.name,
      appType: client.appType,
      source,
      playtime_disconnected: g?.playtime_disconnected ?? client.playtime_disconnected,
      playtime_forever: Math.max(g?.playtime_forever || 0, client.playtime_forever),
      rtime_last_played: Math.max(g?.rtime_last_played || 0, client.rtime_last_played || 0) || undefined,
    })
  }
  return [...records.values()].sort((a, b) => (b.rtime_last_played || 0) - (a.rtime_last_played || 0))
}

export async function getSteamGames(account: Account) {
  const [data, recent, client] = await Promise.all([
    steam(account, 'IPlayerService/GetOwnedGames/v1', {
      steamid: account.id,
      include_appinfo: 'true',
      include_played_free_games: 'true',
      include_extended_appinfo: 'true',
      skip_unvetted_apps: 'false',
      language: 'schinese',
    }),
    steam(account, 'IPlayerService/GetRecentlyPlayedGames/v1', { steamid: account.id }).catch(
      () => undefined,
    ),
    localSteam(account.id).catch(() => []),
  ])
  if (!Array.isArray(data?.games) && data?.game_count !== 0) throw new Error('No library')
  const sorted = mergeSteam(data.games || [], recent?.games || [], client)
  const until = Date.now() + 5200
  const priority = new Set(sorted.slice(0, 8))
  return mapCatalog(sorted, async (g) =>
    steamGame(g, (await info(g.appid, (!!g.name && !priority.has(g)) || Date.now() > until)).value),
  )
}
