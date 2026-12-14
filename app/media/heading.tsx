import {
  Gamepad2,
  Clapperboard,
  Music2,
  History,
  ChartNoAxesCombined,
  ChevronRight,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useT } from '../language'
import { Title } from 'animal-island-ui'
import { SiEpicgames } from 'react-icons/si'
import { FaSteam, FaPlaystation, FaXbox } from 'react-icons/fa'
import { BsNintendoSwitch } from 'react-icons/bs'
import type { Platform, Feed } from '../../lib/types'
import { browserText } from '../../lib/i18n'
import { timestamp } from './format'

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
