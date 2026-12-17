import { useT } from '../language'
import { useMemo, useState } from 'react'
import { Select } from 'animal-island-ui'
import Image from 'next/image'
import { CalendarDays, Search, Check, Plus } from 'lucide-react'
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
  const [year, setYear] = useState('any')
  const [query, search] = useState('')
  const [limit, show] = useState(12)
  const term = normal(query)
  const selected = new Set(chosen)
  const years = useMemo(
    () => [...new Set(games.flatMap((g) => g.years ?? []))].sort().reverse(),
    [games],
  )
  const matches = useMemo(
    () =>
      games.filter(
        (g) =>
          (!platform || g.platform === platform) &&
          (!term || normal([g.title, g.alias, g.device, g.id].join(' ')).includes(term)),
      ),
    [games, platform, term],
  )
  const byYear = useMemo(() => {
    const groups = new Map<string, LibraryGame[]>([['any', matches]])
    for (const game of matches) {
      for (const y of game.years ?? []) {
        const group = groups.get(y)
        if (group) group.push(game)
        else groups.set(y, [game])
      }
    }
    return groups
  }, [matches])
  const results = byYear.get(year) ?? []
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
          placeholder={
            years.length ? tr('搜索游戏') : tr('搜索 ') + games.length + tr(' 款游戏', games.length)
          }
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
      {years.length > 0 && (
        <div className="library-year">
          <span id={id + '-year'}>
            <CalendarDays size={16} aria-hidden="true" />
            {tr('游玩年份')}
          </span>
          <Select
            aria-labelledby={id + '-year'}
            value={year}
            options={['any', ...years].map((key) => {
              const label = key === 'any' ? tr('全部年份') : key + tr(' 年')
              const count = byYear.get(key)?.length ?? 0
              return { key, label: label + ' · ' + count + tr(' 款', count) }
            })}
            onChange={(value) => {
              setYear(value)
              show(12)
            }}
          />
        </div>
      )}
      <div className="library-results" key={year + platform + query}>
        {!results.length && (
          <p className="design-tip">
            {year === 'any'
              ? tr('找不到这款游戏，试试其他名称或平台。')
              : tr('没有匹配的游戏，试试其他年份、平台或名称。')}
          </p>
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
