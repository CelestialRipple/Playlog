import { siteOwner } from '../lib/site-config.ts'
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto'
import { Buffer } from 'node:buffer'
import type { Env } from './runtime.ts'

export const owner = siteOwner
export const validId = (v: string) => /^[a-z][a-z0-9_-]{2,29}$/.test(v)
export class Problem extends Error {
  readonly status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}
export type Member = {
  id: string
  role: 'admin' | 'user'
  email: string | null
  api: 'on' | 'off' | 'pending'
  embed: 'on' | 'off' | 'pending'
  published: number
  disabled: number
  created: number
  last_login: number
}
export function db(env: Env, sql: string, ...args: (string | number)[]) {
  const stmt = env.DB.prepare(sql)
  return args.length ? stmt.bind(...args) : stmt
}
export function one<T>(env: Env, sql: string, ...args: (string | number)[]) {
  return db(env, sql, ...args).first() as unknown as Promise<T | null>
}
export async function many<T>(env: Env, sql: string, ...args: (string | number)[]) {
  return (await db(env, sql, ...args).all()).results as unknown as T[]
}
export const random = () => randomBytes(32).toString('base64url')
export const digest = (v: string) => createHash('sha256').update(v).digest('hex')
function key(env: Env, name: string) {
  if (!env.SESSION_KEY || !/^[a-f0-9]{64}$/i.test(env.SESSION_KEY))
    throw Error('Missing account key')
  return createHmac('sha256', Buffer.from(env.SESSION_KEY, 'hex'))
    .update('playlog/v1/' + name)
    .digest()
}
export function mac(env: Env, text: string) {
  return createHmac('sha256', key(env, 'proof')).update(text).digest('hex')
}
export function seal(env: Env, context: string, data: unknown) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(env, 'vault'), nonce)
  cipher.setAAD(Buffer.from(context))
  const bytes = Buffer.concat([
    cipher.update(Buffer.from(JSON.stringify(data), 'utf8')),
    cipher.final(),
  ])
  return Buffer.concat([nonce, cipher.getAuthTag(), bytes]).toString('base64url')
}
export function unseal<T>(env: Env, context: string, encoded: string): T {
  const b = Buffer.from(encoded, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key(env, 'vault'), b.subarray(0, 12))
  decipher.setAuthTag(b.subarray(12, 28))
  decipher.setAAD(Buffer.from(context))
  return JSON.parse(
    Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]).toString('utf8'),
  )
}
export const member = (env: Env, id: string) =>
  one<Member>(
    env,
    'SELECT id,role,email,api,embed,published,disabled,created,last_login FROM members WHERE id=? AND disabled=0',
    id,
  )
export async function limit(env: Env, id: string, max: number, ms: number) {
  const n = Date.now()
  const row = await one(
    env,
    `INSERT INTO tickets(k,v,expires,attempts) VALUES(?,'',?,1)
 ON CONFLICT(k) DO UPDATE SET attempts=CASE WHEN expires<=? THEN 1 ELSE attempts+1 END,
 expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END
 WHERE attempts<? OR expires<=? RETURNING k`,
    'limit:' + mac(env, id),
    n + ms,
    n,
    n,
    max,
    n,
  )
  if (!row) throw new Problem('操作太频繁，请稍后再试。', 429)
}
export function privateReply(obj: unknown, status = 200, cookie?: string) {
  const headers = new Headers({
    'X-Robots-Tag': 'noindex',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  })
  if (cookie) headers.set('Set-Cookie', cookie)
  return Response.json(obj, { status, headers })
}
export function field(v: unknown, max = 256) {
  if (typeof v !== 'string' || v.length > max || /[\p{Cc}]/u.test(v))
    throw new Problem('请检查输入内容。')
  return v.trim()
}
export async function readInput(request: Request, maxBytes = 16384) {
  if (
    request.method !== 'POST' ||
    request.headers.get('Origin') !== new URL(request.url).origin ||
    request.headers.get('Content-Type')?.split(';')[0] !== 'application/json' ||
    request.headers.get('X-Playlog') !== '1'
  )
    throw new Problem('仅允许本站提交。', 403)
  const stream = request.body?.getReader()
  if (!stream) throw new Problem('请填写表单。')
  const data = new Uint8Array(maxBytes)
  let size = 0
  for (;;) {
    const { done, value } = await stream.read()
    if (done) break
    if (size + value.length > data.length) {
      await stream.cancel()
      throw new Problem('内容过长。', 413)
    }
    data.set(value, size)
    size += value.length
  }
  try {
    const body = JSON.parse(new TextDecoder().decode(data.subarray(0, size)))
    if (body && typeof body === 'object' && !Array.isArray(body))
      return body as Record<string, unknown>
  } catch {}
  throw new Problem('请检查表单。')
}
