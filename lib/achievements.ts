import 'server-only'
import { accounts } from './accounts.ts'
import { getActivity } from './activity.ts'
import { providers } from './providers/registry.ts'
import type { Extra, ProgressMap } from './types.ts'
export { steamProgress, readSteamBadges } from './providers/steam.ts'
export { psnProgress } from './providers/playstation.ts'
export { xboxProgress } from './games.ts'

// Filter against the configured account's library before any provider call.
export async function achievements(
  requested?: string[],
  config?: Awaited<ReturnType<typeof accounts>>,
): Promise<ProgressMap> {
  const settings = config ?? (await accounts())
  const { feeds } = await getActivity(true, settings)
  const result: ProgressMap = {}
  const wanted = requested && new Set(requested)
  await Promise.all(
    feeds.map(async (feed) => {
      const platform = feed.platform
      const account = settings[platform]
      const provider = providers[platform]
      if (!feed.history.length) return
      const selected = wanted
        ? feed.history.filter((g) => wanted.has(g.id))
        : feed.history.slice(0, 24)
      if (!selected.length) return
      if (!account || !provider.getAchievements) {
        for (const item of selected) if (item.progress) result[item.id] = item.progress
        return
      }

      const progress = await provider.getAchievements({ account, selected, history: feed.history })
      for (const game of selected) if (progress[game.id]) result[game.id] = progress[game.id]
    }),
  )
  return result
}

export async function gameDetails(id: string): Promise<Extra | undefined> {
  const config = await accounts()
  const { feeds } = await getActivity(true, config)
  for (const { history, platform } of feeds) {
    const game = history.find((g) => g.id === id && g.platform === platform)
    if (!game) continue
    const account = config[platform]
    const { getDetails } = providers[platform]
    if (!account || !getDetails) return { progress: game.progress }
    return getDetails({
      account,
      history,
      game,
      titleId: id.slice(platform.length + 1),
      selected: [game],
    })
  }
}
