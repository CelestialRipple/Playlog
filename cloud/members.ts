import { siteOrigin } from '../lib/site-config.ts'
import { requestLocale } from '../lib/locale.ts'
import { registrationNoticeVersion } from '../lib/registration.ts'
import {
  matchesInvitation,
  publishInvitations,
  readInvitationList,
  stageInvitations,
  type InvitationList,
} from './invitation-file.ts'
import { randomBytes } from 'node:crypto'
import {
  db,
  one,
  many,
  mac,
  digest,
  owner,
  member,
  random,
  validId,
  field,
  limit,
  privateReply,
  Problem,
  seal,
  unseal,
  readInput,
  type Member,
} from './secure.ts'
import { passwordLogin, changePassword, hashProof } from './passwords.ts'
import { issuePicture, checkPicture } from './captcha.ts'
import { mail, testSMTP, email, smtpConfig, type SMTP } from './mail.ts'
import { linksFor, within, connectionInfo, type Env } from './runtime.ts'
import { currentApp } from '../experiments/apple-presence/worker.ts'
import { manageConnection } from './providers.ts'
import { readAvatar, saveAvatar } from './avatar.ts'
import { analyticsSetting, saveAnalytics } from './web-analytics.ts'
import { deviceStatus, manageShortcut, shortcutKeys } from './shortcuts.ts'
import { parseCard, cardKey } from '../lib/gamecard.ts'
import { profile } from './gamecard.ts'
import { put, safeJSON } from './runtime.ts'

const day = 86400000
const cookie = '__Host-playlog'
const tokenKey = (req: Request) =>
  'session:' +
  digest(req.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-playlog=([\w-]{43})(?:;|$)/)?.[1] || '')
