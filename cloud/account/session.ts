import { digest, one, type Member, db, random, owner, privateReply } from '../secure.ts'
import type { Env } from '../runtime.ts'

const day = 86400000

const cookie = '__Host-playlog'

export const tokenKey = (req: Request) =>
  'session:' +
  digest(req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-playlog=([\w-]{43})(?:;|$)/)?.[1] || '')

export const sessionCookie = (token: string) =>
  cookie +
  '=' +
  token +
  '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' +
  (token ? 14 * 86400 : 0)

export function viewer(env: Env, req: Request) {
  if (!req.headers.get('Cookie')?.includes(cookie + '=')) return Promise.resolve(null)
  return one<Member & { hasPassword: number }>(
    env,
    'SELECT id,role,email,api,embed,published,disabled,created,last_login,password_hash IS NOT NULL AS hasPassword FROM members JOIN tickets ON v=id WHERE k=? AND expires>? AND disabled=0',
    tokenKey(req),
    Date.now(),
  )
}

export async function ticket(env: Env, k: string, v: string, ttl: number) {
  await db(
    env,
    'INSERT OR REPLACE INTO tickets(k,v,expires) VALUES(?,?,?)',
    k,
    v,
    Date.now() + ttl,
  ).run()
}

export async function login(env: Env, id: string, recovery = false) {
  const token = random()
  await ticket(env, 'session:' + digest(token), id, day * 14)
  if (recovery) await ticket(env, 'recovery:session:' + digest(token), id, 600000)
  await db(env, 'UPDATE members SET last_login=? WHERE id=?', Date.now(), id).run()
  const setup =
    id === owner &&
    !!(await one(env, 'SELECT id FROM members WHERE id=? AND password_hash IS NULL', owner))
  return privateReply({ id, setup }, 200, sessionCookie(token))
}
