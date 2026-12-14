import { cacheSeconds } from './sync-policy.ts'
import 'server-only'
import { epicArtwork } from './epic-files.ts'
import type { Account } from './accounts.ts'
import type { Feed, Game } from './types.ts'
import { keyFor, readSnapshot, sample } from './cache.ts'
import { InvalidConnection } from './psn-input.ts'

export { epicArtwork }

// egdata v1 returns public achievement summaries, not live presence or a list
// of owned licenses. Never substitute the import/achievement date for playtime.
type Summary = {
  sandboxId?: string
  totalUnlocked?: number
  totalXP?: number
  productAchievements?: { totalAchievements?: number; totalProductXP?: number }
  product?: { name?: string; slug?: string }
  baseOfferForSandbox?: {
    title?: string
    keyImages?: { type?: string; url?: string }[]
  }
}
type Page = {
  data?: { achievements?: Summary[] } | Summary[]
  meta?: { pagination?: { hasMore?: boolean; nextCursor?: string; total?: number } }
}

function count(value?: number) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function game(row: Summary, official = false): Game {
  const id = row?.sandboxId
  if (typeof id !== 'string' || !/^[\w-]{1,100}$/.test(id)) throw Error('Invalid Epic game')
  const offer = row.baseOfferForSandbox
  const images = Array.isArray(offer?.keyImages) ? offer.keyImages : []
  const urls = images
    .map((image) => ({ type: image?.type, url: epicArtwork(image?.url) }))
    .filter((i) => i.url)
  const pick = (type: string) => urls.find((entry) => entry.type === type)?.url
  const slug = row.product?.slug
  const title = [row.product?.name, offer?.title].find((v) => typeof v === 'string' && v.trim())
  const unlocked = count(row.totalUnlocked)
  const total = count(row.productAchievements?.totalAchievements)
  const score = count(row.totalXP)
  const maxScore = count(row.productAchievements?.totalProductXP)
  return {
    kind: 'game',
    platform: 'epic',
    id: 'epic-' + id,
    name: title?.trim().slice(0, 180) || 'Epic · ' + id,
    cover:
      pick('OfferImageTall') || pick('DieselStoreFrontTall') || pick('Thumbnail') || urls[0]?.url,
    banner: pick('OfferImageWide') || pick('DieselStoreFrontWide'),
    url:
      typeof slug === 'string' && /^[a-z0-9_-]{1,160}$/i.test(slug)
        ? 'https://store.epicgames.com/zh-CN/p/' + slug
        : undefined,
    source: official ? 'Epic Games Store' : 'egdata',
    facts: {
      'Sandbox ID': id,
      记录来源: official ? 'Epic 官方成就页' : 'Epic 公开成就档案 · egdata',
    },
    progress:
      unlocked != null && (total || unlocked || score)
        ? { unlocked, total: total && total >= unlocked ? total : undefined, score, maxScore }
        : undefined,
  }
}

// Only public, per-game fields are imported. Use the same ID and artwork filters as egdata.
export function officialEpicGames(
  rows: {
    sandboxId: string
    name: string
    slug?: string
    cover?: string
    banner?: string
    unlocked: number
    total: number
    score: number
    maxScore: number
  }[],
): Game[] {
  if (!Array.isArray(rows) || !rows.length) throw Error('没有可导入的 Epic 成就')
  const seen = new Set<string>()
  return rows.map((row) => {
    const { sandboxId, name, slug, cover, banner, unlocked, total, score, maxScore } = row
    if (
      typeof name !== 'string' ||
      !name.trim() ||
      seen.has(sandboxId) ||
      [unlocked, total, score, maxScore].some((n) => count(n) == null) ||
      !total ||
      unlocked > total ||
      score > maxScore
    )
      throw Error('Epic 游戏重复或成就数据无效')
    seen.add(sandboxId)
    return game(
      {
        sandboxId,
        product: { name, slug },
        baseOfferForSandbox: {
          keyImages: [
            { type: 'OfferImageTall', url: cover },
            { type: 'OfferImageWide', url: banner },
          ],
        },
        totalUnlocked: unlocked,
        totalXP: score,
        productAchievements: { totalAchievements: total, totalProductXP: maxScore },
      },
      true,
    )
  })
}

// Keep each progress record intact. An empty, partial or lagging mirror must
// never erase a verified achievement or count the same game twice.
export function mergeEpicGames(live: Game[], imported: Game[]) {
  const games = new Map(live.map((g) => [g.id, g]))
  for (const saved of imported) {
    const current = games.get(saved.id)
    const progress = current?.progress
    const prior = saved.progress
    if (
      !current ||
      !progress ||
      (prior &&
        (progress.unlocked < prior.unlocked ||
          (progress.score ?? -1) < (prior.score ?? 0) ||
          (prior.total && !progress.total) ||
          (prior.maxScore && !progress.maxScore)))
    ) {
      games.set(saved.id, saved)
    } else {
      games.set(saved.id, {
        ...current,
        name: current.name === 'Epic · ' + current.id.slice(5) ? saved.name : current.name,
        cover: current.cover ?? saved.cover,
        banner: current.banner ?? saved.banner,
        url: current.url ?? saved.url,
      })
    }
  }
  return [...games.values()]
}

