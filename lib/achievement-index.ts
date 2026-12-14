import type { Badge, Game, Progress } from './types.ts'

// An earned meta-achievement survives a later expansion of the game's list.
// Require a whole statement about all achievements, never e.g. all items,
// all achievements in one chapter, or a locked badge.
export function isCompletionText(value?: string) {
  if (!value) return false
  const text = value
    .normalize('NFKC')
    .trim()
    .replace(/[。.!！]+$/u, '')
  return (
    /^(?:已|成功)?(?:解[锁鎖]|[获獲]得|取得|达成|達成|完成|收集)(?:了)?(?:本游[戏戲]|游[戏戲]中)?(?:其[余餘]|其他)?(?:所有|全部)(?:其他|其[余餘])?的?(?:成就|[奖獎][杯盃])$/u.test(
      text.replace(/\s/g, ''),
    ) ||
    /^(?:(?:you(?:'ve| have)? )?(?:unlock(?:ed)?|earn(?:ed)?|obtain(?:ed)?|complete(?:d)?|achieve(?:d)?) all (?:the )?(?:other )?(?:achievements|trophies)(?: in the game)?|all (?:other )?(?:achievements|trophies) (?:unlocked|earned|obtained))$/i.test(
      text,
    )
  )
}

export function withCompletionBadge(progress: Progress, badges?: Badge[]): Progress {
  return badges?.some(
    (b) => b.earned && (isCompletionText(b.description) || isCompletionText(b.name)),
  )
    ? { ...progress, completionBadge: true }
    : progress
}

// Public counts only. In particular, never put raw achievement or profile
// responses in the activity feed or in the deployment snapshot.
export function summaryProgress(p: Progress): Progress {
  const { unlocked, total, trophies, setId } = p
  if (!trophies) return { unlocked, total, completionBadge: p.completionBadge }
  const { platinum, gold, silver, bronze } = trophies
  return { unlocked, total, setId, trophies: { platinum, gold, silver, bronze } }
}

type Showcase = {
  customization_type: number
  active: boolean
  slots?: { appid?: number }[]
}

export function completionistIds(customizations: Showcase[]) {
  // Steam's completionist showcase is type 23. Favourites and other
  // showcases also carry app IDs and are not evidence of completion.
  return new Set(
    customizations
      .filter((c) => c.active && c.customization_type === 23)
      .flatMap((c) => c.slots ?? [])
      .filter((s) => Number.isSafeInteger(s.appid) && (s.appid ?? 0) > 0)
      .map((s) => 'steam-' + s.appid),
  )
}

export function isTrophyOnly(game: Game) {
  return game.platform === 'psn' && game.id.startsWith('psn-trophy-')
}

export function mergeTrophyOnly(games: Game[], extra: Game[], visible?: string[]) {
  const mapped = new Set(games.map((g) => g.progress?.setId))
  return games.concat(
    extra.filter((g) => {
      const set = g.progress?.setId
      if (!set || !isTrophyOnly(g) || mapped.has(set) || (visible && !visible.includes(g.id)))
        return false
      mapped.add(set)
      return true
    }),
  )
}

// Recheck recent titles and rotate through older ones. Keep the ordering
// stable even as successes add progress, so failures can't starve later pages.
export function scanBatch(games: Game[], offset: number, featured: string[] = []) {
  if (games[0]?.platform === 'xbox') {
    // Keep a stable cursor even when earlier gaps get filled. Each missing
    // total may require a separate, quota-limited title request.
    const ordered = games
      .filter((g) => !g.software && !g.unplayed && /^xbox-\d+$/.test(g.id))
      .sort((a, b) => a.id.localeCompare(b.id))
    const ids: string[] = []
    let next = offset % (ordered.length || 1)
    for (let i = 0; i < ordered.length && ids.length < 3; i++) {
      const game = ordered[next]
      if (!game.progress?.total) ids.push(game.id)
      next = (next + 1) % ordered.length
    }
    return { ids, offset: next }
  }
  const psn = games[0]?.platform === 'psn'
  // Keep PSN aligned with the five-title batches used by the detail API.
  const ids = games
    .filter((g) => (psn ? !isTrophyOnly(g) : !g.software && !g.unplayed))
    .map((g) => g.id)
  if (!ids.length) return { ids: [], offset: 0 }
  const recent = ids.slice(0, psn ? 5 : 2)
  const rest = ids.slice(recent.length)
  if (!psn) rest.sort()
  const start = offset % (rest.length || 1)
  const batch = rest.slice(start, start + (psn ? 15 : 8))
  return {
    ids: [...new Set([...recent, ...batch, ...featured.slice(0, 3)])],
    offset: start + batch.length >= rest.length ? 0 : start + batch.length,
  }
}
