import { entry, isApplication, isPlatinum } from './analysis.ts'
import { completed } from './gamecard.ts'
import { displayTitle, labels, type Game } from './types.ts'

export const tabs = ['全部', '玩过', '白金', '未玩', '未知', '应用', '库外'] as const
export type Tab = (typeof tabs)[number]

export const initialFilters = {
  query: '',
  duration: 'any',
  awards: 'any',
  device: 'any',
  year: 'any',
}
export type Filters = typeof initialFilters
export const durationOptions = [
  { key: 'any', label: '全部时长' },
  { key: 'known', label: '有时长记录' },
  { key: 'missing', label: '缺时长记录' },
  { key: 'short', label: '不足 1 小时' },
  { key: '1', label: '1 到 5 小时' },
  { key: '5', label: '5 到 20 小时' },
  { key: '20', label: '20 到 50 小时' },
  { key: '50', label: '50 到 100 小时' },
  { key: '100', label: '100 小时以上' },
]
export const awardOptions = [
  { key: 'any', label: '全部成就状态' },
  { key: 'known', label: '有成就数据' },
  { key: 'complete', label: '解锁 100%' },
  { key: 'one', label: '只差 1 项' },
  { key: 'partial', label: '已部分解锁' },
  { key: 'zero', label: '已解锁 0 项' },
  { key: 'missing', label: '缺成就数据' },
  { key: 'noTotal', label: '缺成就总数' },
  { key: 'trophies', label: '仅奖杯记录' },
]

const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s:·™®_-]/g, '')
const byName = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })
function devices(g: Game) {
  const names = new Set((g.facts?.设备 || g.device || '').split(/\s*[/,·]\s*/).filter(Boolean))
  for (const [key, n] of Object.entries(g.devices ?? {}))
    if (n > 0 && key !== '离线游玩') names.add(key)
  return [...names]
}
function describe(game: Game) {
  const { played, minutes, last } = entry(game)
  const state = isApplication(game) ? '应用' : game.unplayed ? '未玩' : played ? '玩过' : '未知'
  const lookup = [
    displayTitle(game),
    game.name,
    game.originalName,
    game.id,
    game.facts?.['Title ID'],
    labels[game.platform],
  ]
    .filter(Boolean)
    .join('|')
  return {
    game,
    state,
    minutes,
    year: last?.slice(0, 4) ?? 'unknown',
    devices: devices(game),
    search: normalize(lookup),
  }
}
type Row = ReturnType<typeof describe>
const orderValues = {
  date: (g: Game) => g.date && Date.parse(g.date),
  first: (g: Game) => g.firstDate && Date.parse(g.firstDate),
  time: (g: Game) => g.minutes,
  recent: (g: Game) => g.recentMinutes,
  plays: (g: Game) => g.playCount,
  progress: (g: Game) => (g.progress?.total ? g.progress.unlocked / g.progress.total : undefined),
  unlocked: (g: Game) => g.progress?.unlocked,
  remaining: (g: Game) => (g.progress?.total ? g.progress.total - g.progress.unlocked : undefined),
  score: (g: Game) => g.progress?.score,
}
const orderNames = {
  date: '最近游玩',
  first: '首次游玩',
  time: '累计时长',
  recent: '近两周时长',
  plays: '游玩次数',
  progress: '解锁比例',
  unlocked: '解锁数量',
  remaining: '剩余成就',
  score: '玩家分数',
  name: '游戏名称',
}
export type Sort = keyof typeof orderNames
export function ascendingByDefault(key: Sort) {
  return key === 'name' || key === 'remaining'
}
export function libraryIndex(games: Game[]) {
  const rows = games.map(describe)
  const epic = games.length > 0 && games.every((g) => g.platform === 'epic')
  const devices = [...new Set(rows.flatMap((r) => r.devices))].sort(byName.compare)
  const years = [...new Set(rows.map((r) => r.year))].sort((a, b) =>
    a === b ? 0 : a === 'unknown' ? 1 : b === 'unknown' ? -1 : b.localeCompare(a),
  )
  const sorting = (Object.keys(orderNames) as Sort[])
    .filter((key) => {
      if (key === 'name') return true
      // Xbox gamerscore and Epic XP are different currencies.
      if (key === 'score' && !epic && !games.every((g) => g.platform === 'xbox')) return false
      return games.some((g) => Number.isFinite(orderValues[key](g)))
    })
    .map((key) => ({ key, label: key === 'score' && epic ? '经验值' : orderNames[key] }))
  const defaultOrder =
    epic && sorting.some((o) => o.key === 'progress') ? 'progress' : (sorting[0]?.key ?? 'date')
  const awards = awardOptions.filter(
    (o) => o.key !== 'trophies' || games.some((g) => g.source === '仅奖杯记录'),
  )
  const availableTabs = tabs.filter((t) => t === '全部' || rows.some((r) => isTab(r, t)))
  return { rows, devices, years, sorting, defaultOrder, awards, availableTabs }
}

function isTab(r: Row, tab: Tab) {
  if (tab === '全部') return true
  if (tab === '白金') return r.state === '玩过' && isPlatinum(r.game)
  if (tab === '库外') return r.game.platform === 'steam' && !!r.game.source
  return r.state === tab
}
function matchesTime(minutes: number | undefined, key: string) {
  if (key === 'any') return true
  if (key === 'missing') return minutes == null
  if (minutes == null) return false
  if (key === 'known') return true
  if (key === 'short') return minutes < 60
  const bounds = [1, 5, 20, 50, 100]
  const index = bounds.indexOf(Number(key))
  return (
    index >= 0 && minutes >= bounds[index] * 60 && minutes < (bounds[index + 1] ?? Infinity) * 60
  )
}
function matchesAward(game: Game, key: string) {
  const p = game.progress
  switch (key) {
    case 'known':
      return !!p
    case 'missing':
      return !p
    case 'noTotal':
      return !!p && !p.total
    case 'complete':
      return completed(p)
    case 'zero':
      return p?.unlocked === 0
    case 'one':
      return !!p?.total && p.total - p.unlocked === 1
    case 'partial':
      return !!p?.total && p.unlocked > 0 && p.unlocked < p.total
    case 'trophies':
      return game.source === '仅奖杯记录'
    default:
      return true
  }
}
export function queryLibrary(
  index: ReturnType<typeof libraryIndex>,
  tab: Tab,
  filters: Filters,
  order: Sort,
  ascending: boolean,
) {
  const term = normalize(filters.query)
  const matches = index.rows.filter(
    (r) =>
      (!term || r.search.includes(term)) &&
      (filters.device === 'any' || r.devices.includes(filters.device)) &&
      (filters.year === 'any' || r.year === filters.year) &&
      matchesTime(r.minutes, filters.duration) &&
      matchesAward(r.game, filters.awards),
  )
  const counts = new Map(tabs.map((t) => [t, matches.filter((r) => isTab(r, t)).length]))
  const games = matches.filter((r) => isTab(r, tab)).map((r) => r.game)
  // Preserve the pinned live game in the default recent order.
  if (order !== 'date' || ascending) {
    const direction = ascending ? 1 : -1
    games.sort((a, b) => {
      if (order === 'name') return byName.compare(displayTitle(a), displayTitle(b)) * direction
      const av = orderValues[order](a),
        bv = orderValues[order](b)
      if (typeof av !== 'number' || !Number.isFinite(av))
        return typeof bv === 'number' && Number.isFinite(bv) ? 1 : 0
      if (typeof bv !== 'number' || !Number.isFinite(bv)) return -1
      return (av - bv) * direction
    })
  }
  return { games, counts }
}
