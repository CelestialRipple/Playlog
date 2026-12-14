import { type Entry, displayTitle } from '../../lib/types'
import { useState } from 'react'
import { apiPath } from '../space'
import { Disc3, Film, Gamepad2, Star } from 'lucide-react'
import Image from 'next/image'
import { useT } from '../language'
import { Rate } from 'animal-island-ui'

export function Cover({
  item,
  sizes,
  eager = false,
  preview,
}: {
  item: Entry
  sizes: string
  eager?: boolean
  preview?: string
}) {
  const [retryOriginal, setRetryOriginal] = useState(false)
  const [loaded, setLoaded] = useState<string>()
  const [broken, setBroken] = useState<string>()
  const [fallback, setFallback] = useState<string>()
  const src = preview && !retryOriginal ? preview : item.cover === broken ? fallback : item.cover
  async function recover() {
    if (preview && !retryOriginal) {
      setRetryOriginal(true)
      return
    }
    if (item.cover === broken) {
      setFallback(undefined)
      return
    }
    setBroken(item.cover)
    if (item.kind === 'game' && item.banner && item.banner !== item.cover) {
      setFallback(item.banner)
      return
    }
    if (item.kind === 'song' || (item.kind === 'game' && item.platform !== 'steam')) return
    try {
      const r = await fetch(apiPath('cover') + '?' + new URLSearchParams({ id: item.id }), {
        signal: AbortSignal.timeout(6000),
      })
      if (!r.ok) return
      const { cover } = await r.json()
      if (cover && cover !== item.cover) setFallback(cover)
    } catch {}
  }
  const Icon = item.kind === 'song' ? Disc3 : item.kind === 'movie' ? Film : Gamepad2
  return (
    <span className="art" data-pending={(!!src && src !== loaded) || undefined}>
      {src ? (
        <Image
          src={src}
          fill
          alt=""
          sizes={sizes}
          loading={eager ? 'eager' : 'lazy'}
          unoptimized
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(src)}
          onError={recover}
        />
      ) : (
        <span className="missing">
          <Icon size={26} />
          {item.kind !== 'song' && displayTitle(item)}
        </span>
      )}
    </span>
  )
}

export function Stars({ value }: { value?: number }) {
  const tr = useT()

  return value ? (
    <span
      className="stars"
      aria-label={tr.en ? 'My rating: ' + value + '/5' : `个人评分 ${value} 星`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={14}
          fill="currentColor"
          strokeWidth={1.3}
          className={i > value ? 'muted-star' : ''}
        />
      ))}
    </span>
  ) : (
    <span>{tr('未评分')}</span>
  )
}

export function Rating({ stars }: { stars?: number }) {
  const tr = useT()

  return stars ? (
    <Rate
      className="film-rating"
      size="small"
      value={stars}
      readonly
      aria-label={tr.en ? 'My rating: ' + stars + '/5' : `个人评分 ${stars} 星`}
    />
  ) : (
    <span>{tr('未评分')}</span>
  )
}
