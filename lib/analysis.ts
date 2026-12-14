import { siteTimeZone } from './site-config.ts'
import { platforms, labels, type Game, type Platform } from './types.ts'
import { completed } from './gamecard.ts'

// Use the site calendar. Nintendo daily keys are already
// calendar days, while play-history timestamps are instants.
const calendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: siteTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
function day(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) return
  const time = Date.parse(value)
  if (!Number.isFinite(time) || time <= 0) return
  if (value.length === 10)
    return new Date(time).toISOString().slice(0, 10) === value ? value : undefined
  return calendar.format(time)
}
function dailyMinutes(game: Game) {
  const result = new Map<string, number>()
  if (game.platform === 'switch') {
    for (const [key, value] of Object.entries(game.facts ?? {})) {
      if (key.length !== 10 || !day(key)) continue
      const minutes = Number(/^(\d+)\s*分钟$/.exec(value)?.[1])
      if (minutes > 0 && minutes <= 1440) result.set(key, minutes)
    }
  }
  return result
}
export function entry(game: Game) {
  const daily = dailyMinutes(game)
  const first = day(game.firstDate),
    last = day(game.date)
  const dates = [...new Set([first, last, ...daily.keys()].filter((d): d is string => !!d))].sort()
  const minutes =
    game.minutes != null && Number.isFinite(game.minutes) && game.minutes >= 0
      ? game.minutes
      : undefined
  const played =
    !game.unplayed &&
    (dates.length > 0 ||
      (minutes ?? 0) > 0 ||
      game.steamShowcase === true ||
      (game.progress?.unlocked ?? 0) > 0 ||
      (game.playCount ?? 0) > 0)
  return { game, first, last, daily, dates, minutes, played }
}
export type Play = ReturnType<typeof entry>
// Older Steam snapshots may lack the store category for SteamVR and fpsVR.
const utilities = new Set(['steam-250820', 'steam-908520'])
export function isApplication(game: Game) {
  return !!game.software || utilities.has(game.id)
}

export function isPlatinum(game: Game) {
  if (game.platform === 'psn') return (game.progress?.trophies?.platinum ?? 0) > 0
  return (
    (game.platform === 'steam' && (game.steamShowcase || game.progress?.completionBadge)) ||
    completed(game.progress)
  )
}

export function indexGames(games: Game[]) {
  const titles = new Map<string, Play>()
  for (const game of games) {
    if (isApplication(game)) continue
    const title = game.platform === 'switch' && game.facts?.['Title ID']
    const key = title ? 'switch:' + title.toLowerCase() : game.id
    const current = entry(game)
    const previous = titles.get(key)
    if (!previous) {
      titles.set(key, current)
      continue
    }
    // Switch and Switch 2 can return overlapping histories for one title.
    // Merge the dated evidence, never sum overlapping lifetime/day totals.
    const primary = (previous.minutes ?? -1) >= (current.minutes ?? -1) ? previous : current
    const daily = new Map(previous.daily)
    for (const [d, m] of current.daily) daily.set(d, Math.max(m, daily.get(d) ?? 0))
    titles.set(key, {
      ...primary,
      daily,
      played: previous.played || current.played,
      dates: [...new Set([...previous.dates, ...current.dates])].sort(),
      first: [previous.first, current.first].filter(Boolean).sort()[0],
      last: [previous.last, current.last].filter(Boolean).sort().at(-1),
    })
  }
  const records = [...titles.values()]
  const active = records.filter((r) => r.played)
  const years = [...new Set(active.flatMap((r) => r.dates.map((d) => d.slice(0, 4))))]
    .sort()
    .reverse()
  return {
    records,
    years,
    available: platforms.filter((p) => records.some((r) => r.game.platform === p)),
  }
}

function inYear(play: Play, year: string): Play[] {
  if (!play.played) return []
  const dates = play.dates.filter((d) => d.startsWith(year + '-'))
  if (!dates.length) return []
  // Lifetime minutes are attributable only if the entire play interval
  // is inside this year. Daily evidence is an alternative, never an addition.
  const { first, last } = play
  const contained =
    first &&
    last &&
    play.game.firstDate &&
    play.game.date &&
    first <= last &&
    first.startsWith(year) &&
    last.startsWith(year) &&
    dates.length === play.dates.length
  const daily = dates.reduce((sum, d) => sum + (play.daily.get(d) ?? 0), 0)
  const minutes = contained && play.minutes != null ? play.minutes : daily || undefined
  return [{ ...play, dates, minutes }]
}

