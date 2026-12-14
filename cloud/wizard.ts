import { stripVTControlCharacters } from 'node:util'
import { deploymentConfig, localDb } from './project.ts'

type Account = { id: string; name: string }
type Target = ReturnType<typeof deploymentConfig> & {
  owner: string
  ready: boolean
  accountId?: string
  publicSettings?: Record<string, string>
}
type Options = {
  accounts: Account[]
  targets: Target[]
  env: Record<string, string | undefined>
  ask: (label: string) => Promise<string>
  print: (line: string) => void
  zh: boolean
  admin: boolean
}
const ownerId = /^[a-z][a-z0-9_-]{2,29}$/
const subdomain = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function workerMissing(
  name: string,
  failure: { status: number; stdout?: string; stderr?: string },
) {
  const message = stripVTControlCharacters((failure.stderr || '') + (failure.stdout || ''))
  return failure.status === 1 && message.includes('Worker "' + name + '" not found.')
}

export function siteAddress(input: string, worker: string) {
  const host = input
    .toLowerCase()
    .replace(/^https:\/\//, '')
    .replace(/\/$/, '')
  if (!input.includes('/') && subdomain.test(host)) return `https://${worker}.${host}.workers.dev`
  const parts = host.split('.')
  if (parts.length < 2 || !parts.every((part) => subdomain.test(part)) || host.length > 253) return
  if (host === 'workers.dev') return
  if (host.endsWith('.workers.dev')) {
    if (parts.length === 3) return `https://${worker}.${host}`
    if (parts.length !== 4 || parts[0] !== worker) return
  } else if (!/^https:\/\//i.test(input) || !/^[a-z]{2,}$/.test(parts.at(-1)!)) return
  return 'https://' + host
}

export function readTarget(name: string, json: string): Target {
  const target = JSON.parse(json)
  const { database, id, owner, ready, accountId } = target
  if (
    name !== target.name ||
    typeof database !== 'string' ||
    !database ||
    typeof id !== 'string' ||
    !id ||
    id === localDb ||
    typeof owner !== 'string' ||
    !ownerId.test(owner) ||
    typeof ready !== 'boolean' ||
    (accountId != null && (typeof accountId !== 'string' || !/^[a-f0-9]{32}$/i.test(accountId)))
  )
    throw Error('Invalid target.json. Restore a backup before deploying.')
  deploymentConfig({ PLAYLOG_WORKER: name, PLAYLOG_DATABASE: database, PLAYLOG_D1_ID: id })
  return target
}

export async function planDeployment({ accounts, targets, env, ask, print, zh, admin }: Options) {
  const t = (en: string, cn: string) => (zh ? cn : en)
  async function field(label: string, fallback = '', valid = (s: string) => Boolean(s)) {
    for (;;) {
      const answer =
        (await ask(label + (fallback ? ` [${fallback}]` : '') + ' › ')).trim() || fallback
      if (valid(answer)) return answer
      print(t('Invalid value. Try again.', '输入有误，请重试。'))
    }
  }
  async function select(label: string, items: string[], first = '') {
    items.forEach((item, i) => print(`  ${i + 1}. ${item}`))
    const n = await field(label, first, (s) => /^[1-9]\d*$/.test(s) && Number(s) <= items.length)
    return Number(n) - 1
  }

  const sites = targets.map((s) => s.name + (s.ready ? '' : t(' (incomplete)', '（未完成）')))
  if (admin && !sites.length) throw Error(t('Restore target.json first.', '请先恢复 target.json。'))
  const saved = sites.length
    ? targets[
        await select(
          t('Choose a site', '选择站点'),
          admin ? sites : [...sites, t('Create a new site', '创建新站点')],
          sites.length === 1 ? '1' : '',
        )
      ]
    : undefined
  if (saved && !saved.ready)
    throw Error(
      t(
        'Incomplete setup. Inspect D1, Worker and saved keys before retrying.',
        '上次部署未完成，请先核对 D1、Worker 和密钥状态。',
      ),
    )
  const action = admin ? 'admin' : saved ? 'deploy' : 'setup'
  const pinned = env.CLOUDFLARE_ACCOUNT_ID || env.CF_ACCOUNT_ID
  if (
    env.CLOUDFLARE_ACCOUNT_ID &&
    env.CF_ACCOUNT_ID &&
    env.CLOUDFLARE_ACCOUNT_ID !== env.CF_ACCOUNT_ID
  )
    throw Error(t('Conflicting Cloudflare account IDs.', '配置了两个不同的 Cloudflare 账号 ID。'))
  if (pinned && saved?.accountId && pinned !== saved.accountId)
    throw Error(
      t('The configured account differs from the saved site.', '配置的账号与已有站点不符。'),
    )
  const accountId = saved?.accountId || pinned
  const choices = accounts.filter((a) => !accountId || a.id === accountId)
  if (!choices.length)
    throw Error(
      t(
        'No matching Cloudflare account. Check Wrangler login.',
        '没有可用的 Cloudflare 账号，请检查 Wrangler 登录状态。',
      ),
    )
  const label = (a: Account) => `${a.name.replace(/\p{C}/gu, '')} (…${a.id.slice(-6)})`
  const account =
    choices.length === 1
      ? choices[0]
      : choices[await select(t('Cloudflare account', '选择 Cloudflare 账号'), choices.map(label))]
  print('Cloudflare · ' + label(account))

  if (!saved && env.PLAYLOG_D1_ID)
    throw Error(
      t(
        'Clear PLAYLOG_D1_ID for a new database or use cloud:setup with an empty D1.',
        '新建数据库请留空 PLAYLOG_D1_ID。已有专用空库请使用 cloud:setup。',
      ),
    )
  const suggested = env.PLAYLOG_WORKER || 'playlog'
  const worker =
    saved?.name ||
    (await field(
      t(
        'Worker name (3–60 lowercase letters, digits or hyphens)',
        'Worker 名称（3–60 位，小写字母开头，可含数字和短横线）',
      ),
      targets.some((s) => s.name === suggested) ? '' : suggested,
      (s) => /^[a-z][a-z0-9-]{1,58}[a-z0-9]$/.test(s) && !targets.some((site) => site.name === s),
    ))
  const database =
    saved?.database || (worker === suggested && env.PLAYLOG_DATABASE) || worker + '-db'
  const config = {
    PLAYLOG_WORKER: worker,
    PLAYLOG_DATABASE: database,
    PLAYLOG_D1_ID: saved?.id || '',
  }
  deploymentConfig(config)
  const prior = saved?.publicSettings
  const configured = env.NEXT_PUBLIC_SITE_URL || ''
  const defaultURL =
    prior?.NEXT_PUBLIC_SITE_URL || (worker === suggested && siteAddress(configured, worker)) || ''
  if (!defaultURL)
    print(
      t(
        'Find your subdomain under Workers & Pages at https://dash.cloudflare.com/ (e.g. alex for alex.workers.dev).',
        '在 https://dash.cloudflare.com/ 的 Workers 和 Pages 查看子域名。例：alex.workers.dev 填 alex。',
      ),
    )
  const origin = siteAddress(
    await field(
      t('workers.dev subdomain or bound HTTPS site URL', 'workers.dev 子域名或已绑定的 HTTPS 网址'),
      defaultURL,
      (s) => Boolean(siteAddress(s, worker)),
    ),
    worker,
  )!
  const owner =
    saved?.owner ||
    (await field(
      t(
        'Permanent admin ID (3–30, start with a lowercase letter)',
        '管理员 ID（固定，3–30 位，小写字母开头）',
      ),
      env.NEXT_PUBLIC_ADMIN_USERNAME || 'owner',
      (s) => ownerId.test(s),
    ))
  const zone =
    env.NEXT_PUBLIC_TIME_ZONE ||
    prior?.NEXT_PUBLIC_TIME_ZONE ||
    Intl.DateTimeFormat().resolvedOptions().timeZone ||
    'UTC'
  new Intl.DateTimeFormat('en', { timeZone: zone })
  const settings = {
    ...config,
    CLOUDFLARE_ACCOUNT_ID: account.id,
    NEXT_PUBLIC_SITE_URL: origin,
    NEXT_PUBLIC_ADMIN_USERNAME: owner,
    NEXT_PUBLIC_PROFILE_NAME:
      env.NEXT_PUBLIC_PROFILE_NAME || prior?.NEXT_PUBLIC_PROFILE_NAME || owner,
    NEXT_PUBLIC_TIME_ZONE: zone,
    NEXT_PUBLIC_BLOG_URL: env.NEXT_PUBLIC_BLOG_URL ?? prior?.NEXT_PUBLIC_BLOG_URL ?? '',
    NEXT_PUBLIC_SOURCE_URL: env.NEXT_PUBLIC_SOURCE_URL ?? prior?.NEXT_PUBLIC_SOURCE_URL ?? '',
    NEXT_PUBLIC_SHORTCUT_URL: env.NEXT_PUBLIC_SHORTCUT_URL ?? prior?.NEXT_PUBLIC_SHORTCUT_URL ?? '',
  }
  const summary = {
    setup: t(
      'Create Worker and D1, deploy and issue an admin code',
      '创建 Worker 和 D1，部署并生成管理员授权码',
    ),
    deploy: t(
      'Apply migrations and update the Worker, keeping existing secrets',
      '迁移数据库并更新 Worker，保留已有密钥',
    ),
    admin: t('Apply migrations and replace the admin code', '迁移数据库并替换管理员授权码'),
  }
  print(
    `\n${summary[action]}\n  Cloudflare  ${label(account)}\n  Worker      ${worker}\n  D1          ${database}\n  URL         ${origin}\n  Admin       ${owner}\n  TZ          ${zone}`,
  )
  print(
    t('This uses your Cloudflare plan and quotas.', '本次操作会使用该账号的 Cloudflare 套餐额度。'),
  )
  const confirmation = await ask(t('Continue? [y/N] ', '确认继续？[y/N] '))
  if (!/^(?:y|yes|是)$/i.test(confirmation.trim())) return null
  return { action, settings }
}
