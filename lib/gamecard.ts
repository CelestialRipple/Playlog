import { ownerName } from './site-config.ts'
import {
  distinctTitles,
  displayTitle,
  platforms,
  recentGames,
  type Feed,
  type Game,
  type Platform,
  type Progress,
} from './types.ts'

export const modes = {
  recent: '最近游玩',
  complete: '全成就',
  longest: '累计时长',
  custom: '我的精选',
}
export type CardProfile = {
  name: string
  bio: string
  ids: Record<Platform, string>
  mode: keyof typeof modes
  picks: string[]
}
export const initialProfile: CardProfile = {
  name: ownerName,
  bio: '欢迎来到我的 Playlog，一起玩吧！',
  mode: 'recent',
  ids: { steam: '', psn: '', switch: '', xbox: '', epic: '' },
  picks: [],
}
export const cardKey = 'gamecard-public-v1'

export function parseCard(input: unknown): CardProfile {
  if (!input || typeof input !== 'object') throw Error('Invalid profile')
  const data = input as CardProfile
  function field(value: unknown, limit: number) {
    if (typeof value !== 'string' || value.length > limit || /[\p{Cc}]/u.test(value))
      throw Error('Invalid field')
    return value.trim()
  }
  const name = field(data.name, 24),
    bio = field(data.bio, 64)
  if (
    !name ||
    typeof data.mode !== 'string' ||
    !Object.hasOwn(modes, data.mode) ||
    !Array.isArray(data.picks) ||
    data.picks.length > 4
  )
    throw Error('Invalid mode')
  const ids = Object.fromEntries(
    platforms.map((p) => [p, field(p === 'epic' ? (data.ids?.epic ?? '') : data.ids?.[p], 36)]),
  ) as Record<Platform, string>
  const picks = data.mode === 'custom' ? data.picks.map((x) => field(x, 160)) : []
  if (
    new Set(picks).size !== picks.length ||
    picks.some((id) => !platforms.some((p) => id.startsWith(p + '-'))) ||
    (!picks.length && data.mode === 'custom')
  )
    throw Error('Invalid picks')
  return { name, bio, mode: data.mode, ids, picks }
}
export function completed(p?: Progress) {
  return !!p && Number.isSafeInteger(p.total) && (p.total ?? 0) > 0 && p.unlocked === p.total
}
export function libraryGames(feeds: Feed[]) {
  return recentGames(feeds).filter((g) => !g.software && !g.unplayed)
}
export function featured(profile: CardProfile, games: Game[]) {
  const pool = games.filter((g) => !g.software && !g.unplayed)
  if (profile.mode === 'custom')
    return profile.picks.flatMap((id) => pool.find((g) => g.id === id) ?? []).slice(0, 4)
  if (profile.mode === 'longest')
    return distinctTitles(
      pool.filter((g) => (g.minutes ?? 0) > 0).sort((a, b) => b.minutes! - a.minutes!),
    ).slice(0, 4)
  if (profile.mode === 'complete')
    return distinctTitles(pool.filter((g) => completed(g.progress))).slice(0, 4)
  return distinctTitles(pool.filter((g) => g.platform !== 'epic' || g.date)).slice(0, 4)
}
export function buildCard(profile: CardProfile, feeds: Feed[]) {
  const games = libraryGames(feeds)
  const distinct = distinctTitles(games)
  const current = feeds.find((f) => f.presence.current)?.presence.current
  return {
    profile,
    platforms: feeds
      .filter((f) => f.platform !== 'epic' || f.history.length || profile.ids.epic)
      .map((f) => ({
        platform: f.platform,
        state: f.presence.state,
        count: distinct.filter((g) => g.platform === f.platform).length,
      })),
    games: featured(profile, games).map((g) => ({
      id: g.id,
      kind: g.kind,
      platform: g.platform,
      name: g.name,
      cover: g.cover,
      banner: g.banner,
      minutes: g.minutes,
      date: g.date,
      device: g.device,
      facts:
        g.platform === 'switch' && g.facts?.['Title ID']
          ? { 'Title ID': g.facts['Title ID'] }
          : undefined,
      source: g.source,
      progress: g.progress
        ? {
            unlocked: g.progress.unlocked,
            total: g.progress.total,
            ...(g.platform === 'epic' && {
              score: g.progress.score,
              maxScore: g.progress.maxScore,
            }),
          }
        : undefined,
    })),
    total: distinct.length,
    verified: games.filter((g) => !!g.progress?.total).length,
    playing: current ? displayTitle(games.find((g) => g.id === current.id) ?? current) : undefined,
  }
}
export type CardData = Omit<ReturnType<typeof buildCard>, 'games'> & { games: Game[] }
