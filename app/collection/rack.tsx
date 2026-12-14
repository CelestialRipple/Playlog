import { useT } from '../language'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Gamepad2, LayoutGrid, List } from 'lucide-react'
import { labels, platforms, type Game, type Platform } from '../../lib/types'
import { PlatformIcon } from '../ui'
import { artwork } from './cover-sheet'
import { launch } from './launch'
import './rack.css'

export function LibraryMode({
  detailed,
  change,
}: {
  detailed: boolean
  change: (value: boolean) => void
}) {
  const tr = useT()

  return (
    <div className="library-mode" role="group" aria-label={tr('游戏库显示模式')}>
      <button type="button" aria-pressed={!detailed} onClick={() => change(false)}>
        <LayoutGrid aria-hidden />
        {tr('收藏')}
      </button>
      <button type="button" aria-pressed={detailed} onClick={() => change(true)}>
        <List aria-hidden />
        {tr('详细')}
      </button>
    </div>
  )
}

const choices = ['all', ...platforms] as const
type Props = {
  active: Platform | 'all'
  games: Game[]
  ready: boolean
  turn: number
}

export function ConsoleRack({ active, games, ready, turn }: Props) {
  const tr = useT()

  const rack = useRef<HTMLElement>(null)
  const [replay, setReplay] = useState(0)
  useEffect(() => {
    const node = rack.current!
    void artwork().catch(() => {})
    let closed = false
    let dispose: (() => void) | undefined
    import('./hardware')
      .then(({ mount }) => {
        if (!closed) dispose = mount(node)
      })
      .catch(() => {
        if (!closed) node.dataset.fallback = 'true'
      })
    return () => {
      closed = true
      dispose?.()
    }
  }, [])

  // A page turn starts a fresh batch. Background presence refreshes do not.
  useLayoutEffect(() => {
    if (ready) return launch(rack.current!, active)
  }, [ready, active, replay, turn])

  return (
    <nav ref={rack} className="console-rack" aria-label={tr('游戏平台')} data-platform={active}>
      {choices.map((id) => {
        const count = id === 'all' ? games.length : games.filter((g) => g.platform === id).length
        const name = id === 'all' ? tr('全部') : labels[id]
        return (
          <a
            key={id}
            data-unit={id}
            href={id === 'all' ? '#games' : '#games-' + id}
            aria-current={active === id ? 'page' : undefined}
            onClick={(event) => {
              if (
                id === active &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey &&
                !event.altKey
              ) {
                event.preventDefault()
                setReplay((n) => n + 1)
              }
            }}
          >
            <span className="hardware" aria-hidden>
              {id === 'all' ? <Gamepad2 /> : <PlatformIcon platform={id} />}
              <canvas width="480" height="288" />
            </span>
            <span className="console-label">
              {name} <small>{count}</small>
            </span>
          </a>
        )
      })}
    </nav>
  )
}
