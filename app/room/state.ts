import { browserText } from '../../lib/i18n.ts'
import {
  gameActive,
  hasPresence,
  visibleApp,
  type LivePlatform,
  type Feed,
  type AppEvent,
} from '../../lib/types.ts'
export type Mode = LivePlatform | 'iPhone' | 'Mac'
export const modes: Record<Mode, string> = {
  psn: 'PS5 Pro',
  switch: 'Switch 2',
  xbox: 'Xbox',
  steam: 'Steam',
  iPhone: 'iPhone',
  Mac: 'Mac',
}

export function appAge(at: string, now: number) {
  const tr = browserText()

  const minutes = Math.floor((now - Date.parse(at)) / 60000)
  if (minutes >= 60) return Math.floor(minutes / 60) + tr(' 小时前')
  return minutes < 1 ? tr('刚刚') : minutes + tr(' 分钟前')
}

export function roomState(
  feeds: Feed[],
  event: AppEvent | undefined,
  now: number,
  preview?: Mode,
  initializing = false,
) {
  if (initializing && !preview) return { mode: null, game: undefined, live: false, app: undefined }
  // History age is independent of presence. Expired live reads arrive as unknown.
  const devices = feeds.filter(
    (f): f is Feed & { platform: LivePlatform } => !f.failed && hasPresence(f.platform),
  )
  const online = devices.filter((f) => gameActive([f]))
  const current =
    online.find((f) => f.presence.state === 'playing' && f.presence.current) ?? online[0]
  const app = current ? undefined : visibleApp(event, now)
  const away = devices.find((f) => f.presence.state === 'away')
  const mode = preview ?? current?.platform ?? app?.device ?? away?.platform ?? 'psn'
  const feed = feeds.find((f) => f.platform === mode)
  const live =
    feed?.presence.state === 'playing' && online.some((f) => f === feed)
      ? feed.presence.current
      : undefined
  const saved = live && feed?.history.find((g) => g.id === live.id)
  const history = feed?.history.filter((g) => !g.unplayed && !g.software)
  const last = (mode === 'psn' && history?.find((g) => g.device?.includes('PS5'))) || history?.[0]
  const game = live
    ? {
        ...saved,
        ...live,
        name: mode === 'steam' && saved?.name ? saved.name : live.name,
        cover: live.cover || saved?.cover,
        banner: live.banner || saved?.banner,
      }
    : last
  return { mode, game, live: !!live, app: app?.device === mode ? app : undefined }
}

// A Shortcut reports a single event. It never proves the device is still online.
export function islandState(feeds: Feed[], event: AppEvent | undefined, now: number) {
  const devices = feeds.filter((f) => hasPresence(f.platform) && f.configured)
  const online = devices.filter((f) => !f.failed && gameActive([f]))
  const app = online.length ? undefined : visibleApp(event, now)
  const summary =
    online.length || app ? online : devices.filter((f) => !f.failed && f.presence.state === 'away')
  const offline =
    devices.length > 0 && devices.every((f) => !f.failed && f.presence.state === 'offline')
  return { summary, app, offline }
}
