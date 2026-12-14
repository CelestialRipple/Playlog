import { getUserTitles } from 'psn-api'
import { getPsnTrophies } from '../lib/consoles.ts'
import { psnProgress, readSteamBadges } from '../lib/achievements.ts'
import { deadline } from '../lib/http.ts'
import { xboxTitleProgress, getXboxAchievements } from '../lib/xbox.ts'
import { xboxProgress } from '../lib/games.ts'
import { authorize } from './psn-session.ts'
import { isTrophyOnly, summaryProgress } from '../lib/achievement-index.ts'
import { getSteamCompletionist } from '../lib/steam.ts'
import {
  supportsScan,
  type AwardIssue,
  type Game,
  type Progress,
  type ProgressMap,
  type Source,
} from '../lib/types.ts'
import { scanCatalog, progressIndexKey } from './catalog.ts'
import { refreshHistory } from './catalog-sync.ts'
import { db, member, one } from './secure.ts'
import { lookup, put, safeJSON, scope, storageKey, within, linksFor, type Env } from './runtime.ts'
import {
  providers,
  checked,
  issue,
  plan,
  report,
  trophyGame,
  minute,
  hour,
  type Provider,
  type Scan,
  type Job,
  type ProgressIndex,
} from './achievement-scan.ts'
export type { ProgressIndex } from './achievement-scan.ts'

// Detail requests and background batches can finish out of order. Patch only
// their own titles in D1 instead of replacing a whole account-wide snapshot.
export async function rememberProgress(
  result: ProgressMap,
  scans: Partial<Record<Provider, Scan>> = {},
) {
  const { env, config } = scope()
  await Promise.all(
    providers.map(async (p) => {
      if (!config[p]) return
      const progress: ProgressMap = {}
      for (const [id, item] of Object.entries(result)) {
        if (
          !id.startsWith(p + '-') ||
          !Number.isSafeInteger(item.total) ||
          !item.total ||
          !Number.isSafeInteger(item.unlocked) ||
          item.unlocked < 0 ||
          item.unlocked > item.total
        )
          continue
        progress[id] = summaryProgress(item)
        if (id.startsWith('psn-trophy-')) progress[id] = item
        if (p === 'steam') progress[id].completionBadge = !!item.completionBadge
      }
      if (!scans[p] && !Object.keys(progress).length) return
      await db(
        env,
        'INSERT INTO shelf(k,value,updated) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET ' +
          'value=json_patch(shelf.value,excluded.value),updated=excluded.updated ' +
          'WHERE shelf.value<>json_patch(shelf.value,excluded.value)',
        storageKey(progressIndexKey(p)),
        safeJSON({ progress, ...scans[p] }),
        Date.now(),
      ).run()
    }),
  )
}

export function supported(p: Source): p is Provider {
  return supportsScan(p)
}

export async function scanStatus(p: Provider) {
  const { env, uid } = scope()
  const [{ games, index }, job] = await Promise.all([
    scanCatalog(p),
    one<Job>(
      env,
      'SELECT * FROM achievement_jobs WHERE uid=? AND provider=? AND binding=?',
      uid,
      p,
      progressIndexKey(p),
    ),
  ])
  return report(games, index, job)
}

export async function cancelScan(p: Provider) {
  const { env, uid } = scope()
  await db(env, 'DELETE FROM achievement_jobs WHERE uid=? AND provider=?', uid, p).run()
}

// Repeated visits never reset an active scan or pull a rate-limited task forward.
export async function queueProgress(source?: Source, manual = false) {
  const { uid, env, config } = scope()
  for (const p of providers) {
    if (!config[p] || (source && p !== source)) continue
    const now = Date.now()
    await db(
      env,
      `INSERT INTO achievement_jobs(uid,provider,binding,started,due,manual)
      VALUES(?,?,?,?,?,?) ON CONFLICT(uid,provider) DO UPDATE SET
      binding=excluded.binding,started=excluded.started,due=excluded.due,
      manual=excluded.manual,leased=0,failures=0
      WHERE achievement_jobs.binding<>excluded.binding`,
      uid,
      p,
      progressIndexKey(p),
      now,
      now,
      Number(manual),
    ).run()
  }
}

