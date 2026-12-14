import {
  type Game,
  type Progress,
  labels,
  displayTitle,
  type Movie,
  type Entry,
} from '../../lib/types'
import { useT } from '../language'
import { percentage, playtime, day, lengthText } from './format'
import { Card, Progress as IslandProgress } from 'animal-island-ui'
import { GameModel, FilmModel } from './models'
import { PlatformIcon } from './heading'
import { Clock3, Trophy, Disc3 } from 'lucide-react'
import { Cover, Stars } from './cover'

export function GameCard({
  item,
  playing,
  open,
  progress,
}: {
  item: Game
  progress?: Progress
  playing: boolean
  open: () => void
}) {
  const tr = useT()

  const percent = percentage(progress)
  const devices = Object.keys(item.devices || {}).filter((k) => k !== '离线游玩')
  let hint = devices.join(' / ')
  if (item.playCount != null) hint = item.playCount + tr(' 次游玩', item.playCount)
  else if (item.recentMinutes) hint = tr('近两周 ') + playtime(item.recentMinutes)
  else if (item.platform === 'epic')
    hint =
      progress?.score != null
        ? progress.score + ' XP'
        : item.source === 'Epic Games Launcher'
          ? tr('启动器目录 · 游玩未知')
          : tr('公开档案')
  else if (item.platform === 'xbox')
    hint = progress?.score != null ? progress.score + ' G' : item.device || ''
  return (
    <Card hoverable className="tile game" pattern="default">
      <GameModel game={item} progress={progress} />
      <span className="edition" data-platform={item.platform}>
        <span>
          <PlatformIcon platform={item.platform} />
          {item.platform === 'xbox' ? 'Xbox' : item.device || labels[item.platform]}
          {item.software
            ? tr(' · 应用')
            : item.platform === 'steam' && item.source
              ? tr(' · 库外')
              : ''}
          {item.source === '仅奖杯记录' && tr(' · 仅奖杯记录')}
        </span>
        {playing && <span className="in-play">{tr('游玩中')}</span>}
      </span>
      <button
        type="button"
        className="tile-open"
        onClick={open}
        title={tr('点击查看详情，左右拖动翻面')}
      >
        <strong title={item.name}>{displayTitle(item)}</strong>
      </button>
      <span className="meta">
        {item.unplayed ? (
          <span>{tr('尚未游玩')}</span>
        ) : (
          item.minutes != null && (
            <span>
              <Clock3 size={14} />
              {playtime(item.minutes)}
            </span>
          )
        )}
        {hint && !item.unplayed && <span className="game-hint">{hint}</span>}
        {item.date && (
          <time dateTime={item.date} title={day(item.date, true)}>
            {day(item.date, true)}
          </time>
        )}
      </span>
      {progress && (
        <div className="card-progress">
          <span
            className="award-count"
            aria-label={item.platform === 'psn' ? tr('奖杯') : tr('成就')}
          >
            <Trophy size={13} />
            {progress.unlocked}
            {progress.total ? '/' + progress.total : tr(' 已解锁')}
          </span>
          {percent != null && (
            <>
              <IslandProgress
                className="tile-progress"
                percent={percent}
                aria-label={tr('已解锁比例')}
                size="small"
                tone={percent === 100 ? 'green' : 'yellow'}
                showInfo={false}
                duration={0}
              />
              <span>{percent}%</span>
            </>
          )}
          {progress.maxScore != null && progress.score != null && (
            <span className="max-score">
              {tr('共')} {progress.maxScore} {item.platform === 'epic' ? 'XP' : 'G'}
            </span>
          )}
        </div>
      )}
    </Card>
  )
}

export function MovieCard({ item, open }: { item: Movie; open: (movie: Movie) => void }) {
  const tr = useT()

  return (
    <button
      type="button"
      className="film-open"
      aria-haspopup="dialog"
      onClick={(event) => {
        // Pass on a resolved alternate poster so opening the film doesn't retry a failed CDN.
        const poster = event.currentTarget.querySelector('img')
        open(
          poster?.naturalWidth && poster.currentSrc
            ? { ...item, cover: poster.currentSrc, posterPreview: undefined }
            : item,
        )
      }}
      aria-label={tr('查看《') + item.name + tr('》详情')}
    >
      <FilmModel item={item} />
    </button>
  )
}

export function Row({ item, open }: { item: Entry; open: () => void }) {
  const tr = useT()

  const game = item.kind === 'game'
  return (
    <button className="row" onClick={open}>
      <span className={'thumb ' + item.kind}>
        <Cover item={item} sizes="100px" />
      </span>
      <span className="row-title">
        <strong>{displayTitle(item)}</strong>
        <small>
          {game ? (
            <>
              <PlatformIcon platform={item.platform} />
              {labels[item.platform]}
              {item.minutes != null && ' · ' + playtime(item.minutes)}
            </>
          ) : item.kind === 'song' ? (
            <>
              <Disc3 size={14} />
              {item.artist}
              {item.duration > 0 && ' · ' + lengthText(item.duration)}
            </>
          ) : (
            <>
              {tr('豆瓣 ·')} {tr(item.action)} <Stars value={item.stars} />
            </>
          )}
        </small>
      </span>
      <time dateTime={item.date}>{day(item.date, true)}</time>
    </button>
  )
}
