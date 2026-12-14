import 'server-only'
import type { Account } from './accounts.ts'
import { keyFor, sample } from './cache.ts'
import { mapCatalog } from './http.ts'
import type { Badge, Extra, Game } from './types.ts'
import { xboxGames, xboxPresence } from './games.ts'
import { InvalidConnection } from './psn-input.ts'

function xboxError(status: number) {
  return Object.assign(xboxMessage(status), { status })
}
function xboxMessage(status: number) {
  if (status === 401)
    return new InvalidConnection(
      'OpenXBL 未接受此密钥（401）。请从 Dashboard 复制个人 API Key，并确认 Microsoft 授权仍有效。',
    )
  if (status === 403)
    return new InvalidConnection(
      'OpenXBL 拒绝访问（403）。请检查 Xbox 登录授权、访问权限和账号隐私。',
    )
  if (status === 429)
    return new InvalidConnection('OpenXBL 或 Xbox 请求次数已达上限（429），请稍后再试。')
  if (status === 404 || status === 400)
    return new InvalidConnection(
      '未找到可读取的 Xbox 资料。查询本人时请将 XUID 留空，并确认账号已关联 Xbox。',
    )
  if (status >= 500) return new InvalidConnection('OpenXBL 或 Xbox 服务暂时不可用，请稍后重试。')
  return new InvalidConnection('OpenXBL 未返回有效的 Xbox 数据，请检查账号关联状态后重试。')
}

type Endpoint =
  | 'account'
  | 'presence'
  | 'titles'
  | 'player/titleHistory'
  | 'achievements'
  | 'stats'
  | 'badges'
  | 'player/stats'
async function openXbl(
  endpoint: Endpoint,
  account: Account,
  titleId = '',
  cursor = '',
  payload?: { xuids: string[]; stats: { name: string; titleId: string }[] },
  background = false,
) {
  const { id, secret } = account
  if (id && !/^\d{1,20}$/.test(id)) throw new InvalidConnection('请检查 XUID。')
  let path = endpoint + (id ? (endpoint === 'achievements' ? '/player/' : '/') + id : '')
  if (endpoint === 'player/stats') path = endpoint
  if (endpoint === 'badges' || endpoint === 'stats') {
    if (!/^[0-9]+$/.test(titleId)) throw xboxError(400)
    if (endpoint === 'stats') {
      if (id) throw xboxError(400)
      path = 'achievements/stats/' + titleId
    } else {
      path = 'achievements/' + (id ? 'player/' + id + '/' : 'title/') + titleId
      if (cursor) path += '?' + new URLSearchParams({ continuationToken: cursor })
    }
  }
  try {
    const response = await fetch('https://api.xbl.io/v2/' + path, {
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(payload ? 5500 : 10000),
      method: payload ? 'POST' : 'GET',
      body: payload ? JSON.stringify(payload) : undefined,
      headers: {
        ...(payload ? { 'Content-Type': 'application/json' } : {}),
        'X-Authorization': secret,
        'Accept-Language': 'zh-CN',
        Accept: 'application/json',
      },
    })
    if (endpoint === 'badges' && (response.status === 400 || response.status === 404)) return {}
    if (!response.ok) throw xboxError(response.status)
    // Keep a small reserve for presence and history when the provider reports quota.
    const remaining = response.headers.get('x-ratelimit-remaining')
    if (background && remaining && Number(remaining) < 12) {
      await response.body?.cancel()
      throw xboxError(429)
    }
    const data = await response.json()
    const code = Number(data?.code)
    if (endpoint === 'badges' && (code === 400 || code === 404)) return {}
    if (code >= 400) throw xboxError(code)
    if (data?.code === 'INVALID_API_KEY') throw xboxError(401)
    if (data?.code === 'RATE_LIMIT_EXCEEDED') throw xboxError(429)
    if (!data || typeof data !== 'object') throw xboxError(0)
    // The current API wraps Microsoft's result. Older responses are already unwrapped.
    const result = Object.hasOwn(data, 'content') ? data.content : data
    return typeof result === 'string' ? JSON.parse(result) : result
  } catch (error) {
    if (error instanceof InvalidConnection) throw error
    if (error instanceof SyntaxError) throw xboxError(0)
    throw new InvalidConnection('本机无法连接 api.xbl.io 或请求超时，请检查网络后再试。')
  }
}

export async function verifyXbox(account: Account) {
  const data = await openXbl('account', account)
  const id = data?.profileUsers?.[0]?.id
  if (!id || (account.id && String(id) !== account.id)) throw xboxError(0)
}

export async function getXboxPresence(account: Account) {
  return xboxPresence(await openXbl('presence', account))
}
export async function getXboxGames(account: Account) {
  const data = await openXbl('titles', account)
  if (!Array.isArray(data?.titles)) return xboxGames(await openXbl('player/titleHistory', account))
  const games = xboxGames(data)
  const xuid = account.id || data.xuid
  if (typeof xuid === 'string' && /^[0-9]{1,20}$/.test(xuid))
    await addPlaytimes(games, account, xuid)
  return games
}

