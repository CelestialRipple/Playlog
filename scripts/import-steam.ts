import { accounts } from '../lib/accounts.ts'
import { getActivity } from '../lib/activity.ts'
import { localSteam } from '../lib/steam-client.ts'
import { steamPlays } from '../lib/steam-import.ts'

const config = await accounts()
if (!config.steam) throw Error('请先在本机配置 Steam')
const steam = config.steam
async function snapshot(local: boolean) {
  process.env.PLAYLOG_LOCAL_SETTINGS = '1'
  process.env.PLAYLOG_STEAM_LOCAL = local ? 'on' : 'off'
  const activity = await getActivity(true, config)
  return activity.feeds.find((f) => f.platform === 'steam')?.history || []
}
const web = await snapshot(false)
const cached = await snapshot(true)
if (!web.length) throw Error('没有 Steam 网络游戏库缓存，无法核对库外项目')
const plays = steamPlays(await localSteam(steam.id), web, cached)
if (!plays.length) throw Error('没有可导入的 Steam 记录')
const counts: Record<string, number> = {}
for (const row of plays) counts[row.category] = (counts[row.category] || 0) + 1
console.log('Steam 库外快照', plays.length, counts)
