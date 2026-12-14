import type { Account } from './accounts.ts'
import type { Platform } from './types.ts'

export function accountKey(platform: Platform, account: Account) {
  if (platform === 'switch') return account.id
  if (account.revision) return account.revision
  if (platform === 'steam') return account.id
  return platform === 'psn' ? account.id + account.secret : account.secret + account.id
}
