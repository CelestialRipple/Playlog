'use client'
import { siteOwner } from '../lib/site-config.ts'
import { useT } from './language'
import { browserText, groupLabel } from '../lib/i18n'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Card, Chart, CountUp, NoData, Select } from 'animal-island-ui'
import {
  Award,
  CalendarDays,
  ChevronRight,
  Clock3,
  Crown,
  Download,
  Gamepad2,
  Info,
  Layers3,
  Medal,
  Orbit,
  PieChart,
  Sparkles,
  Stars,
  Trophy,
  ChartColumn,
  BookOpen,
} from 'lucide-react'
import {
  displayTitle,
  labels,
  recentGames,
  type Game,
  type Feed,
  type Platform,
} from '../lib/types'
import { analyze, indexGames, duration, shortDay, type Play, type Report } from '../lib/analysis'
import { usePath, island } from './space'
import { Cover, PlatformIcon, ShelfHeading } from './ui'
import { Paged } from './page-list'
import './analysis.css'

type Open = (game: Game) => void
type Slice = { name: string; items: Play[]; color: string }
const num = (n: number) => n.toLocaleString(browserText().locale)

export default function Analysis({
  feeds,
  year = '',
  initializing,
  open,
}: {
  feeds: Feed[]
  year?: string
  initializing: boolean
  open: Open
}) {
  const tr = useT()

  const uid = island(usePath()) || siteOwner
  const [platform, setPlatform] = useState<Platform>()
  const data = useMemo(() => indexGames(recentGames(feeds)), [feeds])
  const selected = platform && data.available.includes(platform) ? platform : undefined
  const report = useMemo(() => analyze(data.records, year, selected), [data, year, selected])
  const years = data.years
  const noDates = !years.length
  const newest = years[0] || new Date().getFullYear()
  return (
    <section className="shelf report">
      <ShelfHeading section="analysis">
        <div className="report-controls">
          <div className="report-tabs" role="group" aria-label={tr('分析范围')}>
            <button
              aria-pressed={!year}
              onClick={() => {
                location.hash = 'analysis'
              }}
            >
              {tr('累计数据')}
            </button>
            <button
              aria-pressed={!!year}
              onClick={() => {
                if (!year) location.hash = 'analysis-' + newest
              }}
            >
              {tr('年度总结')}
            </button>
          </div>
          {!!year && !initializing && (
            <Select
              aria-label={tr('总结年份')}
              value={year}
              className="year-select"
              options={(years.includes(year) ? years : [year, ...years]).map((y) => ({
                key: y,
                label: y + tr(' 年'),
              }))}
              onChange={(v) => {
                location.hash = 'analysis-' + v
              }}
            />
          )}
          {!initializing && !!data.available.length && (
            <Select
              aria-label={tr('分析平台')}
              value={selected || 'all'}
              className="report-select"
              options={[
                { key: 'all', label: tr('全部平台') },
                ...data.available.map((p) => ({ key: p, label: labels[p] })),
              ]}
              onChange={(v) => setPlatform(data.available.find((p) => p === v))}
            />
          )}
        </div>
      </ShelfHeading>
      {initializing ? (
        <Card className="report-panel" role="status">
          {tr('正在整理游玩记录…')}
        </Card>
      ) : !report.entries.length ? (
        <Card className="report-panel report-empty">
          <NoData
            variant="simple"
            title={year ? tr('这一年没有带日期的游玩记录') : tr('暂无游戏记录')}
          />
          <p>
            {!data.records.length
              ? tr('连接游戏平台并同步游戏库后，即可查看分析。')
              : noDates
                ? tr('现有记录缺少游玩日期，仍可查看累计数据。')
                : tr('可以试试其他年份或平台。')}
          </p>
          {selected && <Button onClick={() => setPlatform(undefined)}>{tr('查看全部平台')}</Button>}
        </Card>
      ) : (
        <Summary key={year + '-' + selected} uid={uid} report={report} open={open} />
      )}
    </section>
  )
}

