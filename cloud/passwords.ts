import { Buffer } from 'node:buffer'
import { timingSafeEqual } from 'node:crypto'
import { mac, one, random, Problem, db, limit, type Member } from './secure.ts'
import type { Env } from './runtime.ts'

// Distinct, random server salt for each credential. The database never contains
// the browser's login value. The keyed input also requires the Worker Secret.
export async function hashProof(env: Env, id: string, proof: unknown, salt = random()) {
  if (typeof proof !== 'string' || !/^[a-f0-9]{64}$/.test(proof))
    throw new Problem('密码格式错误，请刷新后重试。')
  const material = Buffer.from(mac(env, 'password-v1:' + id + ':' + proof), 'hex')
  const key = await crypto.subtle.importKey('raw', material, 'PBKDF2', false, ['deriveBits'])
  const result = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 12000, salt: new TextEncoder().encode(salt) },
    key,
    256,
  )
  return 'v1.' + salt + '.' + Buffer.from(result).toString('hex')
}
async function matches(env: Env, id: string, proof: unknown, stored: string | null) {
  const salt = stored?.split('.')[1] || random()
  const value = await hashProof(env, id, proof, salt)
  return (
    !!stored &&
    value.length === stored.length &&
    timingSafeEqual(Buffer.from(value), Buffer.from(stored))
  )
}
async function credential(env: Env, id: string) {
  return (
    (
      await one<{ password_hash: string | null }>(
        env,
        'SELECT password_hash FROM members WHERE id=? AND disabled=0',
        id,
      )
    )?.password_hash || null
  )
}
export async function passwordLogin(env: Env, id: string, proof: unknown) {
  await limit(env, 'password-login:' + id, 12, 600000)
  const stored = await credential(env, id)
  if (!(await matches(env, id, proof, stored)))
    throw new Problem('账号或密码不正确，或该账号尚未设置密码。', 401)
}
export async function changePassword(
  env: Env,
  user: Member,
  session: string,
  body: Record<string, unknown>,
) {
  await limit(env, 'password-change:' + user.id, 6, 600000)
  const current = await credential(env, user.id)
  if (current) {
    const recent = await one(
      env,
      'SELECT k FROM tickets WHERE k=? AND v=? AND expires>?',
      'recovery:' + session,
      user.id,
      Date.now(),
    )
    if (!recent || body.oldProof) {
      if (!body.oldProof || !(await matches(env, user.id, body.oldProof, current)))
        throw new Problem('当前密码不正确。', 401)
    }
  }
  const next = await hashProof(env, user.id, body.proof)
  const changed = await one(
    env,
    "UPDATE members SET password_hash=? WHERE id=? AND disabled=0 AND COALESCE(password_hash,'')=? RETURNING id",
    next,
    user.id,
    current || '',
  )
  if (!changed) throw new Problem('账号信息已改变，请刷新后重试。', 409)
  await db(
    env,
    "DELETE FROM tickets WHERE v=? AND ((k LIKE 'session:%' AND k<>?) OR k LIKE 'recovery:session:%')",
    user.id,
    session,
  ).run()
}
