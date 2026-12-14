import { useT } from './language'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { preload } from 'react-dom'
import { Input, NoData, Select } from 'animal-island-ui'
import { Music2, Music4, Search } from 'lucide-react'
import type { MusicLibrary, Song } from '../lib/types'
import { Paged } from './page-list'
import { day, ShelfHeading, VinylModel } from './ui'
import { vinylDelay, vinylDuration, vinylPose } from './collection/flight'
import { launchShelf } from './collection/release'
import './music.css'

function Player({ turn, album, sort }: { turn: number; album: string; sort: string }) {
  const tr = useT()

  // Show the matching still while the shared 3D renderer starts up.
  preload('/turntable.webp', { as: 'image', fetchPriority: 'high' })
  const ref = useRef<HTMLButtonElement>(null)
  const [replay, setReplay] = useState(0)
  useEffect(() => {
    const button = ref.current!
    let closed = false
    let dispose: (() => void) | undefined
    import('./collection/turntable')
      .then(({ mountPlayer }) => {
        if (!closed) dispose = mountPlayer(button)
      })
      .catch(() => {
        /* The local still uses the same camera and spindle. */
      })
    return () => {
      closed = true
      dispose?.()
    }
  }, [])
  // Search results stay immediately readable as the user types.
  useLayoutEffect(() => {
    const button = ref.current!
    const canvas = button.querySelector('canvas')!
    return launchShelf(button, {
      selector: '.grid.track-grid',
      delay: vinylDelay,
      duration: vinylDuration,
      pose: vinylPose,
      origin() {
        const box = canvas.getBoundingClientRect()
        return {
          x: box.left + box.width * Number(canvas.dataset.x ?? 0.411),
          y: box.top + box.height * Number(canvas.dataset.y ?? 0.344),
          size: box.width * 0.454,
        }
      },
    })
  }, [turn, album, sort, replay])
  return (
    <button
      ref={ref}
      type="button"
      className="record-player"
      aria-label={tr('再次播放唱片飞出动画')}
      onClick={() => setReplay((n) => n + 1)}
    >
      <canvas width={576} height={384} aria-hidden />
      <Music2 aria-hidden />
      <Music4 aria-hidden />
    </button>
  )
}

function Track({ song, open, home }: { song: Song; open: () => void; home: boolean }) {
  const tr = useT()

  return (
    <button
      type="button"
      className="track"
      aria-haspopup="dialog"
      aria-label={tr('查看《') + song.name + (tr.en ? ' · ' : '》') + song.artist + tr(' 详情')}
      onClick={open}
    >
      <VinylModel song={song} />
      {!home && (
        <span className="track-body">
          <strong>{song.name}</strong>
          <span>{song.artist}</span>
        </span>
      )}
    </button>
  )
}

export default function Music({
  music,
  home,
  open,
}: {
  music: MusicLibrary
  home: boolean
  open: (s: Song) => void
}) {
  const tr = useT()

  const { tracks, importedAt } = music
  const [sort, setSort] = useState('date')
  const [album, setAlbum] = useState('')
  const [q, setQ] = useState('')
  const [turn, setTurn] = useState(0)
  if (home && !tracks.length) return null
  const term = q.trim().normalize('NFKC').toLowerCase()
  const albums = home
    ? []
    : [...new Set(tracks.map((t) => t.album).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, tr.locale),
      )
  const rows = home
    ? tracks.slice(0, 6)
    : tracks.filter(
        (t) =>
          (!album || album === t.album) &&
          (!term ||
            [t.name, t.artist, t.album].some((s) =>
              s.normalize('NFKC').toLowerCase().includes(term),
            )),
      )
  if (sort === 'name')
    rows.sort((a, b) => a.name.localeCompare(b.name, tr.locale, { numeric: true }))
  return (
    <section className="shelf music">
      <ShelfHeading section="music" home={home}>
        {tracks.length > 0 && <Player turn={turn} album={album} sort={sort} />}
      </ShelfHeading>
      {!home && tracks.length > 0 && (
        <div
          className="music-tools"
          onKeyDown={(event) => {
            if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
            const target = event.target
            if (!(target instanceof HTMLElement) || target.role !== 'combobox') return
            requestAnimationFrame(() => {
              const id = target.getAttribute('aria-activedescendant')
              if (id) document.getElementById(id)?.scrollIntoView({ block: 'nearest' })
            })
          }}
        >
          <div className="music-count" aria-live="polite">
            <b>{rows.length}</b> {tr('首', rows.length)}
          </div>
          <Input
            prefix={<Search size={17} />}
            className="music-search"
            value={q}
            allowClear
            onClear={() => setQ('')}
            clearAriaLabel={tr('清除搜索')}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tr('搜索歌曲、艺人或专辑')}
            aria-label={tr('搜索音乐库')}
          />
          <Select
            aria-label={tr('专辑筛选')}
            className="album-select"
            placeholder={tr('全部专辑')}
            showSearch
            optionFilterProp="label"
            notFoundContent={tr('没有找到专辑')}
            allowClear={!!album}
            clearAriaLabel={tr('清除专辑筛选')}
            value={String(albums.indexOf(album) + 1)}
            onChange={(key) => setAlbum(albums[Number(key) - 1] ?? '')}
            onClear={() => setAlbum('')}
            options={[
              { key: '0', label: tr('全部专辑') },
              ...albums.map((label, i) => ({ key: String(i + 1), label })),
            ]}
          />
          <Select
            aria-label={tr('音乐排序')}
            className="sort-select"
            value={sort}
            onChange={setSort}
            options={[
              { key: 'date', label: tr('最近播放') },
              { key: 'name', label: tr('歌曲名称') },
            ]}
          />
        </div>
      )}
      <Paged
        key={JSON.stringify([term, sort, album])}
        label={tr('音乐翻页')}
        grid="grid track-grid"
        onTurn={home ? undefined : () => setTurn((n) => n + 1)}
        items={rows}
        render={(t) => <Track key={t.id} song={t} home={home} open={() => open(t)} />}
      />
      {!rows.length && (
        <NoData
          variant={tracks.length ? 'search' : 'simple'}
          title={tracks.length ? tr('没有匹配的歌曲') : tr('还没有导入音乐播放历史。')}
        />
      )}
      {!home && importedAt && (
        <p className="music-foot">
          {tr('资料库导入于')} {day(importedAt, true)} {tr('· 每首歌只展示最近一次播放时间')}
        </p>
      )}
    </section>
  )
}
