import type { BasicPresenceResponse, UserPlayedGamesResponse } from 'psn-api'
import { newest, type Game, type Presence, type Progress, type ProgressMap } from './types.ts'

export function https(value?: string) {
  if (!value) return
  try {
    const u = new URL(value.startsWith('//') ? 'https:' + value : value)
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href
  } catch {
    return
  }
}

function date(value?: string) {
  if (value && Number.isFinite(Date.parse(value))) return new Date(value).toISOString()
}

export function facts(fields: Record<string, unknown>) {
  const result: Record<string, string> = {}
  for (const [name, value] of Object.entries(fields)) {
    if (typeof value === 'boolean') result[name] = value ? '是' : '否'
    else if (typeof value === 'number' && Number.isFinite(value)) result[name] = String(value)
    else if (typeof value === 'string' && value.trim()) result[name] = value.trim()
  }
  return result
}

export interface SteamApp {
  appType?: string
  source?: string
  has_workshop?: boolean
  has_market?: boolean
  has_dlc?: boolean
  playtime_windows_forever?: number
  playtime_mac_forever?: number
  playtime_linux_forever?: number
  playtime_deck_forever?: number
  playtime_disconnected?: number
  has_community_visible_stats?: boolean
  has_leaderboards?: boolean
  appid: number
  name?: string
  playtime_forever?: number
  playtime_2weeks?: number
  rtime_last_played?: number
}
export type StoreInfo = {
  name?: string
  header_image?: string
  type?: string
  facts?: Record<string, string>
}

export function steamGame(item: SteamApp, info?: StoreInfo): Game {
  const { appid, name } = item
  return {
    id: 'steam-' + appid,
    platform: 'steam',
    kind: 'game',
    name: info?.name || name || 'Steam App ' + appid,
    source: item.source,
    originalName: name && name !== info?.name ? name : undefined,
    minutes: item.playtime_forever,
    recentMinutes: item.playtime_2weeks,
    software:
      ['application', 'tool', 'software', 'video', 'music'].includes(item.appType || '') ||
      info?.type === 'application' ||
      info?.type === 'software' ||
      info?.facts?.['类型']?.split(' · ').includes('实用工具') === true,
    unplayed: item.playtime_forever === 0 && !item.rtime_last_played,
    devices: Object.fromEntries(
      Object.entries({
        Windows: item.playtime_windows_forever,
        macOS: item.playtime_mac_forever,
        Linux: item.playtime_linux_forever,
        'Steam Deck': item.playtime_deck_forever,
        离线游玩: item.playtime_disconnected,
      }).filter((pair): pair is [string, number] => Number(pair[1]) > 0),
    ),
    facts: facts({
      'App ID': appid,
      记录来源: item.source || 'Steam 游戏库',
      应用类型: item.appType,
      创意工坊: item.has_workshop,
      社区市场: item.has_market,
      '可用 DLC': item.has_dlc,
      社区统计: item.has_community_visible_stats,
      排行榜: item.has_leaderboards,
    }),
    date: item.rtime_last_played ? new Date(item.rtime_last_played * 1000).toISOString() : undefined,
    cover:
      https(info?.header_image) ||
      `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`,
    url: `https://store.steampowered.com/app/${appid}/`,
  }
}

export function steamPresence(player?: {
  personastate?: number
  gameid?: string
  gameextrainfo?: string
}): Presence {
  if (player?.gameid && /^\d+$/.test(player.gameid)) {
    return {
      state: 'playing',
      current: steamGame({ appid: Number(player.gameid), name: player.gameextrainfo }),
    }
  }
  const code = player?.personastate
  if (code === undefined) throw new Error('Missing player')
  if (code === 0) return { state: 'offline' }
  return { state: [3, 4].includes(code) ? 'away' : 'online' }
}

export interface SwitchPayload {
  friend?: {
    presence?: {
      state?: string
      platform?: number
      game?: {
        name?: string
        imageUri?: string
        shopUri?: string
        totalPlayTime?: number
        firstPlayedAt?: number
        sysDescription?: string
      }
    }
  }
  title?: { id?: string; name?: string; url?: string; image_url?: string }
}

export function switchPresence(payload: SwitchPayload, now: number): Presence {
  const p = payload.friend?.presence
  if (!p?.state) throw new Error('Missing presence')
  const state = p.state.toUpperCase()
  if (state === 'OFFLINE') return { state: 'offline' }
  if (state === 'INACTIVE') return { state: 'online' }
  if (state !== 'ONLINE' && state !== 'PLAYING') return { state: 'unknown' }
  const game = p.game
  const name = payload.title?.name || game?.name
  if (!name) return { state: 'online' }
  return {
    state: 'playing',
    current: {
      id: 'switch-' + name,
      name,
      platform: 'switch',
      kind: 'game',
      device: p.platform === 2 ? 'Switch 2' : 'Switch',
      minutes: game?.totalPlayTime,
      firstDate:
        game?.firstPlayedAt && game.firstPlayedAt > 0
          ? new Date(game.firstPlayedAt * 1000).toISOString()
          : undefined,
      facts: facts({ 'Title ID': payload.title?.id }),
      date: new Date(now).toISOString(),
      cover: https(payload.title?.image_url || game?.imageUri),
      url: https(game?.shopUri || payload.title?.url),
    },
  }
}

