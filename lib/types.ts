// Public metadata only. Runtime adapters and credentials stay in lib/providers.
export const capabilities = {
  steam: { name: 'Steam', presence: true, history: true, achievements: 'scan', localImport: true },
  switch: {
    name: 'Switch',
    presence: true,
    history: true,
    achievements: 'none',
    localImport: false,
  },
  psn: { name: 'PSN', presence: true, history: true, achievements: 'scan', localImport: false },
  xbox: { name: 'Xbox', presence: true, history: true, achievements: 'scan', localImport: false },
  epic: {
    name: 'Epic',
    presence: false,
    history: true,
    achievements: 'catalog',
    localImport: true,
  },
} as const

export type Platform = keyof typeof capabilities
type WithCapability<K extends keyof (typeof capabilities)[Platform], V> = {
  [P in Platform]: (typeof capabilities)[P][K] extends V ? P : never
}[Platform]
export type LivePlatform = WithCapability<'presence', true>
export type ScanPlatform = WithCapability<'achievements', 'scan'>
export const platforms = Object.keys(capabilities) as Platform[]
export function hasPresence(platform: Platform): platform is LivePlatform {
  return capabilities[platform].presence
}
export const livePlatforms = platforms.filter(hasPresence)
export const catalogPlatforms = platforms.filter(
  (p): p is Exclude<Platform, LivePlatform> => !hasPresence(p),
)
export const labels = Object.fromEntries(platforms.map((p) => [p, capabilities[p].name])) as Record<
  Platform,
  string
>

export const sources = ['psn', 'xbox', 'switch', 'steam', 'epic', 'douban'] as const
export type Source = (typeof sources)[number]
export function optionalAccountId(source: Source) {
  return source === 'xbox' || source === 'psn'
}
export function supportsScan(source: Source): source is ScanPlatform {
  return source !== 'douban' && capabilities[source].achievements === 'scan'
}
export function supportsImport(source: Source): source is WithCapability<'localImport', true> {
  return source !== 'douban' && capabilities[source].localImport
}
export type ConnectionInfo = {
  source: Source
  configured: boolean
  custom: boolean
  fallback: boolean
  historyConnected?: boolean
  historyImported?: boolean
  historyCount?: number
}

export type Grades = { platinum: number; gold: number; silver: number; bronze: number }
export type Badge = {
  name: string
  description?: string
  date?: string
  earned: boolean
  grade?: keyof Grades
  rate?: string
  points?: number
}
export type Extra = {
  progress?: Progress
  badges?: Badge[]
  facts?: Record<string, string>
  summary?: string
  name?: string
  minutes?: number
}
export type Progress = {
  unlocked: number
  completionBadge?: boolean
  total?: number
  score?: number
  maxScore?: number
  trophies?: Grades
  possible?: Grades
  percent?: number
  lastEarned?: string
  setId?: string
  service?: 'trophy' | 'trophy2'
  version?: string
  trophyPlatform?: string
  recent?: { name: string; date?: string }[]
}
export type ProgressMap = Record<string, Progress>
export type AwardIssue = 'empty' | 'unavailable' | 'restricted' | 'auth' | 'limited' | 'temporary'
export type AwardReport = {
  total: number
  covered: number
  checked: number
  extra: number
  issues: Partial<Record<AwardIssue, number>>
  active: boolean
  due?: number
  updated?: number
  problem?: AwardIssue
  phase?: 'history' | 'games' | 'archive'
}

interface Work {
  id: string
  name: string
  cover?: string
  url?: string
  date?: string
  originalName?: string
}

export interface Game extends Work {
  kind: 'game'
  platform: Platform
  device?: string
  minutes?: number
  recentMinutes?: number
  unplayed?: boolean
  software?: boolean
  firstDate?: string
  seconds?: number
  source?: string
  playCount?: number
  devices?: Record<string, number>
  facts?: Record<string, string>
  progress?: Progress
  steamShowcase?: boolean
  banner?: string
}

export interface Movie extends Work {
  kind: 'movie'
  posterPreview?: string
  action: '看过' | '在看' | '想看'
  stars?: number
  year?: string
}

