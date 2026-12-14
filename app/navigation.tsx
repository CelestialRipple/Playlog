import { blogUrl, ownerName } from '../lib/site-config.ts'
import { useT, LanguagePicker } from './language'
import { usePath, island, hosted, portrait } from './space'
import { Avatar, Button, Tooltip } from 'animal-island-ui'
import { BackgroundPicker } from './wallpaper'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowUpRight, Search, Settings2, ContactRound } from 'lucide-react'
export const pages = {
  home: '总览',
  games: '游戏',
  movies: '影视',
  music: '音乐',
  timeline: '时间线',
  analysis: '分析',
}
export type Page = keyof typeof pages
export function Brand({ href }: { href: string }) {
  return (
    <a className="brand" href={href}>
      <Image src="/sprout.svg" alt="" width={46} height={38} />
      Playlog
    </a>
  )
}

export default function Navigation({
  page,
  playerId,
  canEdit,
  search,
}: {
  page: Page | 'gamecard'
  playerId?: string
  canEdit?: boolean
  search?: () => void
}) {
  const tr = useT()

  const uid = island(usePath())
  const root = uid ? '/u/' + uid : '/'
  return (
    <header>
      <div className="wrap bar">
        <Brand href={root + '#home'} />
        <nav aria-label={tr('主导航')}>
          {(Object.keys(pages) as Page[]).map((p) => (
            <a
              key={p}
              href={(page === 'gamecard' ? root : '') + '#' + p}
              aria-current={page === p ? 'page' : undefined}
            >
              {tr(pages[p])}
            </a>
          ))}
          <a href="/gamecard" aria-current={page === 'gamecard' ? 'page' : undefined}>
            <ContactRound size={16} />
            {tr('名片')}
          </a>
        </nav>
        <div className="actions">
          <LanguagePicker />
          {page !== 'games' && <BackgroundPicker />}
          {search && (
            <Tooltip title={tr('搜索 · ⌘ / Ctrl K')} variant="island" placement="bottom-end">
              <Button
                className="island-search"
                size="small"
                aria-label={tr('搜索')}
                icon={<Search size={19} />}
                onClick={search}
              />
            </Tooltip>
          )}
          {canEdit && (
            <Link
              href="/settings"
              prefetch={false}
              className="icon-button gear"
              aria-label={tr('平台连接')}
              title={tr('平台连接')}
            >
              <Settings2 size={20} />
            </Link>
          )}
          {hosted ? (
            <a href="/account" className="profile portal-entry" aria-label={tr('账号与设置')}>
              <Avatar {...portrait(playerId || uid)} size={32} alt="" />
              <span>{playerId || uid || tr('账号')}</span>
              <Settings2 size={15} />
            </a>
          ) : (
            <a
              href={blogUrl || "/gamecard"}
              target={blogUrl ? "_blank" : undefined}
              rel="noreferrer"
              className="profile"
              aria-label={blogUrl ? tr('个人博客') : tr('游戏名片')}
            >
              <Avatar className="owner-portrait" size={32} src="/sprout.svg" alt="" />
              <span>{process.env.NEXT_PUBLIC_PLAYLOG_DEMO === '1' ? (tr.en ? 'Demo' : '演示') : ownerName}</span>
              <ArrowUpRight size={14} />
            </a>
          )}
        </div>
      </div>
    </header>
  )
}
