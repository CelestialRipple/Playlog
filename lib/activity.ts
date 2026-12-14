import 'server-only'
import { demoActivity, demoMode } from './demo.ts'
import { accountKey } from './identity.ts'
export { accountKey }
import { accounts } from './accounts.ts'
import { keyFor, sample } from './cache.ts'
import { getPsnGames, getPsnPresence } from './consoles.ts'
import { getXboxGames, getXboxPresence } from './xbox.ts'
import { epicFeed } from './epic.ts'
import { switchFeed } from './nintendo-history.ts'
import { douban } from './douban.ts'
import { localSteamEnabled } from './steam-client.ts'
import { getSteamGames, getSteamPresence, steamTitle } from './steam.ts'
import type { Activity, Feed, Game, Platform, Presence } from './types.ts'

function empty(platform: Platform): Feed {
  return {
    platform,
    configured: false,
    presence: { state: 'unknown' },
    history: [],
    stale: false,
    failed: false,
  }
}

async function readPlatform(
  platform: Platform,
  account: string,
  presence: () => Promise<Presence>,
  games: () => Promise<Game[]>,
  snapshot: boolean,
): Promise<Feed> {
  if (!account) return empty(platform)
  const [live, history] = await Promise.all([
    sample(keyFor(platform + '-status', account), platform === 'xbox' ? 180 : 60, presence, {
      disk: false,
      snapshot,
    }),
    sample(
      keyFor(
        platform === 'steam'
          ? localSteamEnabled()
            ? 'steam-client-history'
            : 'steam-web-history'
          : platform + '-catalog',
        account,
      ),
      900,
      games,
      { snapshot },
    ),
  ])
  return {
    platform,
    configured: true,
    checkedAt: live.at,
    presence: (!live.stale && live.value) || { state: 'unknown' },
    history: platform === 'steam' ? (history.value || []).map(steamTitle) : history.value || [],
    failed: Boolean(live.stale),
    stale: Boolean(history.stale),
  }
}

export async function getActivity(
  snapshot = false,
  config?: Awaited<ReturnType<typeof accounts>>,
): Promise<Activity> {
  if (demoMode) return demoActivity()
  const { steam, switch: nx, psn, xbox, epic, douban: films } = config || (await accounts())
  const [valve, nintendoFeed, sony, ms, epicHistory, movies] = await Promise.all([
    steam
      ? readPlatform(
          'steam',
          accountKey('steam', steam),
          () => getSteamPresence(steam),
          () => getSteamGames(steam),
          snapshot,
        )
      : empty('steam'),
    nx ? switchFeed(nx, snapshot) : empty('switch'),
    psn
      ? readPlatform(
          'psn',
          accountKey('psn', psn),
          () => getPsnPresence(psn),
          () => getPsnGames(psn),
          snapshot,
        )
      : empty('psn'),
    xbox
      ? readPlatform(
          'xbox',
          accountKey('xbox', xbox),
          () => getXboxPresence(xbox),
          () => getXboxGames(xbox),
          snapshot,
        )
      : empty('xbox'),
    epic ? epicFeed(epic, snapshot) : empty('epic'),
    douban(films?.id, snapshot),
  ])
  return { feeds: [valve, nintendoFeed, sony, ms, epicHistory], douban: movies }
}
