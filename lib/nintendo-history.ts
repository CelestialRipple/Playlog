import { cacheSeconds } from './sync-policy.ts'
import 'server-only'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { InvalidConnection } from './psn-input.ts'
import { keyFor, sample } from './cache.ts'
import { type Account } from './accounts.ts'
import { nintendo } from './nintendo.ts'
import { https, facts } from './games.ts'
import { newest, type Feed, type Game } from './types.ts'

// Nintendo Store Play Activity protocol. See https://github.com/robtme/nintendo-go
const base = 'https://accounts.nintendo.com/connect/1.0.0/'
const client = '5c38e31cd085304b'
const redirect = 'npf' + client + '://auth'
// Unsupported locales can succeed with a completely empty playHistories array.
const historyLocale = 'en-GB'
const pending = new Map<string, { verifier: string; expires: number }>()

export function startHistory(store = pending) {
  for (const [state, entry] of store) if (entry.expires <= Date.now()) store.delete(state)
  if (store.size > 24) throw new InvalidConnection('已有多个授权窗口，请稍后再试。')
  const verifier = randomBytes(32).toString('base64url')
  const state = randomBytes(32).toString('base64url')
  store.set(state, { verifier, expires: Date.now() + 600000 })
  return (
    base +
    'authorize?' +
    new URLSearchParams({
      client_id: client,
      redirect_uri: redirect,
      response_type: 'session_token_code',
      scope: 'openid user',
      state,
      theme: 'login_form',
      session_token_code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      session_token_code_challenge_method: 'S256',
    })
  )
}

async function post(path: string, body: URLSearchParams | string) {
  const r = await fetch(base + 'api/' + path, {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    body,
    headers: {
      Accept: 'application/json',
      'Content-Type':
        typeof body === 'string' ? 'application/json' : 'application/x-www-form-urlencoded',
    },
    signal: AbortSignal.timeout(7500),
  })
  if (!r.ok)
    throw new InvalidConnection(
      '任天堂未接受此授权，请重新生成登录链接并选择本人的 Nintendo Account。',
    )
  return r.json()
}

export async function connectHistory(
  callback: unknown,
  previous?: Account | null,
  store = pending,
): Promise<Account> {
  const bad = new InvalidConnection(
    '请粘贴「选择此人」按钮的完整链接，只在这里使用，链接需由本次登录生成。',
  )
  if (typeof callback !== 'string') throw bad
  let url: URL
  try {
    url = new URL(callback.trim())
  } catch {
    throw bad
  }
  if (
    url.protocol !== 'npf' + client + ':' ||
    url.host !== 'auth' ||
    (url.pathname !== '' && url.pathname !== '/')
  )
    throw bad
  const params = new URLSearchParams(url.hash.slice(1) || url.search)
  const state = params.get('state') || ''
  const code = params.get('session_token_code')
  if (!code || !state) throw bad
  const req = store.get(state)
  if (!req || req.expires < Date.now())
    throw new InvalidConnection('这次授权已失效或不属于当前登录，请重新生成链接。')
  store.delete(state)
  try {
    const token = await post(
      'session_token',
      new URLSearchParams({
        client_id: client,
        session_token_code: code,
        session_token_code_verifier: req.verifier,
      }),
    )
    if (typeof token.session_token !== 'string' || !token.session_token) throw bad
    const account = { id: previous?.id || '', secret: token.session_token, revision: randomUUID() }
    const result = await nintendoHistory(account, false)
    if (!result.value || result.stale)
      throw new InvalidConnection(
        '任天堂已登录，但无法读取游玩记录。请确认 Nintendo Store 的游玩记录可见后重试。',
      )
    return account
  } catch (e) {
    if (e instanceof InvalidConnection) throw e
    throw new InvalidConnection('无法完成任天堂授权，请检查本机网络后重新生成链接。')
  }
}