function Highlight({ report: r, uid, open }: { report: Report; uid: string; open: Open }) {
  const tr = useT()

  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const annual = !!r.year
  const best = r.highlights[0]
  const timed = best?.minutes != null && best.minutes > 0
  async function download() {
    setSaving(true)
    try {
      const { saveAnnual } = await import('./annual-print')
      setMessage(await saveAnnual(r, uid))
    } catch {
      setMessage(tr('生成图片失败，请稍后重试。'))
    } finally {
      setSaving(false)
    }
  }
  const amount = annual
    ? r.played.length
    : r.minutes >= 60
      ? Math.round(r.minutes / 6) / 10
      : r.minutes
  const number = annual || r.timed.length > 0
  return (
    <div className={'report-feature' + (annual ? ' annual' : '')}>
      <div className="report-copy">
        <div className="report-stamp">
          <Stars size={16} fill="currentColor" />{' '}
          {annual ? r.year + tr(' 年度总结') : tr('游戏档案')} <span>·</span> @{uid}
        </div>
        <h3>
          {r.platform ? labels[r.platform] + ' · ' : ''}
          {annual ? tr('这一年，留下足迹的游戏') : number ? tr('累计游玩时长') : tr('游戏库收藏')}
        </h3>
        <div className="report-total">
          <CountUp
            isCounting
            end={number ? amount : r.entries.length}
            thousandsSeparator=","
            duration={0.7}
            decimalPlaces={Number.isInteger(amount) ? 0 : 1}
          />
          <strong>
            {annual || !number
              ? tr('款', annual ? r.played.length : r.entries.length)
              : r.minutes >= 60
                ? tr('小时')
                : tr('分钟')}
          </strong>
        </div>
        <p>
          {annual ? (
            <>
              {tr('覆盖')} <b>{r.activeMonths.length}</b> {tr('个月、', r.activeMonths.length)}
              <b>{r.byPlatform.length}</b> {tr('个平台。', r.byPlatform.length)}
              {r.peak && (
                <>
                  {tr('记录最多的是')} <b>{groupLabel(r.peak.name, tr)}</b>
                  {tr('，共')} <b>{r.peak.items.length}</b> {tr('款。', r.peak.items.length)}
                </>
              )}
            </>
          ) : number ? (
            <>
              {tr('已玩')} <b>{num(r.played.length)}</b> {tr('款，其中', r.played.length)}{' '}
              <b>{num(r.timed.length)}</b> {tr('款有时长记录。')}
            </>
          ) : (
            tr('该平台暂未提供可统计的游玩时长。')
          )}
        </p>
        {annual && (
          <div className="report-save">
            <Button
              type="primary"
              size="small"
              icon={<Download size={16} />}
              disabled={saving}
              onClick={download}
            >
              {saving ? tr('生成中…') : tr('保存年报')}
            </Button>
            <span role="status">{message}</span>
          </div>
        )}
      </div>
      {best && (
        <div className="report-album">
          <Sparkles className="report-spark" fill="#fff5ad" size={32} />
          <div className="report-photos" data-count={r.highlights.length}>
            {r.highlights.map(({ game }, i) => (
              <button
                key={game.id}
                onClick={() => open(game)}
                title={displayTitle(game)}
                aria-label={tr('查看 ') + displayTitle(game)}
              >
                <span>
                  <Cover item={game} sizes="165px" eager />
                </span>
                {!i && (
                  <i>
                    <Crown size={22} fill="#ffe277" />
                  </i>
                )}
              </button>
            ))}
          </div>
          <button className="report-best" onClick={() => open(best.game)}>
            <small>
              {timed ? (annual ? tr('可确认时长最长') : tr('累计时长最长')) : tr('游戏回顾')}
            </small>
            <strong>{displayTitle(best.game)}</strong>
            {timed && <b>{duration(best.minutes!, tr.en)}</b>}
          </button>
        </div>
      )}
    </div>
  )
}