const sessionCookie = (token: string) =>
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
async function ticket(env: Env, k: string, v: string, ttl: number) {
  await db(
    env,
    'INSERT OR REPLACE INTO tickets(k,v,expires) VALUES(?,?,?)',
    k,
    v,
    Date.now() + ttl,
  ).run()
}
async function login(env: Env, id: string, recovery = false) {
  const token = random()
  await ticket(env, 'session:' + digest(token), id, day * 14)
  if (recovery) await ticket(env, 'recovery:session:' + digest(token), id, 600000)
  await db(env, 'UPDATE members SET last_login=? WHERE id=?', Date.now(), id).run()
  const setup =
    id === owner &&
    !!(await one(env, 'SELECT id FROM members WHERE id=? AND password_hash IS NULL', owner))
  return privateReply({ id, setup }, 200, sessionCookie(token))
}
type Registration = 'password' | 'email' | 'both'
type Settings = {
  method?: Registration
  open: boolean
  invite: boolean
  inviteUrl?: string
  keys?: string[]
  invitationList?: InvitationList
  reusable?: boolean
  smtp?: SMTP
}
const registration = (s: Settings): Registration => s.method ?? (s.smtp ? 'email' : 'password')
async function settings(env: Env): Promise<Settings> {
  const row = await one<{ v: string }>(env, "SELECT v FROM site WHERE k='settings'")
  return row ? unseal<Settings>(env, 'settings', row.v) : { open: false, invite: false }
}
function saveSettings(env: Env, s: Settings) {
  return db(
    env,
    "INSERT OR REPLACE INTO site(k,v) VALUES('settings',?)",
    seal(env, 'settings', s),
  ).run()
}
async function checkRegistration(env: Env, s: Settings, id: string, invite: unknown) {
  if (!s.open) throw new Problem('注册暂未开放。', 403)
  if (
    !validId(id) ||
    [
      owner,
      'admin',
      'root',
      'system',
      'playlog',
      'api',
      'support',
      'account',
      'settings',
      'login',
      'embed',
      'gamecard',
    ].includes(id)
  )
    throw new Problem(
      'ID 需为 3–30 位小写字母、数字、下划线或短横线，并以字母开头。此 ID 也可能为保留名称。',
    )
  if (!s.invite) return ''
  const code = field(invite)
  const hash = mac(env, 'invite:' + code)
  if (
    (!s.keys?.includes(hash) && !(await matchesInvitation(env, s.invitationList, code))) ||
    (!s.reusable && (await one(env, 'SELECT id FROM members WHERE used_invite=? LIMIT 1', hash)))
  )
    throw new Problem('注册码无效或已使用。', 403)
  return hash
}
type Input = Record<string, unknown>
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
async function authenticate(
  env: Env,
  body: Input,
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
function invitationUrl(value: unknown) {
  const input = field(value, 2048)
  if (!input) return undefined
  if (/^https:\/\/[^/\s]/i.test(input) && URL.canParse(input)) {
    const url = new URL(input)
    if (!url.username && !url.password && url.href.length <= 2048) return url.href
  }
  throw new Problem('请填写不含账号密码的 HTTPS 注册码链接。')
}

async function admin(env: Env, user: Member, s: Settings, body: Input) {
  if (user.role !== 'admin') throw new Problem('仅限管理员。', 403)
  if (body.action === 'invite-block') return stageInvitations(env, body.block)
  if (body.action === 'analytics') {
    await saveAnalytics(env, body)
  } else if (body.action === 'test-smtp') {
    await limit(env, 'smtp-test:' + user.id, 8, 600000)
    await testSMTP(smtpConfig(body, s.smtp))
  } else if (body.action === 'smtp') {
    const smtp = smtpConfig(body, s.smtp)
    await saveSettings(env, { ...s, smtp })
  } else if (body.action === 'policy') {
    if (body.inviteUrl !== undefined) s.inviteUrl = invitationUrl(body.inviteUrl)
    const raw = body.inviteKey ?? ''
    if (typeof raw !== 'string') throw new Problem('请每行填写一个注册码。')
    const codes = [
      ...new Set(
        raw
          .split(/\r?\n/)
          .map((c) => field(c))
          .filter(Boolean),
      ),
    ]
    if (codes.length > 200) throw new Problem('最多可设置 200 个注册码。')
    if (codes.some((code) => code.length < 6)) throw new Problem('每个注册码至少 6 个字符。')
    if (codes.length) {
      s.keys = [
        ...new Set([
          ...(body.append === true ? s.keys || [] : []),
          ...codes.map((c) => mac(env, 'invite:' + c)),
        ]),
      ]
      if (s.keys.length > 200) throw new Problem('最多可设置 200 个注册码。')
    }
    const previous = s.invitationList
    const replacing = body.inviteReceipts !== undefined
    if (replacing) s.invitationList = readInvitationList(env, body.inviteReceipts)
    else if (body.clearFile === true) delete s.invitationList
    if (body.invite === true && !s.keys?.length && !s.invitationList?.length)
      throw new Problem('请先设置注册码。')
    s.reusable = body.reusable === true
    const method = body.method ?? registration(s)
    if (method !== 'password' && method !== 'email' && method !== 'both')
      throw new Problem('请选择注册方式。')
    if (body.open === true && method !== 'password' && !s.smtp)
      throw new Problem('邮箱注册需要 SMTP，暂时不用邮件时请选择仅账号密码。')
    s.method = method
    s.open = body.open === true
    s.invite = body.invite === true
    if (replacing && s.invitationList)
      await publishInvitations(env, s.invitationList, seal(env, 'settings', s))
    else await saveSettings(env, s)
    if (previous && previous !== s.invitationList)
      await db(
        env,
        'DELETE FROM site WHERE k IN (SELECT value FROM json_each(?))',
        JSON.stringify(previous.map((b) => b.key)),
      ).run()
  } else if (body.action === 'manage') {
    const id = field(body.id)
    if (!validId(id) || id === owner) throw new Problem('无法修改此账号。')
    if (body.feature === 'disabled') {
      await db(
        env,
        "UPDATE members SET disabled=? WHERE id=? AND role='user'",
        body.enabled === true ? 1 : 0,
        id,
      ).run()
      if (body.enabled === true) {
        await db(env, "DELETE FROM tickets WHERE k LIKE 'session:%' AND v=?", id).run()
        await currentApp({ CURRENT: env.CURRENT, appOwner: id }, null)
      }
    } else {
      const feature = body.feature
      if (feature !== 'api' && feature !== 'embed') throw new Problem('无效的授权类型。')
      await db(
        env,
        'UPDATE members SET ' + feature + '=? WHERE id=?',
        body.enabled === true ? 'on' : 'off',
        id,
      ).run()
    }
  } else throw new Problem('未知操作。')
  return privateReply({ ok: true })
}
async function apply(env: Env, user: Member, s: Settings, body: Input) {
  const feature = body.feature
  if (feature !== 'api' && feature !== 'embed') throw new Problem('无效的申请。')
  const to = (await member(env, owner))?.email
  await limit(env, 'apply:' + user.id + ':' + feature, 3, 3600000)
  const claimed = await one(
    env,
    'UPDATE members SET ' +
      feature +
      "='pending' WHERE id=? AND " +
      feature +
      "='off' RETURNING id",
    user.id,
  )
  if (!claimed) throw new Problem('权限已开放或正在审核中。')
  if (!to || !s.smtp) return privateReply({ ok: true, queued: true })
  try {
    await mail(
      s.smtp,
      to,
      'Playlog 权限申请',
      '用户 ' +
        user.id +
        (user.email ? ' (' + user.email + ')' : '') +
        ' 申请开通' +
        (feature === 'api' ? '状态 API' : '网页嵌入') +
        '。\n登录管理页面审核 ' + siteOrigin + '/account#users',
    )
  } catch {
    await db(
      env,
      'UPDATE members SET ' + feature + "='off' WHERE id=? AND " + feature + "='pending'",
      user.id,
    ).run()
    throw new Problem('未能邮件通知管理员，请稍后再试。', 503)
  }
  return privateReply({ ok: true })
}

export async function accountRequest(
  req: Request,
  env: Env,
  ctx: { waitUntil(task: Promise<unknown>): void },
) {
  const user = await viewer(env, req)
  if (req.method === 'GET') {
    const s = await settings(env)
    const common = { open: s.open, invite: s.invite, mailReady: !!s.smtp, method: registration(s) }
    if (!user)
      return privateReply(
        s.open && s.invite && s.inviteUrl ? { ...common, inviteUrl: s.inviteUrl } : common,
      )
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
        const [card, keys, avatar] = await Promise.all([
          profile(),
          shortcutKeys(env, user.id),
          user.role === 'user' ? readAvatar(env, user.id) : undefined,
        ])
        let admin
        if (user.role === 'admin') {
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
          admin = {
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
        return privateReply({
          ...common,
          user: { ...user, hasPassword: !!flags?.hasPassword, recovered: !!flags?.recovered },
          connections,
          devices: deviceStatus(keys),
          avatar: avatar && 'data:image/jpeg;base64,' + avatar,
          card,
          admin,
        })
      },
      user.id,
      links,
    )
  }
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
  if (action === 'avatar' && user.role === 'user') {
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
