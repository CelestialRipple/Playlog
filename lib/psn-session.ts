import {
  exchangeRefreshTokenForAuthTokens,
  exchangeNpssoForAccessCode,
  exchangeAccessCodeForAuthTokens,
  type AuthTokensResponse,
} from 'psn-api'
import { changeAccount, type Account } from './accounts.ts'
import { deadline } from './http.ts'
import { InvalidConnection } from './psn-input.ts'
import { keyFor } from './cache.ts'

type Session = { accessToken: string; refreshToken: string; until: number }
const shared = globalThis as typeof globalThis & { playlogPsn?: Map<string, Promise<Session>> }
const sessions = (shared.playlogPsn ??= new Map<string, Promise<Session>>())

function sessionFrom(tokens: AuthTokensResponse, refreshToken: string): Session {
  if (
    !tokens.accessToken ||
    !refreshToken ||
    !Number.isFinite(tokens.expiresIn) ||
    tokens.expiresIn <= 0
  )
    throw new InvalidConnection('索尼未返回有效的授权令牌，请重新登录 PlayStation 后再试。')
  return {
    accessToken: tokens.accessToken,
    refreshToken,
    until: Date.now() + Math.max(1, tokens.expiresIn - 90) * 1000,
  }
}

// Exchange once, then use the same access token for the initial checks. Never cache NPSSO.
export async function exchangePsnLogin(npsso: string, revision: string): Promise<string> {
  let code: string
  try {
    code = await deadline(exchangeNpssoForAccessCode(npsso), 7500)
    if (!code) throw new Error()
  } catch (error) {
    if (error instanceof TypeError || (error instanceof Error && error.message === 'Timeout'))
      throw new InvalidConnection('无法连接索尼登录服务。请检查本机网络后重试。')
    throw new InvalidConnection(
      '未取得 PSN 授权码。请在同一浏览器重新登录 PlayStation，获取新的 NPSSO 再试。',
    )
  }
  let tokens: AuthTokensResponse
  try {
    tokens = await deadline(exchangeAccessCodeForAuthTokens(code), 7500)
  } catch {
    throw new InvalidConnection('已获取 PSN 授权码，但兑换令牌时连接失败。请稍后重试。')
  }
  const session = sessionFrom(tokens, tokens.refreshToken)
  sessions.set(keyFor('token', revision), Promise.resolve(session))
  if (sessions.size > 3) sessions.delete(sessions.keys().next().value!)
  return session.refreshToken
}

// A newly entered credential must never use another account's existing session.
export async function authorize(account: Account): Promise<Session> {
  const key = keyFor('token', account.revision || account.secret)
  const existing = sessions.get(key)
  let token = account.secret
  if (existing) {
    const session = await existing
    if (session.until > Date.now()) return session
    if (sessions.get(key) !== existing) return authorize(account)
    token = session.refreshToken
  }
  const pending = deadline(exchangeRefreshTokenForAuthTokens(token), 5500).then(async (r) => {
    if (!r.accessToken)
      throw new InvalidConnection(
        'PSN 刷新令牌未被接受。若你复制的是索尼页面的 npsso，请使用 NPSSO 授权。',
      )
    const refreshToken = r.refreshToken || token
    const session = sessionFrom(r, refreshToken)
    if (account.revision && refreshToken !== token) {
      await changeAccount('psn', { ...account, secret: refreshToken }, token)
    }
    return session
  })
  sessions.set(key, pending)
  try {
    const session = await pending
    if (sessions.size > 3) sessions.delete(sessions.keys().next().value!)
    return session
  } catch (e) {
    sessions.delete(key)
    throw e
  }
}