type Title = {
  titleId: string
  titleName: string
  platform?: string
  deviceType?: string
  imageUrl?: string
  totalPlayedMinutes?: number
  firstPlayedAt?: string
  lastPlayedAt?: string
  totalPlayedDays?: number
}
type History = {
  playHistories: Title[]
  hiddenTitleList?: (string | { titleId: string })[]
  recentPlayHistories?: { playedDate: string; dailyPlayHistories: Title[] }[]
}
function iso(date?: string) {
  if (date && Number.isFinite(Date.parse(date))) return new Date(date).toISOString()
}
function device(t: Title) {
  const name = t.platform || t.deviceType || 'Switch'
  if (/^(nx2|bee|horizon2|switch.?2|nintendo.?switch.?2)$/i.test(name)) return 'Switch 2'
  if (/^(nx|hac|switch|horizon|nintendo.?switch)$/i.test(name)) return 'Switch'
  return name
}
export function playHistory(data: History) {
  if (!Array.isArray(data.playHistories)) throw new Error('No history')
  const hidden = new Set(
    (data.hiddenTitleList || []).map((v) => (typeof v === 'string' ? v : v?.titleId)),
  )
  const games = new Map<string, Game>()
  for (const t of data.playHistories) {
    if (!t.titleId || !t.titleName || hidden.has(t.titleId) || /3ds|wii|ctr|wup/i.test(device(t)))
      continue
    const id = 'switch-' + device(t) + '-' + t.titleId.toLowerCase()
    const daily: Record<string, string> = {}
    for (const day of data.recentPlayHistories || []) {
      const entry = day.dailyPlayHistories?.find(
        (x) => x.titleId === t.titleId && device(x) === device(t),
      )
      if (
        Number.isFinite(entry?.totalPlayedMinutes) &&
        entry?.totalPlayedMinutes &&
        typeof day.playedDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(day.playedDate) &&
        iso(day.playedDate)
      )
        daily[day.playedDate.slice(0, 10)] = entry.totalPlayedMinutes + ' 分钟'
    }
    games.set(id, {
      id,
      kind: 'game',
      platform: 'switch',
      device: device(t),
      name: t.titleName,
      cover: https(t.imageUrl),
      firstDate: iso(t.firstPlayedAt),
      date: iso(t.lastPlayedAt),
      minutes: t.totalPlayedMinutes,
      source: 'Nintendo Store',
      facts: facts({
        'Title ID': t.titleId,
        游玩天数: t.totalPlayedDays,
        记录来源: 'Nintendo Store',
        ...daily,
      }),
    })
  }
  return newest([...games.values()])
}
async function readTitles(token: string, locale: string) {
  const r = await fetch('https://app-api.znej.nintendo.com/api/v2.0/users/me/play_histories', {
    headers: {
      Authorization: 'Bearer ' + token,
      'Gentry-Locale': locale,
      Accept: 'application/json',
      'User-Agent': 'Playlog/1.0',
    },
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  })
  if (r.status === 401 || r.status === 403) return
  if (!r.ok) throw new Error('Play history unavailable')
  const data: History = await r.json()
  if (!Array.isArray(data.playHistories)) throw new Error('Invalid play history')
  return data
}
async function fetchHistory(secret: string, previous?: Game[]) {
  const tokens = await post(
    'token',
    JSON.stringify({
      client_id: client,
      session_token: secret,
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer-session-token',
    }),
  )
  for (const token of [tokens.access_token, tokens.id_token]) {
    if (!token) continue
    const data = await readTitles(token, historyLocale)
    if (!data) continue
    // Respect hidden titles. Only retry a genuinely empty upstream response.
    if (data.playHistories.length || data.hiddenTitleList?.length) return playHistory(data)
    const other = await readTitles(token, 'ja-JP')
    if (!other) throw new Error('No alternate play history')
    if (!other.playHistories.length && !other.hiddenTitleList?.length && previous?.length)
      throw new Error('Unexpected empty play history')
    return playHistory(other)
  }
  throw new Error('Play history unavailable')
}
export function nintendoHistory(account: Account, snapshot: boolean, force = false) {
  return sample<Game[]>(
    keyFor('nintendo-history-' + historyLocale, account.revision || account.secret),
    cacheSeconds.history,
    (previous) => fetchHistory(account.secret, previous),
    { snapshot, force },
  )
}