export function observeSwitch(previous: Game[], current?: Game) {
  if (!current) return previous
  const last = previous.find((g) => g.id === current.id)
  const observed = {
    ...current,
    firstDate: current.firstDate || last?.firstDate,
    minutes: current.minutes ?? last?.minutes,
    facts: {
      ...last?.facts,
      ...current.facts,
      首次观测: last?.facts?.['首次观测'] || (last?.date || current.date || '').slice(0, 10),
    },
  }
  return [observed, ...previous.filter((g) => g.id !== current.id)]
}

export function durationMinutes(duration?: string) {
  const m = duration?.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/)
  if (!m || !m.slice(1).some(Boolean)) return
  return (+m[1] || 0) * 1440 + (+m[2] || 0) * 60 + (+m[3] || 0) + Math.floor((+m[4] || 0) / 60)
}

const psnServices: Record<string, string> = {
  ps_plus: 'PlayStation Plus',
  'none(purchased)': '已购买',
  none_purchased: '已购买',
  ea_access: 'EA Play',
  other: '其他',
  none: '未注明',
}
const psnCategories: Record<string, string> = {
  ps5_native_game: 'PS5 游戏',
  ps4_game: 'PS4 游戏',
  pspc_game: 'PlayStation PC 游戏',
  ps5_web_based_media_app: 'PS5 媒体应用',
  ps5_native_media_app: 'PS5 媒体应用',
  ps4_nongame_mini_app: 'PS4 小工具',
  unknown: '未分类',
}
export function psnGames(response: UserPlayedGamesResponse) {
  return response.titles.map(
    (t): Game => ({
      id: 'psn-' + t.titleId,
      platform: 'psn',
      kind: 'game',
      name: t.localizedName || t.name,
      originalName: t.name,
      date: date(t.lastPlayedDateTime),
      firstDate: date(t.firstPlayedDateTime),
      minutes: durationMinutes(t.playDuration),
      seconds: t.playDuration
        ? Math.floor(Number(t.playDuration.match(/([0-9.]+)S$/)?.[1] || 0))
        : undefined,
      playCount: t.playCount,
      software: /media_app|nongame|non_game/.test(t.category),
      facts: facts({
        'Title ID': t.titleId,
        授权类型: psnServices[t.service] || t.service,
        条目类型: psnCategories[t.category] || t.category,
        'Concept ID': t.concept?.id,
        概念名称: t.concept?.name !== t.name ? t.concept?.name : undefined,
        关联版本: t.concept?.titleIds?.filter((id) => id !== t.titleId).join(' · '),
      }),
      url: t.concept?.id ? 'https://store.playstation.com/concept/' + t.concept.id : undefined,
      banner: https(
        t.concept?.media?.images?.find((i) => /MASTER|HERO|SIXTEEN_BY_NINE|BANNER/.test(i.type))?.url ||
          t.media?.screenshotUrl,
      ),
      cover: https(t.localizedImageUrl || t.imageUrl),
      device: t.category?.startsWith('ps5_')
        ? 'PS5'
        : t.category?.startsWith('ps4_')
          ? 'PS4'
          : t.category === 'pspc_game'
            ? 'PC'
            : 'PSN',
    }),
  )
}

export function psnPresence({ basicPresence: p }: BasicPresenceResponse): Presence {
  const state = p.primaryPlatformInfo?.onlineStatus || p.onlineStatus
  if (state === 'offline') return { state }
  if (state !== 'online') return { state: 'unknown' }
  const t = p.gameTitleInfoList?.[0]
  if (!t?.titleName) return { state }
  return {
    state: 'playing',
    current: {
      id: 'psn-' + t.npTitleId,
      name: t.titleName,
      platform: 'psn',
      kind: 'game',
      device: t.launchPlatform,
      cover: https(t.conceptIconUrl || t.npTitleIconUrl),
    },
  }
}

