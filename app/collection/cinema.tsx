import { useT } from '../language'
import { useLayoutEffect, useRef, useState } from 'react'
import { cutFilm } from './reel'
import './cinema.css'

type Props = { batch: string; turn: number }

export function CinemaReel({ batch, turn }: Props) {
  const tr = useT()

  const deck = useRef<HTMLDivElement>(null)
  const [replay, setReplay] = useState(0)
  // Keep the animation independent of status polls, tab resizing and scrolling.
  useLayoutEffect(() => {
    if (deck.current) return cutFilm(deck.current)
  }, [batch, turn, replay])

  return (
    <div className="film-deck" ref={deck}>
      <canvas className="film-strip" width={1} height={1} aria-hidden />
      <button
        type="button"
        className="reel-button"
        aria-label={tr('重新放映胶卷')}
        onClick={() => setReplay((n) => n + 1)}
      >
        <span className="reel-hub" aria-hidden>
          <span className="reel-wheel">
            {Array.from({ length: 5 }, (_, i) => (
              <i key={i} style={{ transform: 'rotate(' + i * 72 + 'deg) translateY(-116%)' }} />
            ))}
          </span>
        </span>
      </button>
    </div>
  )
}
