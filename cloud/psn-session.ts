import {
  exchangeNpssoForAccessCode,
  exchangeAccessCodeForAuthTokens,
  exchangeRefreshTokenForAuthTokens,
} from 'psn-api'
import type { Account } from '../lib/accounts.ts'
import { deadline } from '../lib/http.ts'
import { keyFor, lookup, put, scope } from './runtime.ts'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { Buffer } from 'node:buffer'

type Session = { accessToken: string; refreshToken: string; until: number }

// Only a server task holding the status refresh lease can rotate a token.
async function load(account: Account) {
  const { env, canRefresh } = scope()
  if (!env.SESSION_KEY) throw Error('Session key unavailable')
  const key = Buffer.from(env.SESSION_KEY, 'hex')
  const name = keyFor('psn-session', account.revision || account.secret)
  const record = await lookup(name)
  let previous: Session | undefined
  if (record) {
    const sealed = Buffer.from(record.value, 'base64')
    const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(0, 12))
    decipher.setAAD(Buffer.from(name))
    decipher.setAuthTag(sealed.subarray(12, 28))
    previous = JSON.parse(
      Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString('utf8'),
    ) as Session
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
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, nonce)
  cipher.setAAD(Buffer.from(name))
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(session), 'utf8'), cipher.final()])
  await put(name, Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString('base64'))
  return session
}
export async function exchangePsnLogin(npsso: string) {
  const code = await deadline(exchangeNpssoForAccessCode(npsso), 7000)
  const fresh = await deadline(exchangeAccessCodeForAuthTokens(code), 7000)
  if (!fresh?.refreshToken || !fresh.accessToken) throw Error('No login')
  scope().session = Promise.resolve({
    accessToken: fresh.accessToken,
    refreshToken: fresh.refreshToken,
  })
  return fresh.refreshToken
}
export function authorize(account: Account) {
  return (scope().session ??= load(account))
}