function sameTitle(g: Game, h: Game) {
  if (g.device !== h.device) return false
  const a = g.facts?.['Title ID'],
    b = h.facts?.['Title ID']
  return a && b ? a.toLowerCase() === b.toLowerCase() : g.name === h.name
}
export function mergeSwitch(official: Game[], observed: Game[]) {
  const results = [...official]
  for (const g of observed) {
    const index = official.findIndex((h) => sameTitle(g, h))
    if (index < 0) {
      results.push(g)
      continue
    }
    const h = official[index]
    results[index] = {
      ...h,
      url: g.url,
      cover: h.cover || g.cover,
      minutes: h.minutes ?? g.minutes,
      firstDate: h.firstDate || g.firstDate,
      date: g.date && (!h.date || g.date > h.date) ? g.date : h.date,
      facts: { ...g.facts, ...h.facts },
    }
  }
  return newest(results)
}

export async function switchFeed(account: Account, snapshot: boolean): Promise<Feed> {
  const [status, past] = await Promise.all([
    account.id ? nintendo(account.id, snapshot) : undefined,
    account.secret ? nintendoHistory(account, snapshot) : undefined,
  ])
  return switchActivity(
    {
      platform: 'switch',
      configured: true,
      historyConnected: !!account.secret || !!account.imported,
      historyImported: !!account.imported,
      historyFailed: !!past?.stale,
      presence: status?.presence || { state: 'unknown' },
      checkedAt: status?.checkedAt,
      failed: !!status?.failed,
      stale: !!past?.stale,
      history: past?.value || account.imported || [],
    },
    status?.history,
  )
}

export function switchActivity(feed: Feed, observed: Game[] = []): Feed {
  const current = feed.presence.current
  const match = current && feed.history.find((g) => sameTitle(g, current))
  return {
    ...feed,
    presence: match
      ? { state: 'playing', current: { ...match, date: current?.date } }
      : feed.presence,
    history: mergeSwitch(feed.history, observed),
    stale: feed.stale || feed.failed,
  }
}

export function importHistory(input: unknown): Game[] {
  const bad = new InvalidConnection(
    '需要 Nintendo Store 游玩记录 JSON（含 playHistories 数组）。请勿选择登录文件。',
  )
  try {
    if (
      !input ||
      typeof input !== 'object' ||
      !('playHistories' in input) ||
      !Array.isArray(input.playHistories)
    )
      throw bad
    const raw = input as History
    if (raw.playHistories.length > 10000 || (raw.recentPlayHistories?.length || 0) > 366) throw bad
    if (
      raw.playHistories.some(
        (t) =>
          typeof t.titleId !== 'string' ||
          t.titleId.length > 128 ||
          typeof t.titleName !== 'string' ||
          !t.titleName.trim() ||
          (t.totalPlayedDays != null && !Number.isSafeInteger(t.totalPlayedDays)),
      )
    )
      throw bad
    const games = playHistory(raw)
    if (!games.length) throw bad
    return games.map((g) => {
      if (
        typeof g.name !== 'string' ||
        g.name.length > 300 ||
        typeof g.device !== 'string' ||
        typeof g.facts?.['Title ID'] !== 'string' ||
        (g.minutes != null && (!Number.isFinite(g.minutes) || g.minutes < 0))
      )
        throw bad
      const host = g.cover ? new URL(g.cover).hostname : ''
      return {
        ...g,
        cover:
          host.endsWith('.nintendo.com') || host.endsWith('.nintendo.net') ? g.cover : undefined,
        source: 'Nintendo Store 导入',
        facts: { ...g.facts, 记录来源: 'Nintendo Store 导入' },
      }
    })
  } catch {
    throw bad
  }
}
