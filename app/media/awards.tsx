import type { Badge, Game, Progress } from '../../lib/types'
import { useT } from '../language'
import { useState } from 'react'
import { Trophy } from 'lucide-react'
import { gradeNames, timestamp, percentage, day } from './format'
import { Progress as IslandProgress } from 'animal-island-ui'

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

export function AwardPanel({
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
