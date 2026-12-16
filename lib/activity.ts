import 'server-only'
import { accountKey } from './identity.ts'
export { accountKey }
import { accounts, type Account } from './accounts.ts'
import { keyFor, sample } from './cache.ts'
import { douban } from './douban.ts'
import { localSteamEnabled } from './steam-client.ts'
import { providers } from './providers/registry.ts'
import type { Library, LiveReading } from './providers/contract.ts'
import { cacheSeconds } from './sync-policy.ts'
import { platforms, type Activity, type Feed, type Game, type Platform } from './types.ts'

const unknown = { state: 'unknown' } as const

async function readLive(
  platform: Platform,
  account: Account,
  snapshot: boolean,
): Promise<LiveReading> {
  const provider = providers[platform]
  const read = provider.getPresence
  if (!read || provider.canPoll?.(account) === false) return { presence: unknown }
  if (provider.managesPresence) return read(account, snapshot)
  const live = await sample(
    keyFor(platform + '-status', accountKey(platform, account)),
    cacheSeconds.presence,
    async () => read(account),
    { disk: false, snapshot },
  )
  const failed = !!live.stale || !!live.value?.failed
  return {
    ...live.value,
    presence: failed ? unknown : (live.value?.presence ?? unknown),
    checkedAt: live.at,
    failed,
  }
}

// Preserve existing disk keys so upgrades can still display the last successful response.
export async function readLibrary(
  platform: Platform,
  account: Account,
  snapshot = false,
  force = false,
): Promise<Library> {
  const provider = providers[platform]
  if (provider.managesHistory) return provider.getHistory(account, { snapshot, force })
  const prefix =
    platform === 'steam'
      ? localSteamEnabled()
        ? 'steam-client-history'
        : 'steam-web-history'
      : platform + '-catalog'
  const result = await sample<Game[]>(
    keyFor(prefix, accountKey(platform, account)),
    cacheSeconds.history,
    async (previous) => {
      const library = await provider.getHistory(account, { previous, force })
      if (library.stale || library.failed) throw Error('History unavailable')
      return library.history
    },
    { snapshot, force },
  )
  const history = result.value ?? []
  return { history, stale: !!result.stale }
}

export async function readPlatform(
  platform: Platform,
  account: Account | null,
  snapshot: boolean,
): Promise<Feed> {
  if (!account)
    return {
      platform,
      configured: false,
      presence: unknown,
      history: [],
      stale: false,
      failed: false,
    }
  const [live, library] = await Promise.all([
    readLive(platform, account, snapshot),
    readLibrary(platform, account, snapshot),
  ])
  const feed: Feed = {
    ...library,
    platform,
    configured: true,
    presence: live.presence,
    checkedAt: live.checkedAt,
    failed: !!live.failed || !!library.failed,
    stale: !!library.stale,
  }
  return providers[platform].present?.(feed, live.observed) ?? feed
}

export async function getActivity(
  snapshot = false,
  config?: Awaited<ReturnType<typeof accounts>>,
): Promise<Activity> {
  const settings = config ?? (await accounts())
  const [feeds, movies] = await Promise.all([
    Promise.all(platforms.map((p) => readPlatform(p, settings[p], snapshot))),
    douban(settings.douban?.id, snapshot),
  ])
  return { feeds, douban: movies }
}
