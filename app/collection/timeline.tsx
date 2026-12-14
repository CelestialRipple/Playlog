'use client'

import { siteTimeZone } from '../../lib/site-config.ts'
import { useT } from '../language'
import { memo, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { NoData } from 'animal-island-ui'
import { CalendarDays, ChevronDown } from 'lucide-react'
import { displayTitle, newest, type Game, type Movie } from '../../lib/types'
import { FilmModel, GameModel, ShelfHeading } from '../ui'
import { focalRow, scrollPose, timelineDraw, visibleRows } from './timeline-motion'
import './timeline.css'

type RecordItem = Game | Movie
type Props = {
  games: Game[]
  movies: Movie[]
  busy: boolean
  open: (item: RecordItem) => void
}

const year = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', timeZone: siteTimeZone })

const date = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: siteTimeZone,
})

const Moment = memo(function Moment({ item, open }: { item: RecordItem; open: Props['open'] }) {
  const tr = useT()

  const stamp = item.date
    ? date.format(new Date(item.date)).replaceAll('/', tr.en ? '-' : '.')
    : tr('日期未知')
  return (
    <button
      className="moment"
      type="button"
      aria-haspopup="dialog"
      aria-label={stamp + tr('，查看《') + displayTitle(item) + tr('》详情')}
      onClick={(event) => {
        const poster = item.kind === 'movie' && event.currentTarget.querySelector('img')
        open(poster && poster.naturalWidth ? { ...item, cover: poster.currentSrc } : item)
      }}
    >
      <span className="moment-model" aria-hidden>
        {item.kind === 'game' ? (
          <GameModel game={item} progress={item.progress} />
        ) : (
          <FilmModel item={item} />
        )}
      </span>
      <time dateTime={item.date}>{stamp}</time>
    </button>
  )
})

function Track({
  items,
  open,
  years,
}: {
  items: RecordItem[]
  open: Props['open']
  years: Map<string, number>
}) {
  const tr = useT()

  const list = useRef<HTMLOListElement>(null)
  const count = items.length
  // Measure before mounting any media, including on a direct year jump.
  const [{ start, end }, setRange] = useState({ start: 0, end: 0 })
  useLayoutEffect(() => {
    const track = list.current!
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    function update() {
      frame = 0
      const { top, height } = track.getBoundingClientRect()
      if (!height) return
      const viewport = window.innerHeight
      const next = visibleRows(count, top, height, viewport)
      if (next.start !== start || next.end !== end) setRange(next)
      const step = height / count
      const remaining = document.documentElement.scrollHeight - viewport - window.scrollY
      const center = focalRow(count, top, step, viewport, window.scrollY, remaining)
      for (const row of track.querySelectorAll<HTMLElement>('.moment')) {
        const index = Number(row.parentElement!.dataset.index)
        const focused = index === Math.round(center)
        row.toggleAttribute('data-current', focused)
        const { turn, focus } = scrollPose(index - center)
        const rotation = reduce.matches ? '0' : (index % 2 ? -turn : turn).toFixed(3)
        row.style.setProperty('--focus', reduce.matches ? '0' : focus.toFixed(3))
        if (row.style.getPropertyValue('--turn') === rotation) continue
        row.style.setProperty('--turn', rotation)
        timelineDraw.get(row)?.()
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    const size = new ResizeObserver(schedule)
    size.observe(track)
    size.observe(document.body)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    reduce.addEventListener('change', schedule)
    return () => {
      cancelAnimationFrame(frame)
      size.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      reduce.removeEventListener('change', schedule)
    }
  }, [count, start, end, items])

  function jump(index: number) {
    const { top, height } = list.current!.getBoundingClientRect()
    window.scrollBy({
      top: top + ((index + 0.5) * height) / count - innerHeight * 0.48,
      behavior: 'instant',
    })
  }

  return (
    <>
      <ShelfHeading section="timeline">
        {years.size > 1 && (
          <label className="timeline-jump">
            <CalendarDays aria-hidden />
            {tr('跳至年份')}
            <ChevronDown aria-hidden />
            <select
              aria-label={tr('跳至年份')}
              value=""
              onChange={(e) => jump(Number(e.target.value))}
            >
              <option value="" disabled>
                {tr('跳至年份')}
              </option>
              {Array.from(years, ([label, index]) => (
                <option key={label} value={index}>
                  {tr.en ? label.replace('年', '') : label}
                </option>
              ))}
            </select>
          </label>
        )}
      </ShelfHeading>
      <ol
        ref={list}
        className="timeline-track"
        aria-label={tr('最近游玩与观影记录')}
        style={{ '--count': count } as CSSProperties}
      >
        {items.slice(start, end).map((item, offset) => {
          const index = start + offset
          return (
            <li
              key={item.id}
              data-index={index}
              data-side={index % 2 ? 'right' : 'left'}
              aria-posinset={index + 1}
              aria-setsize={count}
              style={{ '--row': index } as CSSProperties}
            >
              <Moment item={item} open={open} />
            </li>
          )
        })}
      </ol>
      <p className="timeline-end">
        {tr('已看完全部')} {count} {tr('条记录', count)}
      </p>
    </>
  )
}

export default function Timeline({ games, movies, busy, open }: Props) {
  const tr = useT()

  const items = newest<RecordItem>([
    ...games.filter((g) => !g.unplayed && !g.software && (g.platform !== 'epic' || g.date)),
    ...movies.filter((m) => m.action !== '想看'),
  ])
  const years = new Map<string, number>()
  for (const [i, item] of items.entries()) {
    if (!item.date) continue
    const label = year.format(new Date(item.date))
    if (!years.has(label)) years.set(label, i)
  }
  return (
    <section className="shelf timeline">
      {items.length ? (
        <Track items={items} open={open} years={years} />
      ) : (
        <>
          <ShelfHeading section="timeline" />
          <NoData variant="simple" title={busy ? tr('同步中…') : tr('暂无记录')} />
        </>
      )}
    </section>
  )
}
