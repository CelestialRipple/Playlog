import { type Env, linksFor, within, put, safeJSON } from './runtime.ts'
import { viewer, tokenKey, sessionCookie } from './account/session.ts'
import { settings } from './account/policy.ts'
import { privateReply, readInput, Problem, db, field, limit } from './secure.ts'
import { accountInfo } from './account/details.ts'
import { manageShortcut } from './shortcuts.ts'
import { saveWeather } from './weather.ts'
import { saveAvatar } from './avatar.ts'
import { issuePicture } from './captcha.ts'
import { authenticate } from './account/auth.ts'
import { requestLocale } from '../lib/locale.ts'
import { changePassword } from './passwords.ts'
import { apply, admin } from './account/admin.ts'
import { parseCard, cardKey } from '../lib/gamecard.ts'
import { manageConnection } from './providers.ts'

export async function accountRequest(
  req: Request,
  env: Env,
  ctx: { waitUntil(task: Promise<unknown>): void },
) {
  const user = await viewer(env, req)
  if (req.method === 'GET') return accountInfo(req, env, user)
  const body = await readInput(req, user?.role === 'admin' ? 224 * 1024 : undefined)
  const action = body.action
  if (body.uid !== undefined && body.uid !== user?.id)
    throw new Problem('账号已切换，请刷新页面。', 403)
  if (action === 'logout') {
    await db(env, 'DELETE FROM tickets WHERE k=?', tokenKey(req)).run()
    return privateReply({ ok: true }, 200, sessionCookie(''))
  }
  if (user?.role === 'admin' && !user.hasPassword && action !== 'change-password')
    throw new Problem('请先创建管理员密码。', 403)
  const ip = req.headers.get('CF-Connecting-IP') || 'local'
  if (action === 'picture') {
    const mode = field(body.mode)
    if (mode === 'bind' && !user) throw new Problem('请先登录。', 401)
    return privateReply(issuePicture(env, mode, ip))
  }
  if (action === 'send' || action === 'verify' || action === 'bootstrap' || action === 'password')
    return authenticate(env, body, await settings(env), user, ip, requestLocale(req) === 'en')
  if (!user) throw new Problem('请先登录。', 401)
  await limit(env, 'write:' + user.id, 60, 60000)
  if (action === 'change-password') {
    await changePassword(env, user, tokenKey(req), body)
    return privateReply({ ok: true })
  }
  if (action === 'apply') return apply(env, user, await settings(env), body)
  if (action === 'visibility') {
    if (typeof body.published !== 'boolean') throw new Problem('请选择主页可见性。')
    await db(
      env,
      'UPDATE members SET published=? WHERE id=?',
      body.published ? 1 : 0,
      user.id,
    ).run()
    return privateReply({ ok: true })
  }
  if (action === 'shortcut') return manageShortcut(env, user.id, body)
  if (action === 'weather') {
    await saveWeather(env, user.id, body.area)
    return privateReply({ ok: true })
  }
  if (action === 'avatar') {
    await saveAvatar(env, user.id, body.image)
    return privateReply({ ok: true })
  }
  if (action === 'connection' || action === 'card')
    return within(
      env,
      true,
      async () => {
        if (action === 'card') {
          let data
          try {
            data = parseCard(body.card)
          } catch {
            throw new Problem('请检查名片内容和游戏数量。')
          }
          await put(cardKey, safeJSON(data))
          return privateReply({ ok: true })
        }
        if (body.operation === 'achievement-status')
          await limit(env, 'award-status:' + user.id, 12, 60000)
        else await limit(env, 'connect:' + user.id, 20, 600000)
        return manageConnection(env, user.id, body, ctx)
      },
      user.id,
      await linksFor(env, user.id),
    )
  return admin(env, user, await settings(env), body)
}
