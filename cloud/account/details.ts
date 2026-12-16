import { type Env, linksFor, within, connectionInfo } from '../runtime.ts'
import { tokenKey, type viewer } from './session.ts'
import { type Settings, settings, publicPolicy } from './policy.ts'
import { privateReply, one, many, type Member } from '../secure.ts'
import { profile } from '../gamecard.ts'
import { shortcutKeys, deviceStatus } from '../shortcuts.ts'
import { hasWeather } from '../weather.ts'
import { readAvatar } from '../avatar.ts'
import { analyticsSetting } from '../web-analytics.ts'

async function adminInfo(env: Env, req: Request, s: Settings) {
  const url = new URL(req.url)
  const offset = Math.min(
    100000,
    Math.max(0, parseInt(url.searchParams.get('offset') || '0', 10) || 0),
  )
  const list = await many<Member>(
    env,
    `SELECT id,email,role,created,last_login,disabled,api,embed,published FROM members ORDER BY (api='pending' OR embed='pending') DESC,created DESC,id LIMIT 40 OFFSET ?`,
    offset,
  )
  const counts = await one(
    env,
    "SELECT COUNT(*) AS total, SUM(CASE WHEN api='pending' OR embed='pending' THEN 1 ELSE 0 END) AS pending FROM members",
  )
  const smtp = s.smtp
  return {
    inviteUrl: s.inviteUrl,
    analytics: await analyticsSetting(env),
    list,
    counts,
    offset,
    keyCount: s.keys?.length || 0,
    fileCount: s.invitationList?.reduce((n, block) => n + block.count, 0) || 0,
    usedCount: s.keys?.length
      ? (
          await one<{ n: number }>(
            env,
            'SELECT COUNT(*) AS n FROM json_each(?) AS codes WHERE EXISTS (SELECT 1 FROM members WHERE used_invite=codes.value)',
            JSON.stringify(s.keys),
          )
        )?.n
      : 0,
    reusable: !!s.reusable,
    smtp: smtp
      ? { host: smtp.host, port: smtp.port, username: smtp.username, from: smtp.from }
      : null,
  }
}

export async function accountInfo(
  req: Request,
  env: Env,
  user: Awaited<ReturnType<typeof viewer>>,
) {
  const s = await settings(env)
  const common = publicPolicy(s, !user)
  if (!user) return privateReply(common)
  if (user.role === 'admin' && !user.hasPassword)
    return privateReply({ ...common, user: { ...user, hasPassword: false, setup: true } })
  const links = await linksFor(env, user.id)
  const flags = await one<{ hasPassword: number; recovered: number }>(
    env,
    'SELECT password_hash IS NOT NULL AS hasPassword, EXISTS(SELECT 1 FROM tickets WHERE k=? AND v=? AND expires>?) AS recovered FROM members WHERE id=?',
    'recovery:' + tokenKey(req),
    user.id,
    Date.now(),
    user.id,
  )
  return within(
    env,
    false,
    async () => {
      const connections = await connectionInfo()
      const [card, keys, avatar, weatherEnabled] = await Promise.all([
        profile(),
        shortcutKeys(env, user.id),
        readAvatar(env, user.id),
        hasWeather(env, user.id),
      ])

      const admin = user.role === 'admin' ? await adminInfo(env, req, s) : undefined
      return privateReply({
        ...common,
        user: { ...user, hasPassword: !!flags?.hasPassword, recovered: !!flags?.recovered },
        connections,
        weatherEnabled,
        devices: deviceStatus(keys),
        avatar: avatar && 'data:' + avatar.type + ';base64,' + avatar.base64,
        card,
        admin,
      })
    },
    user.id,
    links,
  )
}
