import { useT } from './language'
import { apiPath } from './space'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Search,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react'
import {
  libraryIndex,
  queryLibrary,
  ascendingByDefault,
  durationOptions,
  initialFilters,
  type Filters,
  type Sort,
  type Tab,
} from '../lib/library'
import './library.css'
import { Pager } from './page-list'
import { Button, Input, Select, NoData } from 'animal-island-ui'
import {
  labels,
  distinctTitles,
  displayTitle,
  type Activity,
  type Game,
  type ProgressMap,
} from '../lib/types'
import { GameCard, GameModel } from './ui'

function useProgress(items: Game[], refresh: Activity) {
  const [progress, setProgress] = useState<ProgressMap>({})
  const ids = items
    .filter((item) => item.platform !== 'switch' && item.platform !== 'epic' && !item.unplayed)
    .map((g) => g.id)
    .join(',')
  useEffect(() => {
    if (!ids) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      fetch(apiPath('achievements') + '?' + new URLSearchParams({ ids }), {
        cache: 'no-store',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]),
      })
        .then((r) => (r.ok ? r.json() : {}))
        .then((result) => {
          if (!controller.signal.aborted) setProgress(result)
        })
        .catch(() => {})
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [ids, refresh])
  return progress
}

const pageSize = 24
export default function Library({
  games,
  compact,
  data,
  home,
  open,
  onTurn,
  empty,
}: {
  games: Game[]
  compact: boolean
  data: Activity
  home: boolean
  open: (item: Game) => void
  onTurn: () => void
  empty: string
}) {
  const tr = useT()

  const [page, setPage] = useState(1)
  const ref = useRef<HTMLDivElement>(null)
  const index = useMemo(() => libraryIndex(games), [games])
  const [sort, setSort] = useState<{ key: Sort; ascending: boolean }>()
  const [show, setShow] = useState<Tab>('全部')
  const [expanded, setExpanded] = useState(false)
  const [filters, setFilters] = useState<Filters>(initialFilters)
  const display = home ? '玩过' : show
  const order = home ? 'date' : (sort?.key ?? index.defaultOrder)
  const ascending = sort?.ascending ?? ascendingByDefault(order)
  const { games: filtered, counts } = useMemo(
    () => queryLibrary(index, display, filters, order, ascending),
    [index, display, filters, order, ascending],
  )
  const filterCount = Object.entries(filters).filter(
    ([k, v]) => initialFilters[k as keyof Filters] !== v,
  ).length
  const reset = () => {
    setPage(1)
    setShow('全部')
    setFilters(initialFilters)
    setSort(undefined)
  }
  function change(key: keyof Filters, value: string) {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setPage(1)
  }
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const current = Math.min(page, pages)
  const start = (current - 1) * pageSize
  const items = home
    ? distinctTitles(filtered.filter((g) => g.platform !== 'epic' || g.date)).slice(0, 6)
    : filtered.slice(start, start + pageSize)
  const progress = useProgress(home ? [] : items, data)
  function go(p: number) {
    if (p === current) return
    setPage(p)
    const target = ref.current?.parentElement?.querySelector('.console-rack') ?? ref.current
    target?.scrollIntoView({ block: 'start', behavior: 'instant' })
    onTurn()
  }
  return (
    <div ref={ref} className="library">
      {!home && games.length > 0 && (
        <>
          <div className="library-tools">
            <div className="library-count" aria-live="polite">
              <b>{filtered.length}</b> {tr('项', filtered.length)}
              {pages > 1 && (
                <span>
                  {' '}
                  · {start + 1}–{start + items.length}
                </span>
              )}
            </div>
            {index.availableTabs.length > 1 && (
              <div className="played-filters" role="group" aria-label={tr('游玩情况')}>
                {index.availableTabs.map((f) => (
                  <Button
                    size="small"
                    type={display === f ? 'primary' : 'text'}
                    key={f}
                    aria-pressed={display === f}
                    onClick={() => {
                      setShow(f)
                      setPage(1)
                    }}
                  >
                    {tr(f)}
                    {f !== '全部' && <span> {counts.get(f)}</span>}
                  </Button>
                ))}
              </div>
            )}
            <div className="catalog-controls">
              <Button
                size="small"
                icon={<SlidersHorizontal size={16} />}
                aria-expanded={expanded}
                aria-controls="catalog-refine"
                type={expanded || filterCount ? 'primary' : 'default'}
                onClick={() => setExpanded(!expanded)}
              >
                {tr('筛选')}
                {filterCount ? ' · ' + filterCount : ''}
              </Button>
              <Select
                className="sort-select"
                aria-label={tr('游戏排序')}
                value={order}
                onChange={(key) => {
                  const next = key as Sort
                  setSort({ key: next, ascending: ascendingByDefault(next) })
                  setPage(1)
                }}
                options={index.sorting.map((o) => ({ ...o, label: tr(o.label) }))}
              />
              <button
                type="button"
                className="catalog-direction"
                aria-label={ascending ? tr('当前升序，切换为降序') : tr('当前降序，切换为升序')}
                title={ascending ? tr('切换为降序') : tr('切换为升序')}
                onClick={() => {
                  setSort({ key: order, ascending: !ascending })
                  setPage(1)
                }}
              >
                {ascending ? <ArrowUpNarrowWide /> : <ArrowDownWideNarrow />}
              </button>
            </div>
          </div>
          <div id="catalog-refine" hidden={!expanded} className="catalog-refine">
            {expanded && (
              <>
                <div className="catalog-fields">
                  <div className="catalog-search">
                    <span>{tr('搜索游戏')}</span>
                    <Input
                      prefix={<Search size={16} />}
                      allowClear
                      onClear={() => change('query', '')}
                      clearAriaLabel={tr('清除游戏搜索')}
                      aria-label={tr('搜索当前游戏库')}
                      value={filters.query}
                      placeholder={tr('名称、原名或 ID')}
                      onChange={(e) => change('query', e.target.value)}
                    />
                  </div>
                  <div>
                    <span>{tr('累计时长')}</span>
                    <Select
                      aria-label={tr('筛选时长')}
                      options={durationOptions.map((o) => ({ ...o, label: tr(o.label) }))}
                      value={filters.duration}
                      onChange={(v) => change('duration', v)}
                    />
                  </div>
                  <div>
                    <span>{tr('成就与奖杯')}</span>
                    <Select
                      aria-label={tr('筛选成就')}
                      options={index.awards.map((o) => ({ ...o, label: tr(o.label) }))}
                      value={filters.awards}
                      onChange={(v) => change('awards', v)}
                    />
                  </div>
                  <div>
                    <span>{tr('最近游玩年份')}</span>
                    <Select
                      aria-label={tr('最近游玩年份')}
                      value={filters.year}
                      options={[
                        { key: 'any', label: tr('全部年份') },
                        ...index.years.map((y) => ({
                          key: y,
                          label: y === 'unknown' ? tr('日期未知') : y + tr(' 年'),
                        })),
                      ]}
                      onChange={(v) => change('year', v)}
                    />
                  </div>
                  {index.devices.length > 0 && (
                    <div>
                      <span>{tr('游玩设备')}</span>
                      <Select
                        aria-label={tr('筛选设备')}
                        value={filters.device}
                        options={[
                          { key: 'any', label: tr('全部设备') },
                          ...index.devices.map((d) => ({ key: d, label: d })),
                        ]}
                        onChange={(v) => change('device', v)}
                      />
                    </div>
                  )}
                </div>
                <div className="catalog-coverage">
                  <span>
                    {tr('已选')} {filtered.length} {tr('项中，有时长')}{' '}
                    {filtered.filter((g) => g.minutes != null).length} {tr('项 · 有成就记录')}{' '}
                    {filtered.filter((g) => g.progress).length} {tr('项 · 有成就总数')}{' '}
                    {filtered.filter((g) => g.progress?.total).length} {tr('项')}
                    {games.some((g) => g.platform === 'switch') && (
                      <small>{tr('分析页会排除应用，并合并两代 Switch 上的同一款游戏。')}</small>
                    )}
                  </span>
                  <Button size="small" type="text" icon={<RotateCcw size={14} />} onClick={reset}>
                    {tr('重置')}
                  </Button>
                </div>
              </>
            )}
          </div>
          {!expanded && filterCount > 0 && (
            <div className="catalog-applied">
              <span>
                {tr('已应用')} {filterCount} {tr('项筛选', filterCount)}
              </span>
              <Button size="small" type="text" onClick={reset}>
                {tr('清除筛选')}
              </Button>
            </div>
          )}
        </>
      )}
      {!home && display === '未知' && (
        <p className="caption">{tr('没有足够的游玩记录，暂时无法判断这些游戏是否玩过。')}</p>
      )}
      {!home && display === '白金' && (
        <p className="caption">
          {tr('PSN 按白金杯统计。其他平台按 100% 计算，Steam 也计入完成奖章与完满主义者展柜。')}
        </p>
      )}
      {!home && display === '库外' && (
        <p className="caption">
          {tr(
            '这些记录来自近期游玩或已启用的本地补充数据，可能包含家庭共享、试玩版和已移出游戏库的项目。Steam 未提供每条记录的许可来源。',
          )}
        </p>
      )}
      <div className={compact ? 'grid games compact-games' : 'grid games'}>
        {items.map((item) => {
          const stats = progress[item.id] ?? item.progress
          const inspect = () => open({ ...item, progress: stats })
          if (compact) {
            const title =
              displayTitle(item) +
              ' · ' +
              (item.device || labels[item.platform]) +
              (item.source === '仅奖杯记录' ? tr(' · 仅奖杯记录') : '')
            return (
              <button
                type="button"
                className="game-open"
                key={item.id}
                title={title}
                aria-label={tr('查看 ') + title + tr(' 详情')}
                aria-haspopup="dialog"
                onClick={inspect}
              >
                <GameModel game={item} progress={stats} />
              </button>
            )
          }
          return (
            <GameCard
              key={item.id}
              item={item}
              progress={stats}
              playing={data.feeds.some((f) => f.presence.current?.id === item.id)}
              open={inspect}
            />
          )
        })}
      </div>
      {!items.length && (
        <NoData variant="simple" title={!home && games.length ? tr('没有符合条件的游戏') : empty} />
      )}
      {!home && <Pager page={current} pages={pages} onPage={go} label={tr('游戏翻页')} />}
    </div>
  )
}