// The trophy list also includes titles absent from played history. Commit it
// only after the complete visible roster is available. Never synthesize dates.
type Archive = { started: number; offset: number; total: number; titles: Game[]; hidden: string[] }
async function archivePage(job: Job, games: Game[], patch: Scan, result: ProgressMap) {
  const account = scope().config.psn!
  const key = 'roster-' + job.binding
  const previous = await lookup(key)
  const prior: Archive | undefined = previous && JSON.parse(previous.value)
  const page: Archive =
    prior?.started === job.started
      ? prior
      : {
          started: job.started,
          offset: 0,
          total: 0,
          titles: [],
          hidden: [],
        }
  const session = await authorize(account)
  const response = await deadline(
    getUserTitles(session, account.id, { limit: 100, offset: page.offset }),
    6000,
  )
  if (!Array.isArray(response?.trophyTitles) || !Number.isSafeInteger(response.totalItemCount))
    throw Error('Incomplete roster')
  const { trophyTitles, totalItemCount, nextOffset } = response
  if (page.offset && page.total !== totalItemCount) {
    await put(key, '{}')
    throw Error('Roster changed')
  }
  page.total = totalItemCount
  for (const title of trophyTitles) {
    if (title.hiddenFlag) page.hidden.push(title.npCommunicationId)
    else {
      const game = trophyGame(title)
      if (game) page.titles.push(game)
    }
  }
  const count = page.offset + trophyTitles.length
  if (nextOffset || count < totalItemCount) {
    if (!trophyTitles.length || (nextOffset && nextOffset !== count)) {
      await put(key, '{}')
      throw Error('Incomplete roster')
    }
    page.offset = count
    await put(key, safeJSON(page))
    return false
  }
  if (count !== totalItemCount || (!count && games.some((g) => g.progress?.setId))) {
    await put(key, '{}')
    throw Error('Unexpected roster size')
  }
  const bySet = new Map(page.titles.map((g) => [g.progress!.setId!, g]))
  if (bySet.size !== page.titles.length) {
    await put(key, '{}')
    throw Error('Roster reordered during pagination')
  }
  const mapped = new Set<string>()
  for (const g of games) {
    if (isTrophyOnly(g)) continue
    const id = (result[g.id] ?? g.progress)?.setId
    const title = id ? bySet.get(id) : undefined
    if (!id || !title?.progress) continue
    mapped.add(id)
    result[g.id] = title.progress
    patch.checks![g.id] = checked(g, 'ok')
  }
  patch.hidden = page.hidden
  patch.extra = [...bySet]
    .filter(([id]) => !mapped.has(id) && !page.hidden.includes(id))
    .map(([, g]) => g)
  return true
}

function commonFailure(code: AwardIssue, provider: Provider) {
  return code === 'limited' || code === 'auth' || (code === 'restricted' && provider !== 'steam')
}

// Reads only the current account and a bounded number of provider endpoints.
// Private failure reasons never travel through the public achievements API.
async function checkTitles(
  job: Job,
  batch: Game[],
  index: ProgressIndex,
  patch: Scan,
  result: ProgressMap,
) {
  const p = job.provider
  const account = scope().config[p]!
  let stop: AwardIssue | undefined
  let retry = Infinity
  function record(game: Game, item?: Progress, failure: AwardIssue = 'unavailable') {
    if (item && item.total && item.total >= item.unlocked && item.unlocked >= 0)
      result[game.id] = item
    const state = checked(game, result[game.id] ? 'ok' : failure, index.checks?.[game.id])
    patch.checks![game.id] = state
    if (state.reason === 'temporary' && state.attempts < 3) retry = Math.min(retry, state.retry)
    if (state.reason !== 'ok' && commonFailure(state.reason, p)) stop = state.reason
  }
  if (p === 'steam') {
    if ((index.featuredAt ?? 0) < job.started) {
      try {
        patch.showcase = [...(await getSteamCompletionist(account))]
      } catch (e) {
        const code = issue(e)
        if (commonFailure(code, p)) return { stop: code, retry }
      }
      patch.featuredAt = Date.now()
    }
    for (let i = 0; i < batch.length && !stop; i += 3) {
      await Promise.all(
        batch.slice(i, i + 3).map(async (g) => {
          try {
            const d = await readSteamBadges(account, g.id.slice(6))
            record(g, d.progress, d.badges?.length === 0 ? 'empty' : 'unavailable')
          } catch (e) {
            record(g, undefined, issue(e))
          }
        }),
      )
    }
  } else if (p === 'psn') {
    for (let i = 0; i < batch.length && !stop; i += 5) {
      const group = batch.slice(i, i + 5)
      try {
        const data = await getPsnTrophies(
          account,
          group.map((g) => g.id.slice(4)),
        )
        const found = psnProgress(data)
        for (const g of group) {
          record(g, found[g.id])
        }
      } catch (e) {
        for (const g of group) record(g, undefined, issue(e))
      }
    }
  } else {
    let summaries: ProgressMap = {}
    if (batch.some((g) => !g.progress)) {
      try {
        summaries = xboxProgress(await getXboxAchievements(account))
      } catch (e) {
        const code = issue(e)
        if (commonFailure(code, p)) return { stop: code, retry }
      }
    }
    for (const g of batch) {
      if (stop) break
      try {
        const current = summaries[g.id] ?? g.progress
        const progress = summaries[g.id]?.total
          ? summaries[g.id]
          : await xboxTitleProgress(account, g.id.slice(5), current?.unlocked)
        record(g, progress)
      } catch (e) {
        record(g, undefined, issue(e))
      }
    }
  }
  return { stop, retry }
}

