import 'server-only'
import { accounts, changeAccount, connectionInfo, type Account } from './accounts.ts'
import { exchangePsnLogin } from './psn-session.ts'
import { connectHistory, importHistory, nintendoHistory } from './nintendo-history.ts'
import { providers } from './providers/registry.ts'
import { request } from './http.ts'
import { parseCollection, parseRss } from './movies.ts'
import { optionalAccountId, sources, type Source } from './types.ts'

import { InvalidConnection, psnInput } from './psn-input.ts'
export { InvalidConnection }

export function candidate(source: Source, rawId: unknown, rawSecret: unknown): Account {
  if ((source === 'switch' || source === 'douban') && rawSecret === undefined) rawSecret = ''
  if (optionalAccountId(source) && rawId === undefined) rawId = ''
  if (typeof rawId !== 'string' || typeof rawSecret !== 'string')
    throw new InvalidConnection('请填写连接信息。')
  const id = rawId.trim()
  const secret = rawSecret.trim()
  if (source === 'douban') {
    const user =
      id.match(/^https:\/\/(?:www|movie)\.douban\.com\/people\/([\w-]+)(?:\/.*)?$/)?.[1] || id
    if (!/^[\w-]{1,80}$/.test(user)) throw new InvalidConnection('请输入豆瓣 ID 或个人主页链接。')
    return { id: user, secret: '' }
  }
  return providers[source].parse(id, secret)
}

async function verify(source: Source, account: Account) {
  if (source !== 'douban') return providers[source].verify(account)
  try {
    const r = await request(`https://movie.douban.com/people/${account.id}/collect`)
    parseCollection(await r.text(), '看过')
  } catch {
    const feed = await request(
      `https://www.douban.com/feed/people/${account.id}/interests?cat=movie`,
    )
    if (!parseRss(await feed.text()).length) throw new Error('No feed')
  }
  return account
}

export async function connect(input: {
  source?: Source
  action?: string
  id?: unknown
  secret?: unknown
  psnMethod?: unknown
  history?: unknown
}) {
  const { source, action } = input ?? {}
  if (!source || !sources.includes(source)) throw new InvalidConnection('未知平台。')
  if (source === 'switch' && action === 'refresh-history') {
    const nx = (await accounts()).switch
    if (!nx?.secret) throw new InvalidConnection('请先连接 Nintendo Store。')
    const result = await nintendoHistory(nx, false, true)
    if (result.stale || !result.value)
      throw new InvalidConnection('本次同步未完成，已保留上次记录。请稍后重试。')
  } else if (source === 'switch' && action === 'import-history') {
    const current = (await accounts()).switch
    if (current?.secret) throw new InvalidConnection('已连接 Nintendo Store，无需导入历史。')
    if (current?.imported) throw new InvalidConnection('已导入过历史。请先移除旧记录，再重新导入。')
    await changeAccount('switch', {
      id: current?.id || '',
      secret: '',
      imported: importHistory(input.history),
    })
  } else if (source === 'switch' && (action === 'save-history' || action === 'remove-history')) {
    const current = (await accounts()).switch
    if (action === 'save-history')
      await changeAccount('switch', await connectHistory(input.secret, current))
    else if (current?.secret || current?.imported)
      await changeAccount('switch', current.id ? { id: current.id, secret: '' } : null)
  } else if (action === 'disconnect') await changeAccount(source, null)
  else if (action === 'restore') await changeAccount(source, undefined)
  else if (action === 'save' || action === 'test') {
    const login =
      action === 'save' && source === 'psn' ? psnInput(input.secret, input.psnMethod) : undefined
    const account =
      action === 'save'
        ? candidate(source, input.id, login?.value ?? input.secret)
        : (await accounts())[source]
    if (!account) throw new InvalidConnection('请先配置连接。')
    let verified: Account
    try {
      if (login?.npsso && account.revision)
        account.secret = await exchangePsnLogin(login.value, account.revision)
      verified = await verify(source, account)
    } catch (error) {
      if (error instanceof InvalidConnection) throw error
      if (source === 'psn')
        throw new InvalidConnection('PSN 令牌验证未完成。请检查本机网络与索尼登录服务后重试。')
      throw new InvalidConnection('无法验证。请检查授权、账号可见范围和网络，再试一次。')
    }
    if (action === 'save' && source === 'switch') {
      const existing = (await accounts()).switch
      if (existing?.secret || existing?.imported) verified = { ...existing, id: verified.id }
    }
    if (action === 'save') await changeAccount(source, verified)
  } else throw new InvalidConnection('不支持的操作。')
  return connectionInfo()
}
