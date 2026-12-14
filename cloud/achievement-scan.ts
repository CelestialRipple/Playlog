import type { TrophyTitle } from 'psn-api'
import { isTrophyOnly, scanBatch } from '../lib/achievement-index.ts'
import { isApplication } from '../lib/analysis.ts'
import { psnProgress } from '../lib/achievements.ts'
import { https } from '../lib/games.ts'
import type { Game, AwardIssue, AwardReport, ProgressMap } from '../lib/types.ts'

import { platforms, supportsScan } from '../lib/types.ts'
export const providers = platforms.filter(supportsScan)
export type Provider = (typeof providers)[number]
export const minute = 60000
export const hour = 60 * minute
export type Job = {
  uid: string
  provider: Provider
  binding: string
  started: number
  leased: number
  due: number
  failures: number
  manual: number
}
type Check = {
  at: number
  reason: AwardIssue | 'ok'
  attempts: number
  retry: number
  played: string
}
export type Scan = {
  offset?: number
  showcase?: string[]
  visible?: string[]
  minutes?: Record<string, number>
  checks?: Record<string, Check>
  extra?: Game[]
  hidden?: string[]
  updated?: number
  phase?: AwardReport['phase']
  problem?: AwardIssue | null
  blocked?: number
  featuredAt?: number
}
export type ProgressIndex = Scan & { progress: ProgressMap }

export function issue(error: unknown): AwardIssue {
  switch ((error as { status?: number })?.status) {
    case 400:
    case 404:
      return 'unavailable'
    case 401:
      return 'auth'
    case 403:
      return 'restricted'
    case 429:
      return 'limited'
    default:
      return 'temporary'
  }
}
export function eligible(g: Game) {
  return !isApplication(g) && !isTrophyOnly(g) && /^(?:steam-\d+|xbox-\d+|psn-[\w-]+)$/.test(g.id)
}
function stamp(g: Game) {
  return [g.date, g.minutes, g.playCount].join('/')
}
export function checked(
  g: Game,
  reason: Check['reason'],
  previous?: Check,
  now = Date.now(),
): Check {
  const attempts = reason === 'ok' ? 0 : previous?.reason === reason ? previous.attempts + 1 : 1
  const delay = {
    ok: 0,
    empty: 14 * 24 * hour,
    unavailable: 7 * 24 * hour,
    restricted: 24 * hour,
    auth: 12 * hour,
    limited: 3 * hour,
    temporary: [3 * minute, 20 * minute, 6 * hour][Math.min(2, attempts - 1)] ?? 0,
  }[reason]
  return { at: now, reason, attempts, retry: now + delay, played: stamp(g) }
}

// Membership comes from the current account's catalog, never from a browser-supplied list.
// New and changed titles get priority. A stable per-ID check survives sorting and restarts.
export function plan(games: Game[], index: ProgressIndex, job: Job, now = Date.now()) {
  const pool = games.filter(eligible)
  const rotation = scanBatch(pool, index.offset ?? 0, index.showcase)
  const focus = new Set(rotation.ids)
  const urgent: Game[] = [],
    missing: Game[] = [],
    regular: Game[] = [],
    later: Game[] = []
  let retry = Infinity
  for (const game of pool) {
    const prev = index.checks?.[game.id]
    const changed = !!prev && prev.played !== stamp(game)
    if (prev && (!changed || prev.reason === 'limited')) {
      if (prev.at >= job.started) {
        if (prev.reason !== 'limited' && (prev.reason !== 'temporary' || prev.attempts >= 3))
          continue
        if (prev.retry > now) {
          retry = Math.min(retry, prev.retry)
          continue
        }
      } else if (
        prev.retry > now &&
        (!job.manual || prev.reason === 'limited' || prev.reason === 'auth')
      )
        continue
    }
    const gap = !game.progress?.total || (game.platform === 'psn' && !game.progress.setId)
    if (changed || (focus.has(game.id) && !game.unplayed)) urgent.push(game)
    else if (gap) (game.unplayed ? later : missing).push(game)
    else if (prev && prev.reason !== 'ok') regular.push(game)
  }
  const all = [...urgent, ...missing, ...regular, ...later]
  const limit = { steam: 15, xbox: 3, psn: 30 }[job.provider]
  return {
    batch: all.slice(0, limit),
    remaining: all.length > limit,
    offset: rotation.offset,
    retry,
  }
}

export function report(games: Game[], index: ProgressIndex, job?: Job | null): AwardReport {
  const issues: AwardReport['issues'] = {}
  let checked = 0,
    covered = 0
  const pool = games.filter(eligible)
  for (const g of pool) {
    const check = index.checks?.[g.id]
    if (check || g.progress?.total) checked++
    if (g.progress?.total) covered++
    if (check && check.reason !== 'ok') issues[check.reason] = (issues[check.reason] ?? 0) + 1
  }
  return {
    total: pool.length,
    checked,
    covered,
    issues,
    extra: games.filter(isTrophyOnly).length,
    active: !!job,
    due: job && !job.leased && job.due > Date.now() + 90000 ? job.due : undefined,
    updated: index.updated,
    problem: index.problem ?? undefined,
    phase: index.phase,
  }
}

export function trophyGame(t: TrophyTitle): Game | undefined {
  if (t.hiddenFlag || !t.trophyTitleName || !/^[a-z\d_-]{1,80}$/i.test(t.npCommunicationId)) return
  const npTitleId = 'trophy-' + t.npCommunicationId
  const id = 'psn-' + npTitleId
  const progress = psnProgress({ titles: [{ npTitleId, trophyTitles: [t] }] })[id]
  if (!progress?.total || progress.unlocked > progress.total) return
  return {
    id,
    platform: 'psn',
    kind: 'game',
    name: t.trophyTitleName,
    cover: https(t.trophyTitleIconUrl),
    source: '仅奖杯记录',
    device:
      t.trophyTitlePlatform
        ?.replace(/PSVITA/gi, 'PS Vita')
        .split(/,\s*/)
        .join(' / ') || 'PSN',
    progress,
  }
}
