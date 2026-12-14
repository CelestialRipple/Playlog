import { switchActivity, switchFeed, nintendoHistory } from '../nintendo-history.ts'
import { nintendo } from '../nintendo.ts'
import { InvalidConnection } from '../psn-input.ts'
import { request } from '../http.ts'
import { switchPresence } from '../games.ts'
import type { GameProvider } from './contract.ts'

export const nintendoSwitch = {
  parse(id) {
    const key = id.match(
      /^(?:https:\/\/nxapi-presence\.fancy\.org\.uk\/api\/presence\/)?([a-f0-9]{16})\/?$/i,
    )?.[1]
    if (!key) throw new InvalidConnection('请输入 nxapi 的公开状态链接或 16 位标识。')
    return {
      id: 'https://nxapi-presence.fancy.org.uk/api/presence/' + key.toLowerCase(),
      secret: '',
    }
  },
  async verify(account) {
    if (account.secret && (await switchFeed(account, false)).historyFailed)
      throw new InvalidConnection('Nintendo Store 暂时无法同步，请检查登录授权。')
    if (account.id) switchPresence(await (await request(account.id)).json(), Date.now())
    return account
  },
  present: switchActivity,
  managesPresence: true,
  managesHistory: true,
  canPoll: (a) => !!a.id,
  canSync: (a) => !!a.secret,
  async getPresence(account, snapshot = false) {
    const live = await nintendo(account.id, snapshot)
    return {
      presence: live.presence,
      observed: live.history,
      failed: live.failed,
      checkedAt: live.checkedAt,
    }
  },
  async getHistory(account, { snapshot = false, force }) {
    const past = account.secret ? await nintendoHistory(account, snapshot, force) : undefined
    return {
      history: past?.value ?? account.imported ?? [],
      stale: !!past?.stale,
      historyFailed: !!past?.stale,
      historyConnected: !!account.secret || !!account.imported,
      historyImported: !!account.imported,
    }
  },
} satisfies GameProvider
