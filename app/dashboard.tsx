'use client'
import { presenceDelay, syncMs } from '../lib/sync-policy.ts'
import { siteOwner } from '../lib/site-config.ts'

import { useT } from './language'
import { browserText } from '../lib/i18n'
import { apiPath } from './space'
import { Button, Card, Input, NoData, Tabs } from 'animal-island-ui'
import type { Weather } from './room/weather'
import Lounge from './room'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { ChevronRight, Search, RefreshCw } from 'lucide-react'
import {
  displayTitle,
  labels,
  newest,
  platforms,
  recentGames,
  type Activity,
  type MusicLibrary,
  type Entry,
  type Feed,
} from '../lib/types'
import Navigation from './navigation'
import { TideFooter } from './footer'
import Library from './library'
import { ConsoleRack, LibraryMode } from './collection/rack'
import { CinemaReel } from './collection/cinema'
import { PileButton } from './collection/pile'
import Timeline from './collection/timeline'
import Music from './music'
import { Paged } from './page-list'
import { Details, Modal, MovieCard, Row, ShelfHeading, status } from './ui'

import { pages, type Page } from './navigation'
type Overlay = 'search' | Entry | null
const Analysis = dynamic(() => import('./analysis'), {
  loading: function LoadingAnalysis() {
    const tr = useT()
    return (
      <p className="caption" role="status">
        {tr('正在整理游戏记录…')}
      </p>
    )
  },
})

function subscribe(callback: () => void) {
  window.addEventListener('hashchange', callback)
  return () => window.removeEventListener('hashchange', callback)
}

function currentPage(value: string): Page {
  const hash = value.slice(1)
  return Object.hasOwn(pages, hash) ? (hash as Page) : 'home'
}

function useActivity(initial: Activity) {
  const [received, setData] = useState<Activity & { canManage?: boolean }>()
  const data = received ?? initial
  const [busy, setBusy] = useState(true)
  const [initializing, setInitializing] = useState(true)
  const [failed, setFailed] = useState(false)
  const active = useRef<AbortController | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const read = useCallback(async function readActivity(historyOnly = false) {
    if (historyOnly) active.current?.abort()
    else if (active.current || document.hidden) return
    window.clearTimeout(timer.current)
    let delay = syncMs.presence
    const ctrl = new AbortController()
    active.current = ctrl
    setBusy(true)
    try {
      const response = await fetch(apiPath('activity'), {
        cache: 'no-store',
        headers: historyOnly ? { 'X-Playlog': 'history' } : undefined,
        signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(20000)]),
      })
      if (!response.ok) throw new Error('Fetch failed')
      const next: Activity & { canManage?: boolean } = await response.json()
      if (active.current !== ctrl) return
      delay = presenceDelay(next.feeds, response.headers.get('date'))
      setData(next)
      setFailed(false)
    } catch {
      if (!ctrl.signal.aborted) setFailed(true)
      if (historyOnly) throw Error('Reload failed')
    } finally {
      if (active.current === ctrl) {
        setBusy(false)
        setInitializing(false)
        active.current = null
        timer.current = window.setTimeout(() => void readActivity(), delay)
      }
    }
  }, [])
  const refresh = useCallback(() => read(), [read])
  useEffect(() => {
    timer.current = window.setTimeout(refresh, 0)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('online', refresh)
    return () => {
      window.clearTimeout(timer.current)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('online', refresh)
      active.current?.abort()
      active.current = null
    }
  }, [refresh])
  return { data, busy, initializing, refresh, read, failed }
}

function ShelfTabs({
  home,
  active,
  tabs,
  label,
  children,
}: {
  home: boolean
  active: string
  tabs: { key: string; label: ReactNode }[]
  label: string
  children: ReactNode
}) {
  if (home) return children
  return (
    <Tabs
      aria-label={label}
      className="shelf-tabs"
      activeKey={active}
      onChange={(key) => {
        window.location.hash = key
      }}
      items={tabs.map((tab) => ({ ...tab, children: tab.key === active ? children : null }))}
    />
  )
}

