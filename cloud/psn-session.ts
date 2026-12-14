import {
  exchangeNpssoForAccessCode,
  exchangeAccessCodeForAuthTokens,
  exchangeRefreshTokenForAuthTokens,
} from 'psn-api'
import type { Account } from '../lib/accounts.ts'
import { deadline } from '../lib/http.ts'
import { keyFor, lookup, scope, protect, storageKey } from './runtime.ts'
import { db, seal, unseal } from './secure.ts'
import { createDecipheriv } from 'node:crypto'
import { Buffer } from 'node:buffer'

type Session = { accessToken: string; refreshToken: string; until: number }

// Only a server task holding the status refresh lease can rotate a token.
async function load(account: Account) {
  const { env, uid, config, psnBinding, canRefresh } = scope()
  if (!env.SESSION_KEY) throw Error('Session key unavailable')
  const key = Buffer.from(env.SESSION_KEY, 'hex')
  const name = keyFor('psn-session', account.revision || account.secret)
  const context = 'psn-session/' + uid + '/' + name
  const record = await lookup(name)
  let previous: Session | undefined
  if (record) {
    if (record.value.startsWith('v2.'))
      previous = unseal<Session>(env, context, record.value.slice(3))
    else {
      // Older installations used the raw session key. Upgrade at the next rotation.
      const sealed = Buffer.from(record.value, 'base64')
      const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12))
      decipher.setAAD(Buffer.from(name))
      decipher.setAuthTag(sealed.subarray(12, 28))
      previous = JSON.parse(
        Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString('utf8'),
      ) as Session
    }
    protect(previous.accessToken, previous.refreshToken)
    if (previous.until > Date.now() + (canRefresh ? 240000 : 0)) return previous
  }
  if (!canRefresh) throw Error('Session pending')
  const token = previous?.refreshToken || account.secret
  const fresh = await deadline(exchangeRefreshTokenForAuthTokens(token), 8000)
  if (!fresh.accessToken || !(fresh.expiresIn > 0)) throw Error('Session unavailable')
  const session: Session = {
    accessToken: fresh.accessToken,
    refreshToken: fresh.refreshToken || token,
    until: Date.now() + (fresh.expiresIn - 30) * 1000,
  }
  protect(session.accessToken, session.refreshToken)
  // A failed verification or late refresh must not leave a token after disconnect.
  if (config.psn === account) {
    await db(
      env,
      "INSERT INTO shelf(k,value,updated) SELECT ?,?,? WHERE COALESCE((SELECT sealed FROM links WHERE uid=? AND provider='psn'),'-')=? ON CONFLICT(k) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE excluded.updated>=shelf.updated",
      storageKey(name),
      'v2.' + seal(env, context, session),
      Date.now(),
      uid,
      psnBinding ?? '-',
    ).run()
  }
  return session
}
export async function exchangePsnLogin(npsso: string) {
  const code = await deadline(exchangeNpssoForAccessCode(npsso), 7000)
  const fresh = await deadline(exchangeAccessCodeForAuthTokens(code), 7000)
  if (!fresh?.refreshToken || !fresh.accessToken) throw Error('No login')
  protect(npsso, code, fresh.accessToken, fresh.refreshToken)
  scope().session = Promise.resolve({
    accessToken: fresh.accessToken,
    refreshToken: fresh.refreshToken,
  })
  return fresh.refreshToken
}
export function authorize(account: Account) {
  return (scope().session ??= load(account))
}
