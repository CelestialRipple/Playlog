import { type InvitationList, matchesInvitation } from '../invitation-file.ts'
import type { SMTP } from '../mail.ts'
import type { Env } from '../runtime.ts'
import { one, unseal, db, seal, Problem, validId, owner, field, mac } from '../secure.ts'

type Registration = 'password' | 'email' | 'both'

export type Settings = {
  method?: Registration
  open: boolean
  invite: boolean
  inviteUrl?: string
  keys?: string[]
  invitationList?: InvitationList
  reusable?: boolean
  smtp?: SMTP
}

export const registration = (s: Settings): Registration =>
  s.method ?? (s.smtp ? 'email' : 'password')

// Project the response explicitly. Settings can contain SMTP credentials and invitation hashes.
export function publicPolicy(s: Settings, guest: boolean) {
  const common = { open: s.open, invite: s.invite, mailReady: !!s.smtp, method: registration(s) }
  if (guest && s.open && s.invite && s.inviteUrl) return { ...common, inviteUrl: s.inviteUrl }
  return common
}

export async function settings(env: Env): Promise<Settings> {
  const row = await one<{ v: string }>(env, "SELECT v FROM site WHERE k='settings'")
  return row ? unseal<Settings>(env, 'settings', row.v) : { open: false, invite: false }
}

export function saveSettings(env: Env, s: Settings) {
  return db(
    env,
    "INSERT OR REPLACE INTO site(k,v) VALUES('settings',?)",
    seal(env, 'settings', s),
  ).run()
}

export async function checkRegistration(env: Env, s: Settings, id: string, invite: unknown) {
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

export function invitationUrl(value: unknown) {
  const input = field(value, 2048)
  if (!input) return undefined
  if (/^https:\/\/[^/\s]/i.test(input) && URL.canParse(input)) {
    const url = new URL(input)
    if (!url.username && !url.password && url.href.length <= 2048) return url.href
  }
  throw new Problem('请填写不含账号密码的 HTTPS 注册码链接。')
}
