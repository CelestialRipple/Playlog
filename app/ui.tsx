import { siteTimeZone } from '../lib/site-config.ts'
import { useT } from './language'
import { browserText } from '../lib/i18n'
import { apiPath } from './space'
import Image from 'next/image'
import { Collectible } from './collection'
import { thumbnail } from './collection/spec'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Clock3,
  Disc3,
  Film,
  Gamepad2,
  History,
  Music2,
  ChevronRight,
  Clapperboard,
  ChartNoAxesCombined,
  Star,
  Trophy,
  X,
} from 'lucide-react'
import {
  Button,
  Card,
  Modal as IslandModal,
  Progress as IslandProgress,
  Rate,
  Tag,
  Title,
} from 'animal-island-ui'
import { FaSteam, FaPlaystation, FaXbox } from 'react-icons/fa'
import { SiEpicgames } from 'react-icons/si'
import { BsNintendoSwitch } from 'react-icons/bs'
import {
  displayTitle,
  labels,
  type Entry,
  type Game,
  type Progress,
  type Badge,
  type Extra,
  type Grades,
  type Movie,
  type Song,
  type Feed,
  type Platform,
} from '../lib/types'

const shelves = {
  games: { icon: Gamepad2, preview: '最近游玩', title: '游戏库', color: 'app-teal' },
  movies: { icon: Clapperboard, preview: '最近观看', title: '影视记录', color: 'app-orange' },
  music: { icon: Music2, preview: '最近听过', title: '音乐库', color: 'app-pink' },
  timeline: { icon: History, preview: '时间线', title: '时间线', color: 'app-blue' },
  analysis: { icon: ChartNoAxesCombined, preview: '分析', title: '游戏分析', color: 'app-teal' },
} as const

export function ShelfHeading({
  section,
  home = false,
  children,
}: {
  section: keyof typeof shelves
  home?: boolean
  children?: ReactNode
}) {
  const tr = useT()

  const { icon: Icon, title, preview, color } = shelves[section]
  return (
    <div className="heading">
      <h2>
        <Title color={color} variant="ribbon" className="shelf-title">
          <Icon aria-hidden />
          {tr(home ? preview : title)}
        </Title>
      </h2>
      {home ? (
        <a href={'#' + section} aria-label={tr('查看全部') + ' ' + tr(title)}>
          {tr('查看全部')} <ChevronRight size={16} />
        </a>
      ) : (
        children
      )}
    </div>
  )
}

const icons = {
  epic: SiEpicgames,
  steam: FaSteam,
  psn: FaPlaystation,
  xbox: FaXbox,
  switch: BsNintendoSwitch,
}
export function PlatformIcon({ platform }: { platform: Platform }) {
  const Icon = icons[platform]
  return <Icon aria-hidden="true" />
}

export function status(feed: Feed, loading = false) {
  const tr = browserText()

  if (!feed.configured) return tr('未连接')
  if (feed.platform === 'epic') {
    const parts = []
    const games = feed.history
    const achievements = games.flatMap((game) => (game.progress ? [game.progress] : []))
    if (feed.launcherCount) parts.push(tr('启动器目录 ') + feed.launcherCount + tr(' 项'))
    if (achievements.length) {
      parts.push(tr('成就档案 ') + achievements.length + tr(' 款'))
      parts.push(achievements.reduce((n, g) => n + g.unlocked, 0) + tr(' 个成就'))
      if (achievements.every((g) => g.score != null))
        parts.push(achievements.reduce((n, g) => n + g.score!, 0) + ' XP')
    } else if (!games.length) parts.push(tr('公开游戏与成就'))
    if (feed.historyImportedAt) {
      const saved = games.filter((game) => game.source === 'Epic Games Store').length
      parts.push(tr('官方快照 ') + saved + tr(' 款'))
    }
    if (feed.libraryUpdatedAt) {
      const checked = timestamp(new Date(feed.libraryUpdatedAt).toISOString())
      const count = feed.egdataCount == null ? '' : feed.egdataCount + tr(' 款，')
      parts.push('egdata ' + count + checked + tr(' 查询'))
    } else parts.push(tr('等待 egdata 同步'))
    return parts.join(' · ')
  }
  if (!feed.checkedAt && loading) return tr('同步中')
  if (feed.failed) return tr('暂不可用')
  return {
    playing: tr('游戏中'),
    online: tr('在线'),
    offline: tr('离线'),
    away: tr('离开'),
    unknown: tr('未知'),
  }[feed.presence.state]
}