export interface Song extends Work {
  kind: 'song'
  artist: string
  album: string
  date: string
  duration: number
  genre?: string
  year?: number
}
export type MusicLibrary = { importedAt?: string; tracks: Song[] }
export type AppEvent = { device: 'Mac' | 'iPhone'; app: string; at: string }
export type AppTimes = Partial<Record<AppEvent['device'], string>>
export type AppSnapshot = { app?: AppEvent; appTimes?: AppTimes }
export const appLifetime = 6 * 60 * 60 * 1000
export function gameActive(feeds: Pick<Feed, 'presence'>[]) {
  return feeds.some((f) => f.presence.state === 'playing' || f.presence.state === 'online')
}
export function recentTime(at: string | undefined, now: number) {
  if (typeof at !== 'string') return
  const age = now - Date.parse(at)
  if (age >= -60000 && age < appLifetime) return new Date(at).toISOString()
}
export function visibleApp(event: AppEvent | undefined, now: number) {
  if (
    !event ||
    (event.device !== 'iPhone' && event.device !== 'Mac') ||
    typeof event.app !== 'string' ||
    !event.app.trim() ||
    event.app.length > 100 ||
    typeof event.at !== 'string'
  )
    return
  const at = recentTime(event.at, now)
  if (at) return { device: event.device, app: event.app, at }
}

// Device rows only need times. Do not expose the app name while gaming.
export function appSnapshot(
  input: AppSnapshot | undefined,
  now: number,
  hideApp = false,
): AppSnapshot {
  const app = visibleApp(input?.app, now)
  const appTimes: AppTimes = {}
  for (const device of ['Mac', 'iPhone'] as const) {
    const at = app?.device === device ? app.at : recentTime(input?.appTimes?.[device], now)
    if (at) appTimes[device] = at
  }
  if (!appTimes.Mac && !appTimes.iPhone) return {}
  return app && !hideApp ? { app, appTimes } : { appTimes }
}
export type Entry = Game | Movie | Song
export type Presence = {
  state: 'online' | 'offline' | 'playing' | 'away' | 'unknown'
  current?: Game
}

export interface Feed {
  platform: Platform
  configured: boolean
  historyConnected?: boolean
  historyImported?: boolean
  historyFailed?: boolean
  presence: Presence
  checkedAt?: number
  libraryUpdatedAt?: number
  historyImportedAt?: number
  egdataCount?: number
  launcherCount?: number
  launcherImportedAt?: number
  history: Game[]
  stale: boolean
  failed: boolean
}

export interface Activity extends AppSnapshot {
  appSyncFailed?: boolean
  feeds: Feed[]
  douban: {
    configured: boolean
    updatedAt?: number
    movies: Movie[]
    syncing?: boolean
    total?: number
    degraded: boolean
    stale: boolean
  }
}

// Local translations for titles whose store listing is English-only.
const chinese: Record<string, string> = {
  'steam-1541780': '生化危机 8：村庄 试玩版',
  'steam-3035190': '黑暗世界：因与果 试玩版',
  'steam-524220': '尼尔：机械纪元',
  'steam-1449690': '行尸走肉：最终合集',
  'steam-287290': '生化危机：启示录 2',
}

export function displayTitle(item: Entry) {
  return chinese[item.id] ?? item.name
}

export function newest<T extends Entry>(items: T[]) {
  const time = (item: T) => (item.date ? Date.parse(item.date) || 0 : 0)
  return [...items].sort((a, b) => time(b) - time(a))
}

export function recentGames(feeds: Feed[]) {
  const live = feeds.flatMap((f) => (f.presence.current ? [f.presence.current] : []))
  const games = newest(feeds.flatMap((f) => f.history))
  const matches = (g: Game, other: Game) => g.platform === other.platform && g.id === other.id
  return [
    ...live.map((g) => {
      const previous = games.find((other) => matches(g, other))
      if (previous && g.platform === 'steam') return previous
      return {
        ...previous,
        ...g,
        minutes: g.minutes ?? previous?.minutes,
        cover: g.cover || previous?.cover,
        device: g.device || previous?.device,
        date: g.date || previous?.date,
        facts: previous?.facts || g.facts,
        progress: previous?.progress || g.progress,
      }
    }),
    ...games.filter((g) => !live.some((other) => matches(g, other))),
  ]
}

// Collapse the same Nintendo title across hardware generations only on compact shelves.
export function distinctTitles(games: Game[]) {
  const seen = new Set<string>()
  return games.filter((g) => {
    const title = g.platform === 'switch' ? g.facts?.['Title ID'] : undefined
    const key = title ? 'nintendo:' + title.toLowerCase() : g.id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