function HistoryButton({
  source,
  reload,
}: {
  source: Feed['platform']
  reload: () => Promise<void>
}) {
  const tr = useT()

  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  async function run() {
    setPending(true)
    setMessage('')
    try {
      const uid = location.pathname.split('/')[2] || siteOwner
      const response = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Playlog': '1' },
        body: JSON.stringify({ action: 'connection', operation: 'refresh-history', source, uid }),
        signal: AbortSignal.timeout(35000),
      })
      const data = await response.json()
      if (!response.ok) {
        setMessage(data.error || tr('刷新未完成。'))
        return
      }
      await reload()
      setMessage(tr('已刷新'))
    } catch {
      setMessage(tr('暂时无法刷新，请稍后重试。'))
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      {' '}
      <Button size="small" disabled={pending} onClick={run} icon={<RefreshCw size={14} />}>
        {pending ? tr('同步中…') : tr('刷新历史')}
      </Button>{' '}
      <span role="status">{tr(message)}</span>
    </>
  )
}
function emptyMessage(f?: Feed) {
  const tr = browserText()

  if (!f) return tr('还没有游玩记录')
  if (!f.configured) return labels[f.platform] + tr(' 未连接，暂无游玩记录。')
  if (f.failed || f.stale) return labels[f.platform] + tr(' 暂时无法同步，请稍后重试。')
  if (f.platform === 'epic')
    return f.libraryUpdatedAt
      ? tr('Epic 档案已连接。egdata 暂无公开游戏，后续记录会自动显示。')
      : tr('Epic 档案已连接，等待首次同步。')
  if (f.platform === 'switch')
    return f.historyConnected
      ? tr('Nintendo Store 暂无可读取的游戏。')
      : tr('还没有观测到游戏。连接 Nintendo Store 可同步账号历史。')
  return tr('该平台暂无可见的游玩记录。')
}

function SearchBox({ items, show }: { items: Entry[]; show: (item: Entry) => void }) {
  const tr = useT()

  const [query, setQuery] = useState('')
  const normalize = (value: string) =>
    value
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s:·™-]/g, '')
  const term = normalize(query)
  const matches = items.filter((i) =>
    [
      i.name,
      i.originalName,
      i.kind === 'game'
        ? labels[i.platform]
        : i.kind === 'song'
          ? tr('音乐 Apple Music ') + i.artist + ' ' + i.album
          : tr('豆瓣'),
      displayTitle(i),
    ].some((s) => s && normalize(s).includes(term)),
  )
  return (
    <div className="search-body">
      <Input
        prefix={<Search size={18} />}
        allowClear
        onClear={() => setQuery('')}
        clearAriaLabel={tr('清除搜索')}
        aria-label={tr('搜索游戏、影视和音乐')}
        placeholder={tr('搜索游戏、影视和音乐')}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="results">
        <Paged
          key={term}
          limit={30}
          items={matches}
          label={tr('搜索翻页')}
          render={(i) => <Row key={i.id} item={i} open={() => show(i)} />}
        />
        {!matches.length && <NoData variant="search" title={tr('没有找到相关记录')} />}
      </div>
    </div>
  )
}

function viewHash() {
  return location.hash
}

interface DashboardProps {
  overview?: ReactNode
  initial: Activity
  canEdit: boolean
  music: MusicLibrary
}

export default function Dashboard({ initial, ...props }: DashboardProps) {
  const activity = useActivity(initial)
  return <DashboardView {...props} activity={activity} />
}

