'use client'
import {syncMs} from '../../lib/sync-policy.ts'
import { siteOwner, siteOrigin } from '../../lib/site-config.ts'
import { useT } from '../language'
import { apiPath, usePath, island, hosted, portrait } from '../space'
import { useEffect, useState } from 'react'
import { Avatar, Button, Card, Divider, NoData, Loading, Title } from 'animal-island-ui'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Gamepad2,
  Leaf,
  Link2,
  Trophy,
} from 'lucide-react'
import Navigation from '../navigation'
import { GameModel, Details, Modal, PlatformIcon, day } from '../ui'
import { capabilities, type Game, labels, displayTitle } from '../../lib/types'
import { type CardData, modes } from '../../lib/gamecard'
import './card.css'

const stateNames = {
  online: '在线',
  playing: '游戏中',
  away: '离开',
  unknown: '未知',
  offline: '离线',
}
export function CardView({ data, preview = false }: { data: CardData; preview?: boolean }) {
  const tr = useT()

  const uid = island(usePath())
  const avatar = portrait(uid)
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')
  const [selected, select] = useState<Game | null>(null)
  const { profile: p, games, platforms } = data
  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
      setError('')
      setTimeout(() => setCopied(''), 2100)
    } catch {
      setError(tr('请手动复制 ') + value)
    }
  }
  return (
    <>
      <article className="passport" aria-label={tr('游戏名片')}>
        <div className="passport-head">
          <div className="passport-kicker">
            <Leaf size={17} fill="currentColor" /> PLAYER CARD
          </div>
          <div className="passport-name">
            <Avatar
              className={'passport-avatar ' + avatar.className}
              shape="square"
              src={avatar.src}
              alt=""
              size={80}
            />
            <div>
              <h1>{p.name}</h1>
              {p.bio && <p>{p.bio}</p>}
            </div>
          </div>
          <div className="passport-stats">
            <Gamepad2 size={18} />
            {data.total} {tr('款游戏', data.total)}
            {data.playing && (
              <span>
                {tr('正在玩')} {data.playing}
              </span>
            )}
          </div>
        </div>
        <Card pattern="default" className="passport-body">
          <div className="id-list">
            {platforms.map(({ platform, state }) => {
              const id = p.ids[platform]
              return (
                <button
                  key={platform}
                  className={'friend-id ' + state}
                  disabled={!id || preview}
                  aria-label={
                    id
                      ? tr('复制 ') + labels[platform] + ' ID ' + id
                      : labels[platform] + tr(' 未公开')
                  }
                  onClick={() => copy(platform, id)}
                >
                  <span className={'friend-logo ' + platform}>
                    <PlatformIcon platform={platform} />
                  </span>
                  <span className="friend-label">
                    <span>
                      {labels[platform]}
                      {capabilities[platform].presence && (
                        <small className="signal">{tr(stateNames[state])}</small>
                      )}
                    </span>
                    <strong>{id || tr('未公开')}</strong>
                  </span>
                  {!preview &&
                    id &&
                    (copied === platform ? <Check size={16} /> : <Copy size={15} />)}
                </button>
              )
            })}
          </div>
          <Divider className="passport-seam" type="dashed-brown" />
          <div className="card-heading">
            <h2>
              <Title variant="tab" color="app-teal">
                {p.mode === 'complete' ? <Trophy /> : <Bookmark />}
                {tr(modes[p.mode])}
              </Title>
            </h2>
            {p.mode === 'complete' && (
              <small>
                {tr('已核实')} {data.verified} {tr('款进度')}
              </small>
            )}
          </div>
          <div className="card-games">
            {games.map((g) => (
              <button className="card-game" key={g.id} onClick={() => select(g)} disabled={preview}>
                <GameModel game={g} progress={g.progress} />
                <span className="edition" data-platform={g.platform}>
                  <PlatformIcon platform={g.platform} />
                  {labels[g.platform]}
                </span>
                <strong>{displayTitle(g)}</strong>
                <small>
                  {p.mode === 'complete'
                    ? tr('全成就 · ') + g.progress?.unlocked + ' / ' + g.progress?.total
                    : p.mode === 'recent' && g.date
                      ? day(g.date, true)
                      : g.minutes != null
                        ? g.minutes >= 60
                          ? +(g.minutes / 60).toFixed(1) + tr(' 小时')
                          : g.minutes + tr(' 分钟')
                        : g.device || labels[g.platform]}
                </small>
              </button>
            ))}
          </div>
          {!games.length && (
            <NoData
              variant="simple"
              size="small"
              title={
                p.mode === 'complete'
                  ? tr('暂无确认已全成就的游戏，缺少进度的条目不会计入。')
                  : p.mode === 'custom'
                    ? tr('还没有精选游戏。')
                    : tr('暂无可展示的游戏。')
              }
            />
          )}
          <div className="passport-foot">
            <span>
              PLAYLOG <b>✦</b> {new URL(siteOrigin).host}
            </span>
            {!preview && (
              <Button
                type="primary"
                icon={copied === 'url' ? <Check size={17} /> : <Link2 size={17} />}
                onClick={() =>
                  copy(
                    'url',
                    hosted
                      ? location.origin + '/u/' + (uid || siteOwner) + '/gamecard'
                      : location.origin + '/gamecard',
                  )
                }
              >
                {copied === 'url' ? tr('已复制') : tr('分享名片')}
              </Button>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <span role="status" className="sr-copy">
            {copied && tr('已复制')}
          </span>
        </Card>
      </article>
      {selected && (
        <Modal label={selected.name} close={() => select(null)}>
          <Details item={selected} />
        </Modal>
      )}
    </>
  )
}

export function PublicCard() {
  const tr = useT()

  const uid = island(usePath())
  useEffect(() => {
    if (uid) document.title = uid + tr(' 的游戏名片 · Playlog')
  }, [uid, tr])
  const [card, setCard] = useState<CardData>()
  const [failed, setFailed] = useState(false)
  const [tryAgain, retry] = useState(0)
  useEffect(() => {
    let mounted = true
    const ac = new AbortController()
    async function load() {
      if (document.hidden) return
      try {
        const r = await fetch(apiPath('gamecard'), {
          cache: 'no-store',
          signal: AbortSignal.any([ac.signal, AbortSignal.timeout(12000)]),
        })
        if (!r.ok) throw Error()
        const data = await r.json()
        if (mounted) {
          setCard(data)
          setFailed(false)
        }
      } catch {
        if (mounted) setFailed(true)
      }
    }
    void load()
    const timer = setInterval(load, syncMs.presence)
    document.addEventListener('visibilitychange', load)
    return () => {
      mounted = false
      ac.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', load)
    }
  }, [tryAgain])
  return (
    <>
      <Navigation page="gamecard" />
      <main className="wrap public-card">
        {failed && (
          <div className="notice">
            {tr('名片暂时无法更新')}
            <Button size="small" onClick={() => retry((n) => n + 1)}>
              {tr('重试')}
            </Button>
          </div>
        )}
        {card ? (
          <CardView data={card} />
        ) : (
          !failed && (
            <div className="passport-wait">
              <Loading
                type="circle"
                showBoat
                zIndex={0}
                className="passport-loader"
                tip={tr('正在读取游戏名片')}
              />
            </div>
          )
        )}
        <a className="back-home" href="/gamecard">
          {tr('制作我的名片')} <ArrowRight size={16} />
        </a>
        <a className="back-home" href={uid ? '/u/' + uid : '/'}>
          <ArrowLeft size={16} />
          {tr('回到总览')}
        </a>
      </main>
    </>
  )
}
