import type { Env } from '../runtime.ts'
import {
  type Member,
  Problem,
  limit,
  field,
  mac,
  seal,
  db,
  validId,
  owner,
  privateReply,
  member,
  one,
} from '../secure.ts'
import { type Settings, saveSettings, invitationUrl, registration } from './policy.ts'
import { stageInvitations, readInvitationList, publishInvitations } from '../invitation-file.ts'
import { saveAnalytics } from '../web-analytics.ts'
import { testSMTP, smtpConfig, mail } from '../mail.ts'
import { currentApp } from '../../experiments/apple-presence/worker.ts'
import { siteOrigin } from '../../lib/site-config.ts'

export async function admin(env: Env, user: Member, s: Settings, body: Record<string, unknown>) {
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

export async function apply(env: Env, user: Member, s: Settings, body: Record<string, unknown>) {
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
        '。\n登录管理页面审核 ' +
        siteOrigin +
        '/account#users',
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