type XboxStats = {
  baseGameCount?: number
  baseGameCompleted?: number
  isMythic?: boolean
  currentAchievements?: number
  achievementsUnlocked?: number
  totalAchievements?: number
  currentGamerscore?: number
  currentGamerScore?: number
  gamerscoreUnlocked?: number
  totalGamerscore?: number
  totalGamerScore?: number
  maxGamerscore?: number
  progressPercentage?: number
}
type XboxAwardTitle = XboxStats & {
  titleId?: string | number
  achievement?: XboxStats
  achievements?: { isUnlocked?: boolean; name?: string; timeUnlocked?: string }[]
}
function xboxSummary(t: XboxAwardTitle): Progress | undefined {
  const stats = t.achievement || t
  const badges = t.achievements?.filter((b) => b.isUnlocked)
  const unlocked = stats.currentAchievements ?? stats.achievementsUnlocked ?? badges?.length
  if (unlocked == null || !Number.isInteger(unlocked)) return
  return {
    unlocked,
    total: stats.totalAchievements || undefined,
    score: stats.currentGamerscore ?? stats.currentGamerScore ?? stats.gamerscoreUnlocked,
    maxScore: stats.totalGamerscore || stats.totalGamerScore || stats.maxGamerscore || undefined,
    percent: stats.progressPercentage,
    recent: badges
      ?.filter((x) => x.name)
      .map((x) => ({ name: x.name!, date: date(x.timeUnlocked) }))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .slice(0, 3),
  }
}
export function xboxProgress(data: { titles: XboxAwardTitle[] }) {
  const result: ProgressMap = {}
  for (const t of data.titles) {
    const summary = xboxSummary(t)
    if (t.titleId && summary) result['xbox-' + t.titleId] = summary
  }
  return result
}
type XboxTitle = XboxAwardTitle & {
  devices?: string[]
  productId?: string
  modernTitleId?: string
  gamePass?: { isGamePass?: boolean }
  isStreamable?: boolean
  xboxLiveTier?: string
  minutesPlayed?: number
  stats?: { minutesPlayed?: number }
  shortDescription?: string
  genres?: string[]
  id?: number | string
  name: string
  type?: string
  state?: string
  placement?: string
  displayImage?: string
  image?: string
  titleHistory?: {
    lastTimePlayed?: string
    minutesPlayed?: number
    firstTimePlayed?: string
    visible?: boolean
  }
  lastTimePlayed?: string
  lastUnlock?: string
}

function xboxGame(t: XboxTitle): Game {
  return {
    id: 'xbox-' + (t.titleId ?? t.id ?? t.name),
    platform: 'xbox',
    kind: 'game',
    name: t.name,
    date: date(t.titleHistory?.lastTimePlayed || t.lastTimePlayed),
    firstDate: date(t.titleHistory?.firstTimePlayed),
    minutes: t.titleHistory?.minutesPlayed ?? t.minutesPlayed ?? t.stats?.minutesPlayed,
    cover: https(
      (t.displayImage || t.image)?.replace(
        /^http:\/\/(store-images\.s-microsoft\.com|images-eds-ssl\.xboxlive\.com)\//,
        'https://$1/',
      ),
    ),
    device: t.devices?.[0],
    progress: xboxSummary(t),
    url:
      t.productId && /^[a-zA-Z0-9]+$/.test(t.productId)
        ? 'https://www.xbox.com/games/store/' + t.productId
        : undefined,
    facts: facts({
      'Title ID': t.titleId ?? t.id,
      '现代 Title ID': t.modernTitleId !== t.titleId ? t.modernTitleId : undefined,
      本体完成数: t.achievement?.baseGameCount
        ? [t.achievement.baseGameCompleted, t.achievement.baseGameCount].join(' / ')
        : undefined,
      设备: t.devices?.join(' · '),
      'Game Pass': t.gamePass?.isGamePass,
      支持串流: t.isStreamable,
      'Xbox Live 等级': t.xboxLiveTier,
      '商品 ID': t.productId,
      类型: t.genres?.join(' · '),
    }),
  }
}

export function xboxGames(data: { titles: XboxTitle[] }) {
  return newest(
    data.titles
      .filter(
        (t) =>
          t.name && t.titleHistory?.visible !== false && (!t.type || t.type.toLowerCase() === 'game'),
      )
      .map(xboxGame),
  )
}

interface XboxPresence {
  state: string
  devices?: { titles?: XboxTitle[] }[]
}
export function xboxPresence(payload: XboxPresence | XboxPresence[]): Presence {
  const p = Array.isArray(payload) ? payload[0] : payload
  const state = p.state.toLowerCase()
  if (state === 'offline' || state === 'away') return { state }
  if (state !== 'online') return { state: 'unknown' }
  const titles = p.devices?.flatMap((d) => d.titles || []) ?? []
  const active = titles.find(
    (t) =>
      t.name &&
      t.state?.toLowerCase() === 'active' &&
      t.placement !== 'Background' &&
      !/^(Xbox (One |Series )?(Home|Dashboard)|Home|Dashboard|Xbox App)$/i.test(t.name),
  )
  return active ? { state: 'playing', current: xboxGame(active) } : { state: 'online' }
}