export async function epicGames(account: Account): Promise<Game[]> {
  if (!/^[0-9a-f]{32}$/i.test(account.id) || !account.secret) throw Error('Missing Epic profile')
  const url = new URL('https://api.egdata.app/v1/profiles/' + account.id + '/games')
  url.searchParams.set('limit', '100')
  const signal = AbortSignal.timeout(16000)
  async function read(endpoint: URL) {
    const res = await fetch(endpoint.toString(), {
      headers: { 'X-API-Key': account.secret, Accept: 'application/json' },
      redirect: 'error',
      cache: 'no-store',
      signal,
    })
    if (!res.ok) {
      if (res.status === 401) throw new InvalidConnection('egdata API Key 无效，请检查项目密钥。')
      if (res.status === 403)
        throw new InvalidConnection('请在 egdata 确认开发者条款、邮箱和 profiles:read 权限。')
      if (res.status === 404)
        throw new InvalidConnection(
          '未找到公开成就档案，请检查 Epic 账号 ID、公开范围和 egdata 收录情况。',
        )
      if (res.status === 429) throw new InvalidConnection('egdata 请求额度已用完，请稍后再试。')
      throw Error('Epic unavailable')
    }
    return res.json()
  }
  const games = new Map<string, Game>()
  const seen = new Set<string>()
  for (let page = 0; page < 40; page++) {
    const result: Page = await read(url)
    const list = Array.isArray(result.data) ? result.data : result.data?.achievements
    const paging = result.meta?.pagination
    if (!Array.isArray(list) || typeof paging?.hasMore !== 'boolean')
      throw Error('Incomplete Epic page')
    for (const entry of list) {
      const item = game(entry)
      const text = JSON.stringify(item)
      if (
        [account.id, account.secret].some(
          (key) => text.includes(key) || text.includes(encodeURIComponent(key)),
        )
      )
        throw Error('Unsafe Epic result')
      games.set(item.id, item)
    }
    if (!paging.hasMore) {
      if ((count(paging.total) ?? 0) > games.size) throw Error('Incomplete Epic catalog')
      if (!games.size) {
        // An empty page by itself cannot prove the account exists. Verify
        // the returned identity and total, without caching profile metadata.
        const { data } = await read(new URL('information', url))
        const id = data?.epicAccountId ?? data?.accountId
        if (
          typeof id !== 'string' ||
          id.toLowerCase() !== account.id.toLowerCase() ||
          data.stats?.totalGames !== 0
        )
          throw new InvalidConnection('egdata 尚未确认该账号的游戏数量，请检查档案后重试。')
      }
      return [...games.values()]
    }
    const cursor = paging.nextCursor
    if (
      typeof cursor !== 'string' ||
      !cursor ||
      seen.has(cursor) ||
      !list.length ||
      cursor.length > 4096
    )
      throw Error('Invalid Epic cursor')
    seen.add(cursor)
    url.searchParams.set('cursor', cursor)
  }
  throw Error('Epic catalog too large')
}

// The launcher catalog is independent of both achievement snapshots.
// It can fill in a missing title/cover but never supplies play dates or XP.
export function withLauncherGames(achievements: Game[], library: Game[]) {
  const games = new Map(achievements.map((g) => [g.id, g]))
  for (const local of library) {
    const existing = games.get(local.id)
    if (!existing) games.set(local.id, local)
    else
      games.set(local.id, {
        ...existing,
        name: existing.name === 'Epic · ' + existing.id.slice(5) ? local.name : existing.name,
        cover: existing.cover ?? local.cover,
        banner: existing.banner ?? local.banner,
        facts: { ...local.facts, ...existing.facts },
      })
  }
  return [...games.values()]
}

export const epicHistoryKey = (account: Account) => keyFor('epic-games', account.id)

export async function epicFeed(account: Account, snapshot: boolean, force = false): Promise<Feed> {
  const [result, imported, library] = await Promise.all([
    sample<Game[]>(epicHistoryKey(account), cacheSeconds.history, () => epicGames(account), {
      snapshot,
      force,
    }),
    readSnapshot<Game[]>(keyFor('import-epic', account.id)),
    readSnapshot<Game[]>(keyFor('epic-launcher', account.id)),
  ])
  const history = withLauncherGames(
    mergeEpicGames(result.value ?? [], imported.value ?? []),
    library.value ?? [],
  )
  return {
    platform: 'epic',
    configured: true,
    presence: { state: 'unknown' },
    history,
    historyImportedAt: history.some((g) => g.source === 'Epic Games Store')
      ? imported.at
      : undefined,
    libraryUpdatedAt: result.at,
    egdataCount: result.value?.length,
    launcherCount: library.value?.length,
    launcherImportedAt: library.at,
    stale:
      !!result.stale || !!(result.at && result.at < Date.now() - 2 * cacheSeconds.history * 1000),
    failed: !!result.stale && !history.length,
  }
}
