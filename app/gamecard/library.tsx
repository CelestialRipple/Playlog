import { useT } from '../language'
import { useState } from 'react'
import Image from 'next/image'
import { Search, Check, Plus } from 'lucide-react'
import { labels, platforms, type Platform } from '../../lib/types'
import type { LibraryGame } from '../../lib/designer'
import { PlatformIcon } from '../ui'

export function Thumb({ game }: { game: LibraryGame }) {
  return (
    <span className="game-thumb">
      <PlatformIcon platform={game.platform} />
      {game.cover && (
        <Image
          key={game.cover}
          src={game.cover}
          referrerPolicy="no-referrer"
          unoptimized
          loading="lazy"
          width={80}
          height={80}
          draggable={false}
          alt=""
          onError={(e) => {
            e.currentTarget.hidden = true
          }}
        />
      )}
    </span>
  )
}

const normal = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}]/gu, '')
export function LibraryPicker({
  games,
  chosen,
  add,
  id,
  drag,
}: {
  games: LibraryGame[]
  chosen: string[]
  add: (id: string) => void
  id: string
  drag?: (id: string) => void
}) {
  const tr = useT()

  const [platform, filter] = useState<Platform | ''>('')
  const [query, search] = useState('')
  const [limit, show] = useState(12)
  const term = normal(query)
  const selected = new Set(chosen)
  const results = games.filter(
    (g) =>
      (!platform || g.platform === platform) &&
      (!term || normal([g.title, g.alias, g.device, g.id].join(' ')).includes(term)),
  )
  if (!games.length)
    return (
      <p className="design-tip">{tr('游戏库暂时为空。连接平台并同步游戏后，就能在这里挑选。')}</p>
    )
  return (
    <div className="library-picker">
      <label className="library-search">
        <Search size={17} />
        <input
          id={id}
          type="search"
          autoComplete="off"
          aria-label={drag ? tr('搜索排行游戏') : tr('搜索名片游戏')}
          value={query}
          placeholder={tr('搜索 ') + games.length + tr(' 款游戏', games.length)}
          onChange={(e) => {
            search(e.target.value)
            show(12)
          }}
        />
      </label>
      <div className="library-platforms" aria-label={tr('筛选平台')}>
        <button
          aria-pressed={!platform}
          onClick={() => {
            filter('')
            show(12)
          }}
        >
          {tr('全部')}
        </button>
        {platforms
          .filter((p) => games.some((g) => g.platform === p))
          .map((p) => (
            <button
              key={p}
              aria-label={labels[p]}
              title={labels[p]}
              aria-pressed={p === platform}
              onClick={() => {
                filter(p === platform ? '' : p)
                show(12)
              }}
            >
              <PlatformIcon platform={p} />
            </button>
          ))}
      </div>
      <div className="library-results" key={platform + query}>
        {!results.length && (
          <p className="design-tip">{tr('找不到这款游戏，试试其他名称或平台。')}</p>
        )}
        {results.slice(0, limit).map((g) => {
          const used = selected.has(g.id)
          return (
            <button
              key={g.id}
              disabled={used}
              draggable={!!drag && !used}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', g.id)
                e.dataTransfer.effectAllowed = 'move'
                drag?.(g.id)
              }}
              onDragEnd={() => drag?.('')}
              onClick={() => add(g.id)}
            >
              <Thumb game={g} />
              <span>
                {g.title}
                <small>
                  {labels[g.platform]}
                  {g.device && g.device !== labels[g.platform] ? ' · ' + g.device : ''}
                </small>
              </span>
              {used ? <Check size={17} /> : <Plus size={17} />}
            </button>
          )
        })}
        {limit < results.length && (
          <button className="library-more" onClick={() => show(limit + 24)}>
            {tr('加载更多 · 还有')} {results.length - limit} {tr('款', results.length - limit)}
          </button>
        )}
      </div>
    </div>
  )
}
