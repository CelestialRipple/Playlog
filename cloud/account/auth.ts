import type { Env } from '../runtime.ts'
import { type Settings, registration, checkRegistration } from './policy.ts'
import {
  one,
  Problem,
  type Member,
  limit,
  field,
  digest,
  owner,
  validId,
  mac,
  privateReply,
  db,
} from '../secure.ts'
import { login, ticket } from './session.ts'
import { registrationNoticeVersion } from '../../lib/registration.ts'
import { checkPicture } from '../captcha.ts'
import { passwordLogin, hashProof } from '../passwords.ts'
import { email, mail } from '../mail.ts'
import { randomBytes } from 'node:crypto'

async function register(
  env: Env,
  s: Settings,
  id: string,
  address: string,
  hash: string,
  invite: string,
) {
  const made = await one(
    env,
    // Only one concurrent enrollment can redeem a single-use code.
    "INSERT OR IGNORE INTO members(id,email,password_hash,created,used_invite) SELECT ?,NULLIF(?,''),NULLIF(?,''),?,NULLIF(?,'') WHERE ?=1 OR NOT EXISTS (SELECT 1 FROM members WHERE used_invite=?) RETURNING id",
    id,
    address,
    hash,
    Date.now(),
    invite,
    !invite || s.reusable ? 1 : 0,
    invite,
  )
  if (!made) throw new Problem('ID、邮箱或注册码已被使用。', 409)
  return login(env, id, !!address)
}

export async function authenticate(
  env: Env,
  body: Record<string, unknown>,
  s: Settings,
  actor: Member | null,
  ip: string,
  english: boolean,
) {
  const action = body.action
  await limit(env, 'auth:' + ip, 30, 10 * 60000)
  if (action === 'bootstrap') {
    const code = field(body.code)
    if (
      !(await one(
        env,
        "DELETE FROM tickets WHERE k='bootstrap' AND v=? AND expires>? RETURNING k",
        digest(code),
        Date.now(),
      ))
    )
      throw new Problem('管理码无效、已用过或已过期。', 401)
    return login(env, owner, true)
  }
  const mode = field(body.mode)
  if (mode === 'register' && body.noticeVersion !== registrationNoticeVersion)
    throw new Problem('请先阅读并同意最新版注册须知与免责声明。')
  if (action === 'password') {
    if (mode !== 'login' && mode !== 'register') throw new Problem('操作无效。')
    await checkPicture(env, 'password-' + mode, ip, body)
    const id = field(body.id).toLowerCase()
    if (mode === 'login') {
      if (!validId(id)) throw new Problem('请使用公开 ID 登录。')
      await passwordLogin(env, id, body.proof)
      return login(env, id)
    }
    if (registration(s) === 'email') throw new Problem('当前仅允许通过邮箱注册。', 403)
    const invite = await checkRegistration(env, s, id, body.invite)
    return register(env, s, id, '', await hashProof(env, id, body.proof), invite)
  }
  if (mode === 'register' && registration(s) === 'password')
    throw new Problem('当前仅允许通过账号密码注册。', 403)
  if (!['register', 'login', 'bind', 'recover'].includes(mode)) throw new Problem('操作无效。')
  if (mode === 'bind' && !actor) throw new Problem('没有权限。', 403)
  if (action === 'send') await checkPicture(env, mode, ip, body)
  const address = email(body.email)
  const id = mode === 'register' ? field(body.id).toLowerCase() : ''
  const invite = mode === 'register' ? await checkRegistration(env, s, id, body.invite) : ''
  const key =
    'otp:' + mac(env, JSON.stringify([mode, address, id, mode === 'bind' ? actor?.id : '']))
  const existing = await one<Member>(
    env,
    'SELECT id,disabled,role FROM members WHERE email=?',
    address,
  )
  if (action === 'send') {
    if (!s.smtp) throw new Problem('管理员尚未配置邮件服务。', 503)
    await limit(env, 'mail:' + address, 1, 60000)
    await limit(env, 'send:' + ip, 8, 3600000)
    if ((mode === 'login' || mode === 'recover') && (!existing || existing.disabled))
      return privateReply({ ok: true })
    if (mode === 'register' && existing) return privateReply({ ok: true })
    await limit(env, 'global-mail', 200, 3600000)
    if (mode === 'register' && (await one(env, 'SELECT id FROM members WHERE id=?', id)))
      throw new Problem('该 ID 已被使用。')
    if (mode === 'bind' && existing && existing.id !== actor!.id)
      throw new Problem('该邮箱已被使用。')
    const code = randomBytes(4).toString('hex').toUpperCase()
    await ticket(env, key, mac(env, key + ':' + code), 600000)
    try {
      await mail(
        s.smtp,
        address,
        english ? 'Verify your Playlog email' : 'Playlog 邮箱验证',
        english
          ? 'Your Playlog verification code is ' +
              code +
              '. It expires in 10 minutes. Keep it private. If you did not request a code, ignore this email.'
          : '你的 Playlog 验证码为 ' +
              code +
              '，10 分钟内有效。请勿转发。若非本人操作，请忽略此邮件。',
      )
    } catch (e) {
      await db(env, 'DELETE FROM tickets WHERE k=? AND v=?', key, mac(env, key + ':' + code)).run()
      if (mode === 'bind') throw e
      throw new Problem('验证码未能发出，请稍后再试或联系站长。', 503)
    }
    return privateReply({ ok: true })
  }
  const code = field(body.code, 20).toUpperCase()
  const valid = await one(
    env,
    'DELETE FROM tickets WHERE k=? AND v=? AND expires>? AND attempts<5 RETURNING k',
    key,
    mac(env, key + ':' + code),
    Date.now(),
  )
  if (!valid) {
    await db(env, 'UPDATE tickets SET attempts=attempts+1 WHERE k=? AND attempts<5', key).run()
    throw new Problem('验证码错误或已过期，请检查邮箱和 ID。', 401)
  }
  if (mode === 'bind') {
    if (existing && existing.id !== actor!.id) throw new Problem('该邮箱已被使用。')
    await db(env, 'UPDATE members SET email=? WHERE id=?', address, actor!.id).run()
    return privateReply({ ok: true })
  }
  if (mode === 'login' || mode === 'recover') {
    if (!existing || existing.disabled) throw new Problem('该邮箱尚未注册或账号已停用。', 403)
    return login(env, existing.id, true)
  }
  return register(env, s, id, address, '', invite)
}
