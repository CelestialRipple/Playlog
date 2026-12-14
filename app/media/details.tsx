import { useT } from '../language'
import { Fragment, useState, useEffect } from 'react'
import { type Game, type Extra, displayTitle, labels, type Song, type Entry } from '../../lib/types'
import { apiPath } from '../space'
import { playtime, timestamp, lengthText, day } from './format'
import { GameModel, VinylModel, FilmModel } from './models'
import { Tag } from 'animal-island-ui'
import { PlatformIcon } from './heading'
import { AwardPanel } from './awards'
import { ArrowUpRight } from 'lucide-react'
import { Cover, Rating } from './cover'

function Facts({ fields }: { fields: Record<string, string> }) {
  const tr = useT()

  const entries = Object.entries(fields)
  if (!entries.length) return null
  return (
    <dl>
      {entries.map(([label, value]) => (
        <Fragment key={label}>
          <dt>{tr(label)}</dt>
          <dd>{tr(value)}</dd>
        </Fragment>
      ))}
    </dl>
  )
}

function GameDetails({ game }: { game: Game }) {
  const tr = useT()

  const [extra, setExtra] = useState<Extra>()
  const [failed, setFailed] = useState(false)
  const { id, platform } = game
  const loading = platform !== 'switch' && platform !== 'epic' && !extra && !failed
  useEffect(() => {
    if (platform === 'switch' || platform === 'epic') return
    const controller = new AbortController()
    fetch(apiPath('achievements') + '?' + new URLSearchParams({ detail: id }), {
      cache: 'no-store',
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(22000)]),
    })
      .then((r) => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then((result) => {
        if (!controller.signal.aborted) setExtra(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [id, platform])
  const minutes = extra?.minutes ?? game.minutes
  const title = displayTitle(game) !== game.name ? displayTitle(game) : extra?.name || game.name
  const original = game.originalName || game.name
  const progress = extra?.progress ?? game.progress
  const duration =
    minutes == null
      ? ''
      : playtime(minutes, true) + (game.seconds ? ' ' + game.seconds + tr(' 秒') : '')
  const deviceTime = Object.fromEntries(
    Object.entries(game.devices || {}).map(([label, value]) => [label, playtime(value, true)]),
  )
  const facts = { ...game.facts, ...extra?.facts }
  if (progress?.setId) facts['奖杯组 ID'] = progress.setId
  if (progress?.version) facts['奖杯版本'] = progress.version
  if (progress?.trophyPlatform) facts['奖杯平台'] = progress.trophyPlatform
  const fields: Record<string, string> = {}
  if (game.date)
    fields[platform === 'switch' && !game.source ? tr('最近观测') : tr('最后游玩')] = timestamp(
      game.date,
    )
  if (game.firstDate) fields['首次游玩'] = timestamp(game.firstDate)
  if (game.recentMinutes != null) fields['近两周游玩'] = playtime(game.recentMinutes, true)
  if (game.playCount && minutes != null)
    fields['平均每次'] = playtime(Math.round(minutes / game.playCount), true)
  return (
    <div className="details game">
      <div className="detail-heading">
        <GameModel game={game} progress={progress} inspect />
        <div className="detail-title">
          <Tag variant="soft" color="app-teal">
            <small>
              <PlatformIcon platform={game.platform} />
              {labels[game.platform]}
              {game.device && game.device !== labels[game.platform] ? ' · ' + game.device : ''}
              {game.source === '仅奖杯记录' && tr(' · 仅奖杯记录')}
            </small>
          </Tag>
          <h2>{title}</h2>
          {title !== original && <p>{original}</p>}
          <div className="key-stats">
            {game.unplayed ? (
              <span>{tr('尚未游玩')}</span>
            ) : (
              duration && (
                <span>
                  <b>{duration}</b>
                  {tr('累计游玩')}
                </span>
              )
            )}
            {game.playCount != null && (
              <span>
                <b>{game.playCount}</b>
                {tr('游玩次数')}
              </span>
            )}
            {progress?.score != null && (
              <span>
                <b>
                  {progress.score} {platform === 'epic' ? 'XP' : 'G'}
                </b>
                {platform === 'epic' ? tr('经验值') : tr('玩家分数')}
              </span>
            )}
          </div>
        </div>
      </div>
      <Facts fields={fields} />
      {Object.keys(deviceTime).length > 0 && (
        <div className="device-time">
          {Object.entries(deviceTime).map(([label, value]) => (
            <span key={label}>
              {tr(label)} · {value}
            </span>
          ))}
        </div>
      )}
      {(!game.software || progress) && (
        <AwardPanel game={game} progress={progress} badges={extra?.badges} loading={loading} />
      )}
      {loading && progress && <p role="status">{tr('正在读取明细…')}</p>}
      {failed && <p role="status">{tr('暂时无法获取更多游戏详情。')}</p>}
      {extra?.summary && <p className="store-summary">{extra.summary}</p>}
      <Facts fields={facts} />
      {game.url && (
        <a href={game.url} target="_blank" rel="noreferrer" className="action">
          {tr('在商店查看')} <ArrowUpRight size={16} />
        </a>
      )}
    </div>
  )
}

function SongDetails({ item }: { item: Song }) {
  const tr = useT()

  return (
    <div className="details song">
      <VinylModel song={item} inspect />
      <div className="media-info">
        <Tag variant="soft" color="app-pink">
          {tr('Apple Music · 播放历史')}
        </Tag>
        <h2>{item.name}</h2>
        <p>{item.artist}</p>
        <dl>
          {item.album && (
            <>
              <dt>{tr('专辑')}</dt>
              <dd className="record-album">
                {item.cover && <Cover item={item} sizes="48px" />}
                {item.album}
              </dd>
            </>
          )}
          <dt>{tr('上次播放')}</dt>
          <dd>{timestamp(item.date)}</dd>
          {item.duration > 0 && (
            <>
              <dt>{tr('歌曲时长')}</dt>
              <dd>{lengthText(item.duration)}</dd>
            </>
          )}
          {item.genre && (
            <>
              <dt>{tr('流派')}</dt>
              <dd>{item.genre}</dd>
            </>
          )}
          {!!item.year && (
            <>
              <dt>{tr('年份')}</dt>
              <dd>{item.year}</dd>
            </>
          )}
        </dl>
      </div>
    </div>
  )
}

export function Details({ item }: { item: Entry }) {
  const tr = useT()

  if (item.kind === 'game') return <GameDetails game={item} />
  if (item.kind === 'song') return <SongDetails item={item} />
  return (
    <div className="details movie">
      <FilmModel item={item} inspect />
      <div className="media-info">
        <Tag variant="soft" color="app-orange">
          {tr('豆瓣 ·')} {tr(item.action)}
        </Tag>
        <h2>{displayTitle(item)}</h2>
        {item.originalName && item.originalName !== item.name && <p>{item.originalName}</p>}
        <dl>
          {item.year && (
            <>
              <dt>{tr('上映年份')}</dt>
              <dd>{item.year}</dd>
            </>
          )}
          {item.date && (
            <>
              <dt>{tr('标记日期')}</dt>
              <dd>
                <time dateTime={item.date}>{day(item.date, true)}</time>
              </dd>
            </>
          )}
          <dt>{tr('我的评分')}</dt>
          <dd>
            <Rating stars={item.stars} />
          </dd>
          {/^douban-\d+$/.test(item.id) && (
            <>
              <dt>{tr('豆瓣编号')}</dt>
              <dd>{item.id.slice(7)}</dd>
            </>
          )}
        </dl>
        {item.url && (
          <a href={item.url} target="_blank" rel="noreferrer" className="action">
            {tr('在豆瓣查看')} <ArrowUpRight size={16} />
          </a>
        )}
      </div>
    </div>
  )
}
