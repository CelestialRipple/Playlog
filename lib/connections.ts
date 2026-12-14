import 'server-only'
import { randomUUID } from 'node:crypto'
import { accounts, changeAccount, connectionInfo, type Account } from './accounts.ts'
import { exchangePsnLogin, authorize } from './psn-session.ts'
import { getPsnGames, getPsnPresence } from './consoles.ts'
import { verifyXbox } from './xbox.ts'
import { connectHistory, switchFeed, importHistory, nintendoHistory } from './nintendo-history.ts'
import { epicGames } from './epic.ts'
import { getSteamPresence } from './steam.ts'
import { switchPresence } from './games.ts'
import { request } from './http.ts'
import { parseCollection, parseRss } from './movies.ts'
import { sources, type Source } from './types.ts'

import { InvalidConnection, psnInput } from './psn-input.ts'
export { InvalidConnection }

export function candidate(source: Source, rawId: unknown, rawSecret: unknown): Account {
  if ((source === 'switch' || source === 'douban') && rawSecret === undefined) rawSecret = ''
  if ((source === 'psn' || source === 'xbox') && rawId === undefined) rawId = ''
  if (typeof rawId !== 'string' || typeof rawSecret !== 'string')
    throw new InvalidConnection('请填写连接信息。')
  const input = rawId.trim()
  const id =
    source === 'steam'
      ? input.match(/^https:\/\/steamcommunity\.com\/profiles\/(\d{17})(?:[/?#].*)?$/i)?.[1] ||
        input
      : input
  const secret = rawSecret.trim()
  const revision = randomUUID()
  if (source === 'douban') {
    const user = id.match(/^https:\/\/(?:www|movie)\.douban\.com\/people\/([\w-]+)(?:\/.*)?$/)?.[1] || id
    if (!/^[\w-]{1,80}$/.test(user)) throw new InvalidConnection('请输入豆瓣 ID 或个人主页链接。')
    return { id: user, secret: '' }
  }
  if (source === 'epic') {
    const profile =
      id.match(
        /^https:\/\/store\.epicgames\.com\/(?:[a-z-]+\/)?u\/([a-f0-9]{32})(?:\/[^?#]*)?(?:[?#].*)?$/i,
      )?.[1] || id
    if (!/^[a-f0-9]{32}$/i.test(profile))
      throw new InvalidConnection('请填写 32 位 Epic 账号 ID 或 Epic 商店的个人档案链接。')
    if (!/^[\x21-\x7e]{8,1024}$/.test(secret))
      throw new InvalidConnection('请填写 egdata 项目 API Key。')
    return { id: profile.toLowerCase(), secret }
  }
  if (source === 'switch') {
    const key = id.match(
      /^(?:https:\/\/nxapi-presence\.fancy\.org\.uk\/api\/presence\/)?([a-f0-9]{16})\/?$/i,
    )?.[1]
    if (!key) throw new InvalidConnection('请输入 nxapi 的公开状态链接或 16 位标识。')
    return { id: 'https://nxapi-presence.fancy.org.uk/api/presence/' + key.toLowerCase(), secret: '' }
  }
  if (!/^[\x21-\x7e]{8,4096}$/.test(secret))
    throw new InvalidConnection('请填写有效的密钥或令牌，不要包含空格。')
  if (source === 'psn' && id && id !== 'me' && !/^\d{1,20}$/.test(id))
    throw new InvalidConnection('请输入数字 Account ID，或留空使用本人账号。')
  if (source === 'xbox' && id && !/^\d{1,20}$/.test(id))
    throw new InvalidConnection('请输入数字 XUID，或留空使用本人账号。')
  if (source === 'steam' && (!/^\d{17}$/.test(id) || !/^[a-f0-9]{32}$/i.test(secret)))
    throw new InvalidConnection('请检查 17 位 SteamID 和 32 位 Web API Key。')
  return { id: id || (source === 'psn' ? 'me' : ''), secret, revision }
}

async function verify(source: Source, account: Account) {
  if (source === 'switch') {
    if (account.secret) {
      const feed = await switchFeed(account, false)
      if (feed.historyFailed)
        throw new InvalidConnection('Nintendo Store 暂时无法同步，请检查登录授权。')
    }
    if (!account.id) return account
    const data = await (await request(account.id)).json()
    switchPresence(data, Date.now())
  } else if (source === 'steam') {
    await getSteamPresence(account)
  } else if (source === 'epic') {
    await epicGames(account)
  } else if (source === 'douban') {
    try {
      const r = await request(`https://movie.douban.com/people/${account.id}/collect`)
      parseCollection(await r.text(), '看过')
    } catch {
      const feed = await request(`https://www.douban.com/feed/people/${account.id}/interests?cat=movie`)
      if (!parseRss(await feed.text()).length) throw new Error('No feed')
    }
  } else if (source === 'psn') {
    const session = await authorize(account)
    try {
      await Promise.any([getPsnPresence(account), getPsnGames(account, true)])
    } catch {
      throw new InvalidConnection(
        'PSN 已授权，但无法读取在线状态和游戏记录。请检查网络与账户隐私设置，查询本人时将 Account ID 留空。',
      )
    }
    return { ...account, secret: session.refreshToken }
  } else {
    await verifyXbox(account)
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
