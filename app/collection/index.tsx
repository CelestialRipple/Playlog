'use client'

import { useT } from '../language'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { TiltControl } from '../room/tilt-control'
import type { connect } from './studio'
import { Rotate3D } from 'lucide-react'
import { displayTitle, type Entry, type Progress } from '../../lib/types'
import { completed, formatFor, formats, titleId } from './spec'
import './collection.css'

type Props = {
  item: Entry
  progress?: Progress
  inspect?: boolean
  mark?: ReactNode
  children: ReactNode
}

export function Collectible({ item, progress, inspect = false, mark, children }: Props) {
  const tr = useT()

  const ref = useRef<HTMLSpanElement>(null)
  const game = item.kind === 'game' ? item : undefined
  const format = game ? formatFor(game) : item.kind === 'song' ? 'vinyl' : 'film'
  const artist = item.kind === 'song' ? item.artist : undefined
  const name = displayTitle(item)
  const code = !game
    ? ''
    : game.platform === 'switch'
      ? titleId(game) || ''
      : game.id.slice(game.platform.length + 1)
  const serial = /^[a-z0-9_-]{3,20}$/i.test(code) ? code.toUpperCase() : 'PLAYLOG'
  const [near, setNear] = useState(false)
  const controller = useRef<ReturnType<typeof connect> | null>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    // Timeline rows are already windowed. Do not add a second preload margin.
    // The game grid keeps all 24 final frames so a scroll never replays a flight.
    if (root.closest('.game-shelf .grid.games, .moment') || !window.IntersectionObserver) {
      const frame = requestAnimationFrame(() => setNear(true))
      return () => cancelAnimationFrame(frame)
    }
    const observer = new IntersectionObserver(
      (entries) => setNear(entries[entries.length - 1].isIntersecting),
      { rootMargin: '140px 0px' },
    )
    // Follow the fixed slot during film and vinyl flights.
    observer.observe(root.closest('.film-open, .track') ?? root)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const root = ref.current
    if (!root || !near || !window.ResizeObserver) return
    let closed = false
    import('./studio')
      .then(({ connect }) => {
        if (closed) return
        controller.current = connect(root, format, inspect)
      })
      .catch(() => {
        /* The normal image stays visible without WebGL. */
      })
    return () => {
      closed = true
      controller.current?.dispose()
      controller.current = null
    }
  }, [item.id, game?.device, serial, format, inspect, name, artist, near])
  return (
    <span
      className="collectible"
      ref={ref}
      data-format={format}
      data-game-id={game?.id}
      data-inspect={inspect || undefined}
      data-gold={completed(progress) || undefined}
      data-device={game?.device || ''}
      data-title={name}
      data-artist={artist}
      data-serial={game ? serial : ''}
    >
      {mark && (
        <span className="print-mark" aria-hidden>
          {mark}
        </span>
      )}
      {(near || item.kind !== 'game') && children}
      <canvas aria-hidden width={1} height={1} />
      {inspect && near && <TiltControl room={controller} paused={false} />}
      {inspect && (
        <button
          type="button"
          className="turn-model"
          title={tr('拖动旋转，点击翻面')}
          aria-label={tr('翻转') + tr(formats[format].label)}
        >
          <Rotate3D size={16} strokeWidth={2.3} aria-hidden />
          {tr('翻面')}
        </button>
      )}
    </span>
  )
}
