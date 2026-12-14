import type { Account } from '../accounts.ts'
import type { Feed, Game, Presence, ProgressMap, Extra, Platform, capabilities } from '../types.ts'
import { InvalidConnection } from '../psn-input.ts'
import { randomUUID } from 'node:crypto'

export type LiveReading = {
  presence: Presence
  observed?: Game[]
  failed?: boolean
  checkedAt?: number
}
export type HistoryOptions = { snapshot?: boolean; force?: boolean; previous?: Game[] }
export type Library = Pick<Feed, 'history'> &
  Partial<Omit<Feed, 'history' | 'configured' | 'platform' | 'presence'>>
type ProgressRequest = { account: Account; history: Game[]; selected: Game[] }
type DetailRequest = ProgressRequest & { game: Game; titleId: string }

export interface GameProvider {
  parse(id: string, secret: string): Account
  verify(account: Account): Promise<Account>
  getHistory(account: Account, opts: HistoryOptions): Promise<Library>
  getPresence?(account: Account, snapshot?: boolean): Promise<LiveReading>
  getAchievements?(request: ProgressRequest): Promise<ProgressMap>
  getDetails?(request: DetailRequest): Promise<Extra>
  // Apply the same display rules to fresh and previously cached games in each runtime.
  present?(feed: Feed, observed?: Game[]): Feed
  canPoll?(account: Account): boolean
  canSync?(account: Account): boolean
  // Providers with their own persistent catalog (e.g. Nintendo Store) own its cache.
  managesHistory?: boolean
  managesPresence?: boolean
}

export type Registry = {
  [P in Platform]: GameProvider &
    ((typeof capabilities)[P]['presence'] extends true
      ? Required<Pick<GameProvider, 'getPresence'>>
      : { getPresence?: never; managesHistory: true; historyKey(account: Account): string }) &
    ((typeof capabilities)[P]['achievements'] extends 'scan'
      ? Required<Pick<GameProvider, 'getAchievements' | 'getDetails'>>
      : object)
}

export function tokenAccount(id: string, secret: string): Account {
  if (!/^[\x21-\x7e]{8,4096}$/.test(secret))
    throw new InvalidConnection('请填写有效的密钥或令牌，不要包含空格。')
  return { id, secret, revision: randomUUID() }
}
