import {
  capabilities,
  platforms,
  type Game,
  type Feed,
  type Activity,
  type Progress,
  type MusicLibrary,
} from '../../lib/types.ts'
import { weatherTypes } from '../../app/room/weather.ts'

export const sizes = [0, 30, 150, 1000, 3000] as const
export const devices = ['psn', 'switch', 'steam', 'xbox', 'iPhone', 'Mac'] as const
export const states = ['playing', 'online', 'away', 'offline', 'failed'] as const
export const awards = ['mixed', 'complete', 'partial', 'unknown'] as const
export const lighting = ['auto', 'noon', 'sunset', 'night'] as const
export const preferenceKey = 'playlog_mock_view'
export const hours = { auto: undefined, noon: 12, sunset: 17.7, night: 22 }
function pick<T extends string | number>(
  choices: readonly T[],
  raw: string | undefined,
  fallback: T,
): T {
  return choices.find((v) => String(v) === raw) ?? fallback
}
export function options(raw = '') {
  const [size, device, state, award, light, weather] = raw.split('.')
  return {
    size: pick(sizes, size, 150),
    device: pick(devices, device, 'psn'),
    state: pick(states, state, 'playing'),
    award: pick(awards, award, 'mixed'),
    light: pick(lighting, light, 'auto'),
    weather: pick(weatherTypes, weather, 'clear'),
  }
}
export type Options = ReturnType<typeof options>
export const encode = ({ size, device, state, award, light, weather }: Options) =>
  [size, device, state, award, light, weather].join('.')
const names = [
  'Orchard Express',
  'Moonlit Pier',
  'Pine Valley',
  'Cloud Parade',
  'Apricot Bay',
  'Tidal Post',
  'Maple Trail',
  'The Little Observatory',
]
const systems = { psn: 'PS5', switch: 'Switch 2', xbox: 'Xbox Series X', steam: 'PC', epic: 'PC' }
export const tiles = 32
const art = (i: number) => '/prints/' + (i % tiles) + '.svg'

function progress(game: Game, mode: Options['award'], index: number): Progress | undefined {
  if (capabilities[game.platform].achievements === 'none' || game.unplayed) return
  const kind = mode === 'mixed' ? awards[1 + (index % 3)] : mode
  if (kind === 'unknown') return
  const complete = kind === 'complete'
  const unlocked = complete ? 24 : 9
  const base = { unlocked, total: 24 }
  if (game.platform === 'psn')
    return {
      ...base,
      trophies: {
        platinum: complete ? 1 : 0,
        gold: 2,
        silver: 3,
        bronze: unlocked - (complete ? 6 : 5),
      },
    }
  if (game.platform === 'xbox') return { ...base, score: complete ? 1000 : 350, maxScore: 1000 }
  return base
}

export function library(view: Options, now: number) {
  const date = (i: number) => new Date(now - i * 36 * 3600000).toISOString()
  const feeds: Feed[] = platforms.map((platform, p) => {
    const history: Game[] = []
    const active = view.device === platform
    const failed = active && view.state === 'failed'
    for (let n = 0; n * platforms.length + p < view.size; n++) {
      const i = n * platforms.length + p
      const unplayed = view.award === 'mixed' && n > 0 && n % 13 === 0
      const game: Game = {
        kind: 'game',
        id: platform + '-' + (1000000 + i),
        platform,
        name:
          names[i % names.length] +
          ' · ' +
          String(1 + Math.floor(i / names.length)).padStart(2, '0'),
        cover: art(i),
        device: platform === 'switch' && n % 2 ? 'Switch' : systems[platform],
        date: unplayed ? undefined : date(i),
        unplayed,
        minutes: unplayed ? 0 : n % 7 === 4 ? undefined : 35 + ((i * 379) % 12400),
        facts:
          platform === 'switch'
            ? { 'Title ID': (n % 2 ? '0100' : '0400') + String(n).padStart(12, '0') }
            : undefined,
      }
      game.progress = progress(game, view.award, n)
      history.push(game)
    }
    const state = !capabilities[platform].presence
      ? 'unknown'
      : !active
        ? 'offline'
        : view.state === 'failed'
          ? 'unknown'
          : view.state === 'playing' && !history.length
            ? 'online'
            : view.state
    return {
      platform,
      configured: true,
      historyConnected: platform === 'switch' ? true : undefined,
      history,
      presence: { state, current: state === 'playing' ? history[0] : undefined },
      failed,
      stale: failed,
      checkedAt: now,
    }
  })
  const count = Math.min(24, view.size)
  const activity: Activity = {
    feeds,
    app:
      view.device === 'iPhone' || view.device === 'Mac'
        ? {
            device: view.device,
            app: view.device === 'Mac' ? 'Figma' : 'Safari',
            at: new Date(now - 420000).toISOString(),
          }
        : undefined,
    douban: {
      configured: true,
      degraded: false,
      stale: false,
      movies: Array.from({ length: count }, (_, i) => ({
        kind: 'movie',
        id: 'douban-' + (9000000 + i),
        name: names[(i + 2) % 8] + ' / Film ' + (i + 1),
        date: date(i + 0.4),
        cover: art(i + 8),
        year: String(2024 - (i % 10)),
        action: i % 5 === 4 ? '想看' : i % 5 === 3 ? '在看' : '看过',
        stars: 5 - (i % 3),
      })),
    },
  }
  const music: MusicLibrary = {
    tracks: Array.from({ length: count }, (_, i) => ({
      kind: 'song',
      id: 'track-' + i,
      name: names[(i + 5) % 8] + ' / Mix ' + (i + 1),
      artist: 'The Lanterns',
      album: 'Harbor Sessions ' + (1 + Math.floor(i / 4)),
      cover: art(i + 5),
      duration: 175 + i * 3,
      date: date(i + 0.6),
    })),
  }
  return { activity, music }
}
