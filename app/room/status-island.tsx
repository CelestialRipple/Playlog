import { useT } from '../language'
import { useEffect, useId, useRef, useState } from 'react'
import { ChevronUp, CircleDashed, Laptop, MoonStar, Smartphone } from 'lucide-react'
import { labels, livePlatforms, recentTime, type AppSnapshot, type Feed } from '../../lib/types'
import { PlatformIcon, status } from '../ui'
import { appAge, islandState } from './state'
import './status-island.css'

const personal = { Mac: Laptop, iPhone: Smartphone }
type Props = AppSnapshot & { feeds: Feed[]; appSyncFailed?: boolean; now: number; loading: boolean }

export function StatusIsland({ feeds, app: event, appTimes, appSyncFailed, now, loading }: Props) {
  const tr = useT()

  const [mode, setMode] = useState<'closed' | 'peek' | 'pinned'>('closed')
  const root = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const id = useId()
  const expanded = mode !== 'closed'
  const { summary, app, offline } = islandState(feeds, event, now)
  const Device = app && personal[app.device]
  useEffect(() => {
    if (!expanded) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setMode('closed')
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return
      if (root.current?.contains(document.activeElement))
        toggle.current?.focus({ preventScroll: true })
      setMode('closed')
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [expanded])

  return (
    <div
      ref={root}
      className="status-island"
      data-expanded={expanded}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && mode === 'closed' && matchMedia('(hover: hover)').matches)
          setMode('peek')
      }}
      onPointerLeave={() => {
        if (mode === 'peek' && !root.current?.querySelector('.status-panel:focus-within'))
          setMode('closed')
      }}
    >
      <button
        ref={toggle}
        className="status-toggle"
        type="button"
        title={expanded ? tr('收起设备状态') : tr('展开全部设备状态')}
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setMode(mode === 'pinned' ? 'closed' : 'pinned')}
      >
        <span
          className="status-summary"
          aria-live="polite"
          aria-atomic="true"
          data-count={summary.length}
        >
          {loading ? (
            <>
              <CircleDashed className="spinning" aria-hidden /> {tr('同步中')}
            </>
          ) : summary.length ? (
            summary.map((f) => (
              <span key={f.platform} data-state={f.presence.state}>
                <PlatformIcon platform={f.platform} />
                <b>{labels[f.platform]}</b>
                <small>{status(f)}</small>
              </span>
            ))
          ) : app && Device ? (
            <>
              <Device aria-hidden />
              <b>{app.device}</b>
              <span className="latest-app">{app.app}</span>
              <time dateTime={app.at}>{appAge(app.at, now)}</time>
            </>
          ) : (
            <>
              <MoonStar aria-hidden />
              {offline ? tr('全部离线') : tr('状态待确认')}
            </>
          )}
        </span>
        <ChevronUp className="status-arrow" aria-hidden />
      </button>
      <div
        className="status-panel"
        id={id}
        role="group"
        aria-label={tr('全部设备状态')}
        inert={!expanded}
      >
        {livePlatforms.map((platform) => {
          const feed = feeds.find((f) => f.platform === platform)
          return (
            <a
              key={platform}
              href={'#games-' + platform}
              data-state={feed?.failed || !feed?.configured ? 'unknown' : feed.presence.state}
            >
              <PlatformIcon platform={platform} />
              <b>{labels[platform]}</b>
              <small>{feed ? status(feed, loading) : loading ? tr('同步中') : tr('未连接')}</small>
            </a>
          )
        })}
        {(['Mac', 'iPhone'] as const).map((name) => {
          const Icon = personal[name]
          const report = app?.device === name ? app : undefined
          const at = recentTime(appTimes?.[name] ?? report?.at, now)
          return (
            <span
              key={name}
              data-state={at ? 'recent' : 'unknown'}
              title={report?.app ?? (at ? new Date(at).toLocaleString(tr.locale) : undefined)}
            >
              <Icon aria-hidden />
              <b>{name}</b>
              <small>
                {at
                  ? appAge(at, now)
                  : loading
                    ? tr('同步中')
                    : appSyncFailed
                      ? tr('暂不可用')
                      : tr('暂无上报')}
              </small>
            </span>
          )
        })}
      </div>
    </div>
  )
}