export const buckets = [
  { name: '不足 1h', limit: 60 },
  { name: '1–5h', limit: 300 },
  { name: '5–20h', limit: 1200 },
  { name: '20–50h', limit: 3000 },
  { name: '50–100h', limit: 6000 },
  { name: '100h+', limit: Infinity },
]
export const colors: Record<Platform, string> = {
  steam: '#589bca',
  switch: '#f1836a',
  psn: '#817bca',
  xbox: '#70b674',
  epic: '#e5ac49',
}
// Multiple editions can share one PSN trophy list. Only merge their awards,
// never their separate play histories or versions with different trophy lists.
function awardEntries(played: Play[]) {
  const lists = new Map<string, Play>()
  for (const play of played) {
    const { id, progress, platform, steamShowcase } = play.game
    if (!progress && !steamShowcase) continue
    const key = platform === 'psn' && progress?.setId ? 'set:' + progress.setId : id
    const old = lists.get(key)?.game.progress
    if (
      !old ||
      (progress?.trophies?.platinum ?? 0) > (old.trophies?.platinum ?? 0) ||
      ((progress?.trophies?.platinum ?? 0) === (old.trophies?.platinum ?? 0) &&
        (progress?.unlocked ?? 0) > old.unlocked)
    )
      lists.set(key, play)
  }
  return [...lists.values()].sort(
    (a, b) => (b.game.progress?.unlocked ?? 0) - (a.game.progress?.unlocked ?? 0),
  )
}

export function analyze(records: Play[], year = '', platform?: Platform) {
  const pool = platform ? records.filter((p) => p.game.platform === platform) : records
  const entries = year ? pool.flatMap((p) => inYear(p, year)) : pool
  const played = entries.filter((p) => p.played)
  const unplayed = entries.filter((p) => !p.played && p.game.unplayed)
  const unknown = entries.filter((p) => !p.played && !p.game.unplayed)
  const timed = played.filter((p) => p.minutes != null).sort((a, b) => b.minutes! - a.minutes!)
  const minutes = timed.reduce((m, p) => m + p.minutes!, 0)
  const dated = played
    .filter((p) => p.dates.length)
    .sort((a, b) => b.dates.at(-1)!.localeCompare(a.dates.at(-1)!))
  const fresh = year ? played.filter((p) => p.first?.startsWith(year)) : []
  const returning = year ? played.filter((p) => p.first && p.first.slice(0, 4) < year) : []
  const firstKnown = fresh.length + returning.length
  const awards = year ? [] : awardEntries(played)
  const progress = awards.filter((p) => p.game.progress != null)
  const unlocked = progress.reduce((n, p) => n + p.game.progress!.unlocked, 0)
  const platinum = awards.filter(({ game }) => isPlatinum(game))
  const hasPlatinumData =
    platinum.length > 0 ||
    progress.some(({ game }) =>
      game.platform === 'psn' ? game.progress?.trophies != null : (game.progress?.total ?? 0) > 0,
    )
  const byPlatform = platforms
    .map((p) => ({
      name: labels[p],
      platform: p,
      color: colors[p],
      items: played.filter((x) => x.game.platform === p),
    }))
    .filter((p) => p.items.length)
    .sort((a, b) => b.items.length - a.items.length)
  const groups = year
    ? Array.from({ length: 12 }, (_, i) => ({
        name: i + 1 + '月',
        items: played.filter((p) => p.dates.some((d) => Number(d.slice(5, 7)) === i + 1)),
      }))
    : buckets.map((b, i) => ({
        name: b.name,
        items: timed.filter(
          (p) => p.minutes! >= (buckets[i - 1]?.limit ?? 0) && p.minutes! < b.limit,
        ),
      }))
  const activeMonths = year ? groups.filter((g) => g.items.length > 0) : []
  const peak = activeMonths.slice().sort((a, b) => b.items.length - a.items.length)[0]
  const highlights = [
    ...new Set([...timed.filter((p) => p.minutes! > 0), ...dated, ...played]),
  ].slice(0, 3)
  return {
    entries,
    played,
    unplayed,
    unknown,
    timed,
    minutes,
    dated,
    fresh,
    returning,
    firstKnown,
    progress,
    unlocked,
    platinum,
    hasPlatinumData,
    byPlatform,
    groups,
    activeMonths,
    peak,
    highlights,
    year,
    platform,
    undated: pool.filter((p) => p.played && !p.dates.length).length,
  }
}
export type Report = ReturnType<typeof analyze>
export function duration(minutes: number, english = false) {
  if (minutes < 60) return Math.round(minutes) + (english ? ' min' : ' 分钟')
  return (
    (Math.round(minutes / 6) / 10).toLocaleString(english ? 'en-US' : 'zh-CN') +
    (english ? ' hr' : ' 小时')
  )
}
export function shortDay(d: string, english = false) {
  if (english)
    return new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-US', {
      timeZone: 'UTC',
      month: 'short',
      day: 'numeric',
    })
  return Number(d.slice(5, 7)) + '月' + Number(d.slice(8, 10)) + '日'
}
