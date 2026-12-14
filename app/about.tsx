'use client'
import { useT } from './language'
import { pageCopy } from './page-copy'
import Link from 'next/link'

import { Gamepad2, BarChart3, ContactRound } from 'lucide-react'
import './playlog-seo.css'

export function Overview() {
  const tr = useT()
  if (tr.en)
    return (
      <section className="playlog-about" aria-labelledby="playlog-name">
        <h1 id="playlog-name">
          Playlog <span>A self-hosted, cross-platform log for games, movies and music</span>
        </h1>
        <p>
          Bring your Steam, Switch, PlayStation, Xbox and Epic games together. Check live status,
          track playtime and trophies, and revisit your gaming year.
        </p>
        <p>
          Browse games and Douban movies on your <a href="#timeline">timeline</a> or explore your
          Apple Music history in the <a href="#music">music library</a>.
        </p>
        <div>
          <a href="#games">
            <Gamepad2 />
            Game library
          </a>
          <a href="#analysis">
            <BarChart3 />
            Stats and year in review
          </a>
          <a href="/gamecard">
            <ContactRound />
            Cards and tier lists
          </a>
        </div>
      </section>
    )
  return (
    <section className="playlog-about" aria-labelledby="playlog-name">
      <h1 id="playlog-name">
        Playlog <span>自部署跨平台游影音日志</span>
      </h1>
      <p>
        把 Steam、Switch、PlayStation（PSN）、Xbox 和 Epic
        的游戏放进同一个游戏库。查看在线状态、游玩时长和白金奖杯，回顾一年的游戏时光。
      </p>
      <p>
        在<a href="#timeline">时间线</a>回看游戏与豆瓣影视记录，也可以在
        <a href="#music">音乐库</a>翻阅 Apple Music 听歌记录。
      </p>
      <div>
        <a href="#games">
          <Gamepad2 />
          游戏库
        </a>
        <a href="#analysis">
          <BarChart3 />
          成就分析与年度总结
        </a>
        <a href="/gamecard">
          <ContactRound />
          游戏名片与排行
        </a>
      </div>
    </section>
  )
}

export function CardIntro() {
  const tr = useT()
  return (
    <section className="playlog-about">
      <h1>
        Playlog{' '}
        <span>{tr.en ? 'Player cards and tier lists' : '游戏名片与 Tier List 游戏排行'}</span>
      </h1>
      <p>{pageCopy[tr.lang].cardDescription}</p>
      <p>
        <Link prefetch={false} href="/">
          {tr.en ? 'Back to Playlog' : '返回 Playlog'}
        </Link>{' '}
        ·{' '}
        <Link prefetch={false} href="/#games">
          {tr.en ? 'Browse games' : '浏览游戏库'}
        </Link>
      </p>
    </section>
  )
}