const chinaDate = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  timeZone: siteTimeZone,
  year: 'numeric',
})

const englishShort = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: siteTimeZone,
})
const englishFull = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: siteTimeZone,
})
export function day(date?: string, full = false) {
  if (!date) return ''
  if (browserText().en) return (full ? englishFull : englishShort).format(new Date(date))
  const {
    year,
    month,
    day: d,
  } = Object.fromEntries(chinaDate.formatToParts(new Date(date)).map((p) => [p.type, p.value]))
  return (full ? year + '年' : '') + month + '月' + d + '日'
}

function playtime(minutes: number, precise = false) {
  const tr = browserText()

  if (precise && minutes >= 60)
    return (
      Math.floor(minutes / 60) +
      tr(' 小时') +
      (minutes % 60 ? ' ' + (minutes % 60) + tr(' 分钟') : '')
    )
  if (minutes < 60) return minutes + tr(' 分钟')
  return (Math.round(minutes / 6) / 10).toFixed(1).replace(/\.0$/, '') + tr(' 小时')
}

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

function Stars({ value }: { value?: number }) {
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

function Rating({ stars }: { stars?: number }) {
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

export function GameModel({
  game,
  progress,
  inspect = false,
}: {
  game: Game
  progress?: Progress
  inspect?: boolean
}) {
  const art = game.cover || game.banner
  return (
    <Collectible
      item={game}
      progress={progress}
      inspect={inspect}
      mark={<PlatformIcon platform={game.platform} />}
    >
      <Cover
        key={art}
        preview={inspect ? undefined : thumbnail(art)}
        item={art === game.cover ? game : { ...game, cover: art }}
        sizes="(max-width: 900px) 46vw, 315px"
        eager={inspect}
      />
    </Collectible>
  )
}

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

export function VinylModel({ song, inspect = false }: { song: Song; inspect?: boolean }) {
  return (
    <Collectible item={song} inspect={inspect}>
      <span className="vinyl-flat" aria-hidden>
        <Cover item={song} sizes={inspect ? '160px' : '90px'} eager={inspect} />
        <span className="vinyl-title">{song.name}</span>
      </span>
    </Collectible>
  )
}

export function FilmModel({ item, inspect = false }: { item: Movie; inspect?: boolean }) {
  return (
    <Collectible item={item} inspect={inspect}>
      <span className="film-flat">
        <Cover
          key={item.cover}
          item={item}
          preview={item.posterPreview}
          sizes={inspect ? '380px' : '(max-width: 600px) 44vw, 195px'}
          eager={inspect}
        />
      </span>
    </Collectible>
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

export function Modal({
  label,
  showcase = false,
  children,
  close,
}: {
  label: string
  showcase?: boolean
  children: ReactNode
  close: () => void
}) {
  const tr = useT()

  const search = label === tr('搜索')
  const dismiss = (
    <Button
      aria-label={tr('关闭')}
      size="small"
      className="island-close"
      onClick={close}
      icon={<X size={19} />}
    />
  )
  return (
    <IslandModal
      open
      variant="game"
      typewriter={false}
      title={label}
      footer={null}
      onClose={close}
      width={showcase ? 752 : search ? 640 : 680}
      className={showcase ? 'island-modal media-modal' : 'island-modal'}
    >
      {!search && dismiss}
      {children}
      {search && dismiss}
    </IslandModal>
  )
}

function percentage(progress?: Progress) {
  if (!progress) return null
  const ratio =
    progress.percent ?? (progress.total ? (100 * progress.unlocked) / progress.total : null)
  return ratio == null ? null : Math.max(0, Math.min(100, Math.round(ratio)))
}
const gradeNames: Record<keyof Grades, string> = {
  platinum: '白金',
  gold: '金',
  silver: '银',
  bronze: '铜',
}
export function timestamp(value: string) {
  const tr = browserText()

  const time = new Date(value)
  if (!Number.isFinite(time.getTime())) return tr('未知')
  return (
    day(value, true) +
    ' ' +
    time.toLocaleTimeString(browserText().locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: siteTimeZone,
    })
  )
}

function BadgeList({ items, psn }: { items: Badge[]; psn: boolean }) {
  const tr = useT()

  const [filter, setFilter] = useState('全部')
  const sorted = items
    .filter((b) => filter === '全部' || (filter === '已解锁') === b.earned)
    .sort(
      (a, b) => Number(b.earned) - Number(a.earned) || (b.date || '').localeCompare(a.date || ''),
    )
  return (
    <details className="badge-list">
      <summary>
        {psn ? tr('奖杯') : tr('成就')}
        {tr('明细 ·')} {items.length} {tr('项', items.length)}
      </summary>
      <div className="played-filters">
        {['全部', '已解锁', '未解锁'].map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
            {tr(k)}
          </button>
        ))}
      </div>
      <div className="badge-scroll">
        {sorted.map((b, i) => (
          <div className="badge-row" key={i}>
            <Trophy size={16} className={b.earned ? b.grade || 'gold' : 'locked'} />
            <div>
              <b>{b.name === '隐藏成就' || b.name === '隐藏奖杯' ? tr(b.name) : b.name}</b>
              {b.description && <p>{b.description}</p>}
              <small>
                {[
                  b.grade && tr(gradeNames[b.grade]),
                  b.points != null && b.points + ' G',
                  b.rate != null && tr('获得率 ') + b.rate + '%',
                  b.earned ? (b.date ? timestamp(b.date) : tr('已解锁')) : tr('未解锁'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </div>
          </div>
        ))}
        {sorted.length === 0 && <p>{tr('暂无此类记录')}</p>}
      </div>
    </details>
  )
}
function AwardPanel({
  game,
  progress,
  loading,
  badges,
}: {
  game: Game
  progress?: Progress
  loading: boolean
  badges?: Badge[]
}) {
  const tr = useT()

  const psn = game.platform === 'psn'
  const trophies = progress?.trophies
  const percent = percentage(progress)
  return (
    <section className="achievement-panel">
      <div className="award-heading">
        <Trophy size={17} />
        {psn ? tr('奖杯') : tr('成就')}
        {tr('进度')}
        {progress && (
          <b>
            {progress.unlocked}
            {progress.total ? ' / ' + progress.total : tr(' 已解锁')}
          </b>
        )}
        {percent !== null && (
          <span>
            {progress?.percent != null ? tr('平台进度 ') : ''}
            {percent}%
          </span>
        )}
      </div>
      {!progress && (
        <p>
          {game.platform === 'switch'
            ? tr('Switch 状态接口不提供统一成就数据。')
            : loading
              ? tr('正在同步…')
              : tr('暂未获取到该游戏的公开进度。')}
        </p>
      )}
      {percent != null ? (
        <IslandProgress
          className="award-progress"
          wave
          percent={percent}
          size="small"
          showInfo={false}
          aria-label={tr('已解锁比例')}
        />
      ) : null}
      {trophies && (
        <div className="medals">
          {(['platinum', 'gold', 'silver', 'bronze'] as const).map((grade) => (
            <span key={grade} className={grade}>
              <Trophy size={14} />
              {tr(gradeNames[grade])} {trophies[grade]}
              {progress?.possible && ' / ' + progress.possible[grade]}
            </span>
          ))}
        </div>
      )}
      {progress?.score != null && (
        <p>
          {game.platform === 'epic' ? tr('经验值') : tr('玩家分数')} {progress.score}
          {progress.maxScore ? ' / ' + progress.maxScore : ''}{' '}
          {game.platform === 'epic' ? 'XP' : 'G'}
        </p>
      )}
      {progress?.lastEarned && progress.unlocked > 0 && (
        <p>
          {tr('最近获得 ·')} {timestamp(progress.lastEarned)}
        </p>
      )}
      {badges?.length ? (
        <BadgeList items={badges} psn={psn} />
      ) : (
        progress?.recent?.map((a, i) => (
          <div className="earned" key={i}>
            <span>{a.name}</span>
            {a.date && <time dateTime={a.date}>{day(a.date)}</time>}
          </div>
        ))
      )}
    </section>
  )
}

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

export function lengthText(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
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