// Batch by title instead of issuing a stats lookup for every Xbox game. A stats
// failure must not affect history or presence. Only keep the minute counts.
async function addPlaytimes(games: Game[], account: Account, xuid: string) {
  const missing = games.filter((g) => g.minutes == null && /^xbox-[0-9]+$/.test(g.id))
  const batches: Game[][] = []
  for (let i = 0; i < missing.length; i += 24) batches.push(missing.slice(i, i + 24))
  const deadline = Date.now() + 7500
  await mapCatalog(batches, async (batch) => {
    const ids = batch.map((g) => g.id.slice(5))
    const key = keyFor('xbox-minutes', [account.revision || account.secret, xuid, ...ids].join('/'))
    const data = await sample(
      key,
      batch === batches[0] ? 900 : 86400,
      async () => {
        const payload = {
          xuids: [xuid],
          stats: ids.map((titleId) => ({ name: 'MinutesPlayed', titleId })),
        }
        const result = await openXbl('player/stats', account, '', '', payload)
        const minutes: Record<string, number> = {}
        for (const list of result.statlistscollection || []) {
          for (const stat of list.stats || []) {
            if (stat.xuid && String(stat.xuid) !== xuid) continue
            const id = String(stat.titleid)
            if (
              stat.name?.toLowerCase() !== 'minutesplayed' ||
              !ids.includes(id) ||
              stat.value == null ||
              stat.value === ''
            )
              continue
            const n = Number(stat.value)
            if (Number.isFinite(n) && n >= 0) minutes[id] = Math.floor(n)
          }
        }
        return minutes
      },
      { snapshot: Date.now() > deadline },
    )
    for (const g of batch) g.minutes = data.value?.[g.id.slice(5)]
  })
}
export function getXboxAchievements(account: Account) {
  return openXbl('achievements', account)
}

interface XboxAchievement {
  name?: string
  description?: string
  lockedDescription?: string
  progressState?: string
  isUnlocked?: boolean
  isSecret?: boolean
  progression?: { timeUnlocked?: string }
  timeUnlocked?: string
  rewards?: { type?: string; value?: string }[]
  rarity?: { currentPercentage?: number }
}
function xboxBadge(a: XboxAchievement): Badge {
  const earned = a.progressState === 'Achieved' || a.isUnlocked === true
  const hidden = a.isSecret && !earned
  const score = Number(a.rewards?.find((r) => r.type === 'Gamerscore')?.value)
  return {
    name: hidden ? '隐藏成就' : a.name || '成就',
    description: hidden ? undefined : earned ? a.description : a.lockedDescription,
    date: earned ? a.progression?.timeUnlocked || a.timeUnlocked : undefined,
    earned,
    points: Number.isFinite(score) ? score : undefined,
    rate: a.rarity?.currentPercentage?.toFixed(2),
  }
}

export function xboxTotal(page: {
  achievements?: unknown[]
  pagingInfo?: { totalRecords?: number; continuationToken?: string }
}) {
  if (!Array.isArray(page.achievements)) return
  const total = Number(
    page.pagingInfo?.totalRecords ||
      (!page.pagingInfo?.continuationToken && page.achievements.length),
  )
  if (Number.isSafeInteger(total) && total > 0 && total >= page.achievements.length) return total
}

export async function xboxTitleProgress(account: Account, titleId: string, unlocked?: number) {
  const page = await openXbl('badges', account, titleId, '', undefined, true)
  const total = xboxTotal(page)
  if (!total) return
  const items: XboxAchievement[] = page.achievements
  // Count individual badges only when the response is complete and explicit.
  if (
    items.length === total &&
    !page.pagingInfo?.continuationToken &&
    items.every(
      (a) =>
        typeof a.isUnlocked === 'boolean' ||
        ['Achieved', 'NotStarted', 'InProgress'].includes(a.progressState ?? ''),
    )
  ) {
    unlocked = items.filter((a) => a.progressState === 'Achieved' || a.isUnlocked === true).length
  }
  if (unlocked != null && unlocked <= total) return { unlocked, total }
}

async function xboxBadges(account: Account, titleId: string) {
  const badges: Badge[] = []
  const seen = new Set<string>()
  let token = ''
  let total: number | undefined
  do {
    const data = await openXbl('badges', account, titleId, token)
    if (!Array.isArray(data?.achievements)) throw xboxError(0)
    if (!token) total = xboxTotal(data)
    badges.push(...data.achievements.map(xboxBadge))
    token = data.pagingInfo?.continuationToken
    if (!token || account.id || seen.has(token) || !data.achievements.length) break
    seen.add(token)
  } while (token)
  return { badges, total: total ?? (!token && badges.length ? badges.length : undefined) }
}

async function minutesPlayed(account: Account, titleId: string) {
  const data = await openXbl('stats', account, titleId)
  for (const group of data?.statlistscollection || []) {
    for (const stat of group?.stats || []) {
      if (
        stat.name?.toLowerCase() !== 'minutesplayed' ||
        !stat.value ||
        (stat.titleid && String(stat.titleid) !== titleId)
      )
        continue
      const minutes = Number(stat.value)
      if (Number.isFinite(minutes) && minutes >= 0) return Math.floor(minutes)
    }
  }
}

export async function xboxExtra(
  account: Account,
  titleId: string,
  knownMinutes?: number,
): Promise<Extra & { total?: number }> {
  const [awards, time] = await Promise.allSettled([
    xboxBadges(account, titleId),
    account.id || knownMinutes != null ? knownMinutes : minutesPlayed(account, titleId),
  ])
  if (awards.status === 'rejected' && time.status === 'rejected') throw xboxError(0)
  return {
    ...(awards.status === 'fulfilled' ? awards.value : {}),
    minutes: time.status === 'fulfilled' ? time.value : undefined,
  }
}
