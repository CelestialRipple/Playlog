import { epicFeed, epicGames, epicHistoryKey } from '../epic.ts'
import { InvalidConnection } from '../psn-input.ts'
import type { Registry } from './contract.ts'

export const epic = {
  parse(id, secret) {
    const profile =
      id.match(
        /^https:\/\/store\.epicgames\.com\/(?:[a-z-]+\/)?u\/([a-f0-9]{32})(?:\/[^?#]*)?(?:[?#].*)?$/i,
      )?.[1] || id
    if (!/^[a-f0-9]{32}$/i.test(profile))
      throw new InvalidConnection('请填写 32 位 Epic 账号 ID 或 Epic 商店的个人档案链接。')
    if (!/^[\x21-\x7e]{8,1024}$/.test(secret))
      throw new InvalidConnection('请填写 egdata 项目 API Key。')
    return { id: profile.toLowerCase(), secret }
  },
  async verify(account) {
    await epicGames(account)
    return account
  },
  managesHistory: true,
  historyKey: epicHistoryKey,
  getHistory: (account, { snapshot = false, force }) => epicFeed(account, snapshot, force),
} satisfies Registry['epic']