export function DashboardView({
  overview,
  canEdit,
  music,
  activity,
  lightHour,
  weather,
  roomTools,
}: Omit<DashboardProps, 'initial'> & {
  activity: ReturnType<typeof useActivity>
  lightHour?: number
  weather?: Weather
  roomTools?: ReactNode
}) {
  const tr = useT()
  const { data, busy, initializing, refresh, read, failed } = activity
  const [detailed, setDetailed] = useState(false)
  const [turn, setTurn] = useState(0)
  const [filmTurn, setFilmTurn] = useState(0)
  const [overlay, setOverlay] = useState<Overlay>(null)
  // A URL fragment never reaches the server. Wait for the browser snapshot
  // before starting the home room, preview images and achievement requests.
  const route = useSyncExternalStore(subscribe, viewHash, () => null)
  const hash = route ?? ''
  const filter = platforms.find((p) => hash === '#games-' + p)
  const movieFilter =
    hash === '#movies-watching'
      ? '在看'
      : hash === '#movies-seen'
        ? '看过'
        : hash === '#movies-wish'
          ? '想看'
          : null
  const reportYear = hash.match(/^#analysis-(\d{4})$/)?.[1]
  const page = reportYear
    ? 'analysis'
    : filter
      ? 'games'
      : movieFilter
        ? 'movies'
        : currentPage(hash)
  const home = route !== null && page === 'home'
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [hash])
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        document.querySelector<HTMLElement>('.paper-menu')?.hidePopover?.()
        setOverlay('search')
      }
    }
    document.addEventListener('keydown', keydown)
    return () => document.removeEventListener('keydown', keydown)
  }, [])

  const feeds: Feed[] = failed
    ? data.feeds.map((f) => ({ ...f, failed: f.configured, presence: { state: 'unknown' } }))
    : data.feeds
  const games = recentGames(feeds)
  const films = data.douban.movies
  const selected = feeds.find((f) => f.platform === filter)
  const shownGames = games.filter((g) => !filter || g.platform === filter)
  const shownMovies = home
    ? films.filter((m) => m.action !== '想看').slice(0, 6)
    : films.filter((m) => !movieFilter || m.action === movieFilter)
  const items = overlay === 'search' ? newest<Entry>([...games, ...films, ...music.tracks]) : []
  const stale = feeds.filter((f) => f.stale || f.failed).map((f) => labels[f.platform])
  if (data.appSyncFailed) stale.push(tr('快捷指令'))
  if (data.douban.stale) stale.push(tr('豆瓣'))

  return (
    <>
      <div className={page === 'home' ? 'island-viewport' : undefined}>
        <Navigation page={page} canEdit={canEdit} search={() => setOverlay('search')} />
        {home && (
          <Lounge
            lightHour={lightHour}
            weather={weather}
            roomTools={roomTools}
            feeds={feeds}
            loading={initializing}
            app={failed ? undefined : data.app}
            appTimes={failed ? undefined : data.appTimes}
            appSyncFailed={failed || data.appSyncFailed}
            open={setOverlay}
          />
        )}
      </div>
      <main className={home ? 'wrap recent' : 'wrap'} id="records">
        {(failed || (!!stale.length && !busy)) && (
          <Card className="notice" type="dashed" role="status">
            {failed ? tr('同步失败') : stale.join(tr.en ? ', ' : '、') + tr(' 暂时无法同步')}
            {tr('，已有记录可能不是最新的。')}
            <Button onClick={refresh} size="small">
              {tr('重试')}
            </Button>
          </Card>
        )}
        {(home || page === 'games') && (
          <section className={home ? 'shelf' : 'shelf game-shelf'}>
            <ShelfHeading section="games" home={home}>
              <div className="library-actions">
                <PileButton games={initializing ? [] : games} inspect={setOverlay} />
                <LibraryMode detailed={detailed} change={setDetailed} />
              </div>
            </ShelfHeading>
            {!home && (
              <ConsoleRack
                active={filter ?? 'all'}
                turn={turn}
                games={games}
                ready={!initializing}
              />
            )}
            {selected?.configured && (
              <p className="caption">
                {labels[selected.platform]} · {status(selected, busy)}
                {selected.platform === 'switch' &&
                  (selected.historyConnected
                    ? selected.historyFailed
                      ? tr(' · Nintendo Store 同步失败，显示缓存')
                      : selected.historyImported
                        ? tr(' · 已导入的游玩记录与状态观测')
                        : tr(' · Nintendo Store 历史与状态观测')
                    : tr(' · 仅包含状态观测'))}
                {'canManage' in data &&
                  data.canManage === true &&
                  (selected.platform !== 'switch' || selected.historyConnected) && (
                    <HistoryButton
                      key={selected.platform}
                      source={selected.platform}
                      reload={() => read(true)}
                    />
                  )}
                {selected.platform === 'switch' && canEdit && !selected.historyConnected && (
                  <Link className="history-link" href="/settings#switch" prefetch={false}>
                    {tr('连接游玩历史')}
                  </Link>
                )}
              </p>
            )}
            {selected && !selected.configured && canEdit && (
              <Link className="setup-link" href={'/settings#' + selected.platform}>
                {tr('连接')} {labels[selected.platform]} <ChevronRight size={16} />
              </Link>
            )}
            <Library
              key={filter ?? hash}
              compact={home || !detailed}
              onTurn={() => setTurn((n) => n + 1)}
              home={home}
              data={data}
              games={shownGames}
              open={setOverlay}
              empty={
                busy && selected?.configured !== false
                  ? tr('正在同步游玩记录…')
                  : emptyMessage(selected)
              }
            />
          </section>
        )}
        {(home || page === 'movies') && (
          <section className={home ? 'shelf' : 'shelf cinema'}>
            <ShelfHeading section="movies" home={home}>
              {!!shownMovies.length && <CinemaReel batch={hash} turn={filmTurn} />}
            </ShelfHeading>
            <ShelfTabs
              home={home}
              label={tr('观看状态')}
              active={movieFilter ? hash.slice(1) : 'movies'}
              tabs={(['全部', '看过', '在看', '想看'] as const).map((label, i) => ({
                key: ['movies', 'movies-seen', 'movies-watching', 'movies-wish'][i],
                label: (
                  <span className="filter-caption">
                    {tr(label)}
                    <span className="film-count">
                      {label === '全部'
                        ? films.length
                        : films.filter((m) => m.action === label).length}
                    </span>
                  </span>
                ),
              }))}
            >
              {!home && (data.douban.syncing || data.douban.degraded) && (
                <p className="caption">
                  {data.douban.syncing ? tr('正在补齐历史') : tr('已读取公开记录')} · {films.length}{' '}
                  / {data.douban.total ?? films.length} {tr('项')}
                  {!data.douban.syncing && tr('，部分条目暂不可用')}
                </p>
              )}
              <Paged
                key={hash}
                items={shownMovies}
                grid="grid movies"
                onTurn={home ? undefined : () => setFilmTurn((n) => n + 1)}
                label={tr('影视翻页')}
                render={(m, slot) => <MovieCard item={m} key={slot} open={setOverlay} />}
              />
              {!shownMovies.length && (
                <NoData
                  variant="simple"
                  title={
                    !data.douban.configured
                      ? tr('豆瓣未连接')
                      : busy
                        ? tr('正在同步豆瓣…')
                        : tr('暂无相关影视记录')
                  }
                />
              )}
            </ShelfTabs>
          </section>
        )}
        {(home || page === 'music') && (
          <Music key={page} music={music} home={home} open={setOverlay} />
        )}
        {page === 'timeline' && (
          <Timeline games={games} movies={films} busy={busy} open={setOverlay} />
        )}
        {page === 'analysis' && (
          <Analysis year={reportYear} feeds={feeds} initializing={initializing} open={setOverlay} />
        )}
        {(home || route === null) && overview}
      </main>
      <TideFooter busy={busy} refresh={refresh} />
      {overlay && (
        <Modal
          key={overlay === 'search' ? 'search' : overlay.id}
          showcase={overlay !== 'search' && overlay.kind !== 'game'}
          label={overlay === 'search' ? tr('搜索') : overlay.name}
          close={() => setOverlay(null)}
        >
          {overlay === 'search' ? (
            <SearchBox items={items} show={setOverlay} />
          ) : (
            <Details item={overlay} />
          )}
        </Modal>
      )}
    </>
  )
}