async function step(job: Job, onFailure: () => void, fromVisit: boolean) {
  const p = job.provider
  const { games, index, loaded } = await scanCatalog(p)
  if (index.blocked && index.blocked > Date.now()) return index.blocked
  const patch: Scan = { checks: {}, updated: Date.now(), problem: null, phase: 'games' }
  const progress: ProgressMap = {}
  const save = () => rememberProgress(progress, { [p]: patch })
  async function failed(reason: AwardIssue) {
    onFailure()
    patch.problem = reason
    const delay =
      reason === 'limited'
        ? 3 * hour
        : reason === 'auth' || reason === 'restricted'
          ? 12 * hour
          : (job.failures + 1) * 5 * minute
    patch.blocked = Date.now() + delay
    await save()
    return job.failures >= 2 || reason === 'auth' || reason === 'restricted' ? 0 : patch.blocked
  }
  if (!loaded && !games.length) {
    patch.phase = 'history'
    try {
      await refreshHistory(p)
    } catch (err) {
      return failed(issue(err))
    }
    await save()
    return Date.now()
  }
  const work = plan(games, index, job)
  // Page visits share the request budget with presence and history.
  const batch = fromVisit ? work.batch.slice(0, p === 'psn' ? 10 : 6) : work.batch
  const { offset, retry } = work
  const remaining = work.remaining || batch.length < work.batch.length
  const checkedBatch = await checkTitles(job, batch, index, patch, progress)
  if (checkedBatch.stop) return failed(checkedBatch.stop)
  const next = Math.min(retry, checkedBatch.retry)
  if (remaining || Number.isFinite(next)) {
    await save()
    return remaining ? Date.now() + (p === 'xbox' ? 5 * minute : 1000) : next
  }
  if (p === 'psn') {
    patch.phase = 'archive'
    try {
      if (!(await archivePage(job, games, patch, progress))) {
        await save()
        return Date.now()
      }
    } catch (err) {
      return failed(issue(err))
    }
  }
  patch.offset = offset
  await save()
  if (p === 'psn') await put('roster-' + job.binding, '{}')
  return 0
}

// A due-time index avoids visiting idle accounts. Claims expire after a Worker
// interruption. The account binding and lease must still match on completion.
export async function drainScan(env: Env, target?: { uid: string; provider?: Provider }) {
  const now = Date.now()
  const fromVisit = !!target && !target.provider
  const where = target?.provider ? ' AND uid=? AND provider=?' : target ? ' AND uid=?' : ''
  const keys = target?.provider ? [target.uid, target.provider] : target ? [target.uid] : []
  const job = await one<Job>(
    env,
    `UPDATE achievement_jobs SET leased=?, due=?
    WHERE (uid,provider)=(SELECT uid,provider FROM achievement_jobs WHERE due<=?${where}
      ORDER BY due,started LIMIT 1) RETURNING *`,
    now,
    now + 3 * minute,
    fromVisit ? now - 2 * minute : now,
    ...keys,
  )
  if (!job) return
  let due = 0
  let failures = 0
  try {
    if (now - job.started < 48 * hour && (await member(env, job.uid))) {
      due = await within(
        env,
        true,
        async () => {
          if (!scope().config[job.provider] || progressIndexKey(job.provider) !== job.binding)
            return 0
          return step(
            job,
            () => {
              failures = job.failures + 1
            },
            fromVisit,
          )
        },
        job.uid,
        await linksFor(env, job.uid),
      )
    }
  } catch {
    failures = job.failures + 1
    if (failures < 4) due = Date.now() + failures * 5 * minute
  }
  const match = ' WHERE uid=? AND provider=? AND binding=? AND leased=?'
  const args = [job.uid, job.provider, job.binding, job.leased] as const
  if (due)
    await db(
      env,
      'UPDATE achievement_jobs SET due=?,failures=?,leased=0' + match,
      due,
      failures,
      ...args,
    ).run()
  else await db(env, 'DELETE FROM achievement_jobs' + match, ...args).run()
}