function segments(r: Report): Slice[] {
  const tr = browserText()

  if (!r.platform) return r.byPlatform
  const rest = r.year ? r.played.filter((p) => !p.first) : r.unknown
  return [
    {
      name: r.year ? tr('首次游玩') : tr('玩过'),
      items: r.year ? r.fresh : r.played,
      color: '#37ad96',
    },
    {
      name: r.year ? tr('跨年再玩') : tr('未玩'),
      items: r.year ? r.returning : r.unplayed,
      color: '#efa448',
    },
    { name: r.year ? tr('首次日期未知') : tr('状态未知'), items: rest, color: '#9e91cc' },
  ].filter((g) => g.items.length)
}
function Distribution({
  slices,
  title,
  select,
}: {
  slices: Slice[]
  title: string
  select: (i: number) => void
}) {
  const tr = useT()

  const total = slices.reduce((s, v) => s + v.items.length, 0)
  return (
    <Card className="report-panel report-chart">
      <h3>
        <PieChart />
        {title}
      </h3>
      {total ? (
        <div className="report-ring">
          <Chart
            type="ring"
            height={220}
            legend={false}
            selectable={false}
            aria-label={tr.en ? title + ' · Total ' + total : title}
            series={[
              {
                name: tr('游戏数量'),
                data: slices.map((g) => ({
                  name: groupLabel(g.name, tr),
                  value: g.items.length,
                  color: g.color,
                })),
              },
            ]}
            onDataClick={(e) => select(e.dataIndex)}
          />
          <div className="report-legend">
            {slices.map((g, i) => (
              <button key={g.name} onClick={() => select(i)}>
                <i style={{ background: g.color }} />
                {g.name}
                <strong>{g.items.length}</strong>
                <small>{Math.round((g.items.length / total) * 100)}%</small>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="report-no-chart">{tr('暂无已玩记录')}</p>
      )}
    </Card>
  )
}

function ActivityChart({ report: r, select }: { report: Report; select: (i: number) => void }) {
  const tr = useT()

  const title = r.year ? tr('每月游戏足迹') : tr('累计时长分布')
  return (
    <Card className="report-panel report-chart">
      <h3>
        <ChartColumn />
        {title}
        <small>{tr('单位 · 款')}</small>
      </h3>
      {r.groups.some((g) => g.items.length) ? (
        <Chart
          type="column"
          height={220}
          legend={false}
          selectable={false}
          aria-label={title}
          min={0}
          showLabels={!r.year}
          categories={r.groups.map((g) => groupLabel(g.name, tr))}
          series={[
            {
              name: tr('游戏数量'),
              data: r.groups.map((g) => ({
                name: groupLabel(g.name, tr),
                value: g.items.length,
                color: r.peak === g ? '#f6a542' : '#3ab09a',
              })),
            },
          ]}
          onDataClick={(e) => select(e.dataIndex)}
        />
      ) : (
        <p className="report-no-chart">{tr('暂无时长记录')}</p>
      )}
      <p className="report-hint">
        {r.year
          ? tr('按首次、最近及逐日记录归月，同款游戏每月只计一次。')
          : tr('按小时分组，区间含起点、不含终点。')}
      </p>
    </Card>
  )
}
function Metric({
  icon,
  label,
  value,
  note,
  choose,
}: {
  icon: ReactNode
  label: string
  value: string
  note: string
  choose?: () => void
}) {
  const content = (
    <>
      <span>
        {icon}
        {label}
      </span>
      <strong>{value}</strong>
      <small>{note}</small>
    </>
  )
  return choose ? (
    <button className="report-stat" onClick={choose}>
      {content}
    </button>
  ) : (
    <div className="report-stat">{content}</div>
  )
}

function platinumNote(r: Report) {
  const tr = browserText()

  if (!r.hasPlatinumData) return tr('暂无可确认的进度')
  if (r.platform === 'psn') return tr('按已获得的白金杯统计')
  if (r.platform === 'steam') return tr('100%、完成奖章或完满展柜')
  if (r.platform || !r.platinum.length) return tr('仅统计已确认的游戏')
  return r.byPlatform
    .flatMap(({ name, platform }) => {
      const count = r.platinum.filter((p) => p.game.platform === platform).length
      return count ? [name + ' ' + count] : []
    })
    .join(' · ')
}

function Summary({ report: r, open, uid }: { report: Report; open: Open; uid: string }) {
  const tr = useT()

  const [choice, choose] = useState('')
  const rank = useRef<HTMLDivElement>(null)
  const annual = !!r.year
  const slices = segments(r)
  const tabs = annual
    ? [
        { key: 'hours', name: tr('可确认时长'), items: r.timed },
        { key: 'new', name: tr('首次游玩'), items: r.fresh },
        { key: 'return', name: tr('跨年再玩'), items: r.returning },
        { key: 'all', name: tr('全部足迹'), items: r.dated },
      ]
    : [
        { key: 'hours', name: tr('时长榜'), items: r.timed },
        { key: 'progress', name: tr('成就榜'), items: r.progress },
        { key: 'platinum', name: tr('白金'), items: r.platinum },
        { key: 'played', name: tr('玩过'), items: r.played },
        { key: 'all', name: tr('游戏库'), items: r.entries },
      ]
  const buckets = [
    ...slices.map((g) => ({ ...g, key: 'platform-' + g.name })),
    ...r.groups.map((g) => ({ ...g, key: 'group-' + g.name })),
  ]
  const active =
    [...tabs, ...buckets].find((v) => v.key === choice) ??
    tabs.find((t) => t.items.length) ??
    tabs.at(-1)!
  const selected = buckets.some((g) => g.key === active.key)
  const byProgress = ['progress', 'platinum'].includes(active.key)
  const byDate = annual && active.key !== 'hours'
  const list = selected
    ? active.items.slice().sort((a, b) => (b.minutes ?? -1) - (a.minutes ?? -1))
    : active.items
  function reveal(key: string) {
    choose(key)
    requestAnimationFrame(() => rank.current?.scrollIntoView({ block: 'start' }))
  }
  const timedCount = r.timed.length
  return (
    <>
      <Highlight report={r} uid={uid} open={open} />
      <div className="report-stats">
        {annual ? (
          <>
            <Metric
              icon={<Sparkles />}
              label={tr('首次游玩')}
              value={r.firstKnown ? r.fresh.length + tr(' 款', r.fresh.length) : tr('未知')}
              note={r.firstKnown ? tr('首次记录在这一年') : tr('平台未提供首次日期')}
              choose={() => reveal('new')}
            />
            <Metric
              icon={<Orbit />}
              label={tr('跨年再玩')}
              value={r.firstKnown ? r.returning.length + tr(' 款', r.returning.length) : tr('未知')}
              note={r.firstKnown ? tr('首次记录在更早年份') : tr('平台未提供首次日期')}
              choose={() => reveal('return')}
            />
            <Metric
              icon={<CalendarDays />}
              label={tr('有记录的月份')}
              value={r.activeMonths.length + tr(' 个月')}
              note={groupLabel(r.peak?.name || '', tr) + tr('记录的游戏最多')}
              choose={() => reveal('all')}
            />
            <Metric
              icon={<Clock3 />}
              label={tr('可确认时长')}
              value={timedCount ? duration(r.minutes, tr.en) : tr('暂无')}
              note={
                timedCount
                  ? tr('仅含可归入本年的 ') + timedCount + tr(' 款', timedCount)
                  : tr('缺少完整日期或逐日记录')
              }
              choose={() => reveal('hours')}
            />
          </>
        ) : (
          <>
            <Metric
              icon={<Layers3 />}
              label={tr('游戏库')}
              value={num(r.entries.length) + tr(' 款', r.entries.length)}
              note={
                tr('未玩 ') + num(r.unplayed.length) + tr(' · 状态未知 ') + num(r.unknown.length)
              }
              choose={() => reveal('all')}
            />
            <Metric
              icon={<Gamepad2 />}
              label={tr('玩过')}
              value={num(r.played.length) + tr(' 款', r.played.length)}
              note={tr('占游戏库 ') + Math.round((r.played.length * 100) / r.entries.length) + '%'}
              choose={() => reveal('played')}
            />
            <Metric
              icon={<Trophy />}
              label={tr('已解锁成就')}
              value={r.progress.length ? num(r.unlocked) + tr(' 项') : tr('暂无')}
              note={r.progress.length + tr(' 款有成就或奖杯记录', r.progress.length)}
              choose={() => reveal('progress')}
            />
            <Metric
              icon={<Medal />}
              label={tr('白金')}
              value={
                r.hasPlatinumData ? r.platinum.length + tr(' 款', r.platinum.length) : tr('暂无')
              }
              note={platinumNote(r)}
              choose={() => reveal('platinum')}
            />
          </>
        )}
      </div>
      <div className="report-charts">
        <Distribution
          slices={slices}
          title={r.platform ? (annual ? tr('新老游戏分布') : tr('游戏库构成')) : tr('已玩平台分布')}
          select={(i) => reveal('platform-' + slices[i].name)}
        />
        <ActivityChart report={r} select={(i) => reveal('group-' + r.groups[i].name)} />
      </div>
      <div className="report-help">
        <Info size={16} />
        <span>
          {annual ? (
            <>
              {tr('按北京时间统计。')}
              {r.played.length - r.firstKnown > 0 && (
                <>
                  {tr('其中')} {r.played.length - r.firstKnown}{' '}
                  {tr('款缺少首次日期，无法区分首次游玩和跨年再玩。')}
                </>
              )}
              {tr(
                '仅当首次和最近游玩均在本年时计入累计时长，其他游戏只计本年已知的逐日时长。平台更新最近游玩日期后，往年结果可能变化。',
              )}
            </>
          ) : (
            <>
              {tr(
                '已排除已识别的应用和工具。跨平台游戏分开计算，两代 Switch 的相同 Title ID 合并，时长取较大值。缺少游玩证据、平台也未标记为未玩的游戏，归为状态未知。',
              )}
              {r.undated > 0 && (
                <>
                  {tr('另有')} {r.undated} {tr('款已玩游戏缺少日期，仅参与累计分析。')}
                </>
              )}
            </>
          )}
        </span>
      </div>
      <div className="report-list" ref={rank}>
        <Card className="report-panel">
          <div className="report-list-top">
            <h3>
              {annual ? <BookOpen /> : <Award />}
              {selected
                ? groupLabel(active.name, tr)
                : annual
                  ? tr('年度游戏回顾')
                  : tr('游戏明细')}{' '}
              <small>
                {list.length} {tr('款', list.length)}
              </small>
            </h3>
            <div className="report-tabs" role="group" aria-label={tr('明细分类')}>
              {tabs.map((t) => (
                <button
                  key={t.key}
                  aria-pressed={active.key === t.key}
                  onClick={() => choose(t.key)}
                >
                  {groupLabel(t.name, tr)}
                </button>
              ))}
            </div>
          </div>
          {!list.length ? (
            <p className="report-no-chart">{tr('当前分类暂无可确认的游戏记录。')}</p>
          ) : (
            <Paged
              key={active.key}
              label={tr('游戏明细翻页')}
              limit={8}
              items={list}
              render={(p) => {
                const { game: g } = p
                const when =
                  active.key === 'new'
                    ? p.first
                    : active.key.startsWith('group-') && annual
                      ? p.dates.find((d) => Number(d.slice(5, 7)) === parseInt(active.name))
                      : p.dates.at(-1)
                const metric = byProgress
                  ? !g.progress
                    ? tr('已完成')
                    : num(g.progress.unlocked) +
                      (g.progress?.total ? ' / ' + num(g.progress.total) : '') +
                      tr(' 项')
                  : byDate && when
                    ? shortDay(when, tr.en)
                    : p.minutes != null
                      ? duration(p.minutes, tr.en)
                      : g.unplayed
                        ? tr('未玩')
                        : p.played
                          ? tr('时长未知')
                          : tr('状态未知')
                return (
                  <button key={g.id} className="report-item" onClick={() => open(g)}>
                    <span className="report-position">{list.indexOf(p) + 1}</span>
                    <span className="report-thumb">
                      <Cover item={g} sizes="64px" />
                    </span>
                    <span className="report-title">
                      <strong>{displayTitle(g)}</strong>
                      <small>
                        <PlatformIcon platform={g.platform} />
                        {labels[g.platform]}
                        {g.device && g.device !== labels[g.platform] ? ' · ' + g.device : ''}
                        {byProgress && !!g.progress?.trophies?.platinum && tr(' · 白金杯')}
                        {byProgress &&
                          g.platform === 'steam' &&
                          (g.progress?.completionBadge
                            ? tr(' · 完成奖章')
                            : g.steamShowcase
                              ? tr(' · 完满主义者展柜')
                              : '')}
                      </small>
                    </span>
                    <span className="report-value">{metric}</span>
                    <ChevronRight size={17} />
                  </button>
                )
              }}
            />
          )}
        </Card>
      </div>
    </>
  )
}
