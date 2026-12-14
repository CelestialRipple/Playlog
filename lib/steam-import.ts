import { steamGame, type SteamApp } from './games.ts'
import { newest, type Game } from './types.ts'

// This is the entire import format. Never serialize VDF entries or the account.
export type SteamPlay = {
  appid: number
  name: string
  minutes: number
  last?: number
  category: string
  software: boolean
}

export function steamPlays(apps: SteamApp[], web: Pick<Game, 'id'>[], cached: Game[]) {
  const seen = new Set(web.map((g) => g.id))
  const names = new Map(cached.map((g) => [g.id, g]))
  const plays: SteamPlay[] = []
  for (const app of apps) {
    const id = 'steam-' + app.appid
    const minutes = app.playtime_forever
    if (
      seen.has(id) ||
      !minutes ||
      minutes < 1 ||
      ['config', 'dlc', 'depot'].includes(app.appType || '')
    )
      continue
    const game = names.get(id)
    const name = (game?.name || app.name || 'Steam App ' + app.appid).trim()
    const type = app.appType || game?.facts?.应用类型
    const software =
      !!game?.software || ['software', 'application', 'tool', 'video', 'music'].includes(type || '')
    const demo = type === 'demo' || /试玩|体验版|\bdemo\b/i.test(name)
    const category = software
      ? demo
        ? '工具试玩版'
        : '工具或应用'
      : demo
        ? '试玩版'
        : type === 'beta' || /测试版|\bbeta\b/i.test(name)
          ? '测试版'
          : /序章|\bprologue\b/i.test(name)
            ? '序章'
            : '游戏'
    plays.push({ appid: app.appid, name, minutes, last: app.rtime_last_played, category, software })
    seen.add(id)
  }
  return plays
}

export function withSteamPlays(history: Game[], plays: SteamPlay[]) {
  const all = new Map(history.map((g) => [g.id, g]))
  for (const play of plays) {
    const game = steamGame({
      appid: play.appid,
      name: play.name,
      playtime_forever: play.minutes,
      rtime_last_played: play.last,
      source: 'Steam 库外导入',
      appType: play.category,
    })
    const live = all.get(game.id)
    if (!live) all.set(game.id, { ...game, software: play.software })
    else
      all.set(game.id, {
        ...live,
        minutes: Math.max(live.minutes || 0, play.minutes),
        date: (live.date || '') > (game.date || '') ? live.date : game.date,
        unplayed: false,
      })
  }
  return newest([...all.values()])
}
