'use client'

import { useT, LanguagePicker } from '../language'
import { Button, Card, Title } from 'animal-island-ui'
import { BackgroundPicker } from '../wallpaper'
import Link from 'next/link'
import Image from 'next/image'
import { useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  Unplug,
  RotateCcw,
  AlertCircle,
} from 'lucide-react'
import { SiDouban } from 'react-icons/si'
import { WeatherLocation } from '../account/weather'
import NintendoLogin from './nintendo-login'
import { PlatformIcon } from '../ui'
import { optionalAccountId, sources, type ConnectionInfo, type Source } from '../../lib/types'

const providers = {
  psn: {
    name: 'PlayStation',
    about: '读取最近游玩的游戏、累计时长、在线状态和白金、金、银、铜奖杯。',
    help: '使用 psn-api 返回的 refreshToken 字段。若你从索尼网页取得的是 npsso，请选择 NPSSO。',
    href: 'https://psn-api.achievements.app/authentication/authenticating-manually',
    external: '查看 PSN 授权说明',
    secret: 'PSN Refresh Token',
    id: 'Account ID',
    placeholder: '默认使用本人账号（me）',
  },
  xbox: {
    name: 'Xbox',
    about: '读取游玩历史、设备、在线状态、成就和玩家分数。时长取决于游戏返回的数据。',
    help: '在第三方服务 OpenXBL 确认权限后用 Microsoft 账号登录，复制 Dashboard 中的个人 API Key。查询本人请留空 XUID。',
    href: 'https://xbl.io/dashboard',
    external: '打开 OpenXBL Dashboard',
    secret: 'OpenXBL API Key',
    id: 'XUID',
    placeholder: '默认使用本人账号',
  },
  steam: {
    name: 'Steam',
    about:
      '读取游戏库、在线状态及成就。本机 Mac 可合并同一 Steam 账号的客户端游玩记录，包含部分家庭共享历史。',
    help: '使用 Steam Web API Key 和 17 位 SteamID。游戏详情的可见范围会影响同步结果。',
    href: 'https://steamcommunity.com/dev/apikey',
    external: '查看 Steam Web API Key',
    secret: 'Web API Key',
    id: 'SteamID',
    placeholder: '17 位数字',
  },
  switch: {
    name: 'Nintendo Switch',
    about: '通过 nxapi 获取在线状态，另行连接 Nintendo Store 可补充过往游玩记录。两项独立配置。',
    help: '填写 nxapi 的公开状态链接或 16 位标识。可沿用博客已有地址，无需提供任天堂密码或好友码。',
    href: 'https://github.com/samuelthomas2774/nxapi',
    external: '查看 nxapi 说明',
    secret: '',
    id: 'nxapi 状态地址',
    placeholder: 'https://nxapi-presence.fancy.org.uk/api/presence/…',
  },
  epic: {
    name: 'Epic Games',
    about: '同步公开档案中的游戏、封面、成就和 XP。仅覆盖已收录的游戏，不提供游玩时长或在线状态。',
    help: '在第三方 egdata 创建仅含 profiles:read 权限的项目密钥。仅同步已收录的公开成就，无法列出所有购买或领取的游戏。无需填写 Epic 密码、Cookie 或登录令牌。',
    href: 'https://devs.egdata.app/',
    external: '前往 egdata 开发者平台',
    secret: 'egdata API Key',
    id: 'Epic 账号 ID 或商店个人档案链接',
    placeholder: '32 位账号 ID，非显示昵称',
  },
  douban: {
    name: '豆瓣',
    about: '逐页同步全部公开的「看过」「在看」「想看」、个人星级和标记日期。',
    help: '填写豆瓣个人主页链接或 ID。仅使用公开列表和 RSS，无需登录凭据。',
    href: 'https://www.douban.com/mine/',
    external: '打开豆瓣主页',
    secret: '',
    id: '豆瓣个人主页或 ID',
    placeholder: 'https://www.douban.com/people/…',
  },
}

function Icon({ source }: { source: Source }) {
  return source === 'douban' ? <SiDouban /> : <PlatformIcon platform={source} />
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

function activeSource() {
  return sources.find((source) => '#' + source === location.hash) || 'psn'
}

type Action = 'test' | 'save' | 'disconnect' | 'restore' | 'refresh-history'
const success: Record<Action, string> = {
  test: '验证通过，平台接口可用。',
  save: '已连接并保存。返回总览即可同步。',
  disconnect: '已断开，Playlog 将停止读取此平台。',
  restore: '已恢复初始配置。',
  'refresh-history': '历史记录已刷新。',
}

function ConnectionForm({
  info,
  update,
}: {
  info: ConnectionInfo
  update: (data: ConnectionInfo[]) => void
}) {
  const tr = useT()

  const { source, configured, custom, fallback } = info
  const p = providers[source]
  const optional = optionalAccountId(source)
  const [psnMethod, setPsnMethod] = useState<'npsso' | 'refresh'>('npsso')
  const npsso = source === 'psn' && psnMethod === 'npsso'
  const ref = useRef<HTMLFormElement>(null)
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>()
  const [busy, setBusy] = useState<Action>()
  const [confirm, setConfirm] = useState<Action>()

  async function send(action: Action) {
    if (busy) return
    const form = ref.current!
    const values = new FormData(form)
    setBusy(action)
    setFeedback(undefined)
    setConfirm(undefined)
    try {
      const response = await fetch('/api/connections', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'X-Playlog-Settings': '1' },
        body: JSON.stringify({
          source,
          action,
          ...(action === 'save' && source === 'psn' ? { psnMethod } : {}),
          ...(action === 'save'
            ? { id: values.get('id') || '', secret: values.get('secret') || '' }
            : {}),
        }),
        signal: AbortSignal.timeout(25000),
      })
      const data = await response.json()
      if (!response.ok) {
        setFeedback({ error: true, text: data.error || tr('连接失败，请稍后重试。') })
        return
      }
      update(data.connections)
      form.reset()
      setFeedback({
        error: false,
        text:
          source === 'epic' && action === 'disconnect'
            ? tr('本机已断开。如已发布，请点击「停用云端 Epic」停止云端同步。')
            : success[action],
      })
    } catch {
      setFeedback({ error: true, text: tr('无法连接到本机服务，请刷新后检查连接状态。') })
    } finally {
      setBusy(undefined)
    }
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    void send('save')
  }

  return (
    <Card className="connection-card" pattern="default">
      <div className="provider-title">
        <span className={'source-icon ' + source}>
          <Icon source={source} />
        </span>
        <div>
          <h2>
            <Title size="small" color="app-teal" variant="tab">
              {tr(p.name)}
            </Title>
          </h2>
          <p className={'connection-status' + (configured ? ' connected' : '')}>
            {configured
              ? custom
                ? tr('已配置 · 网页保存')
                : tr('已配置 · 本机默认值')
              : custom
                ? tr('已断开')
                : tr('未连接')}
          </p>
        </div>
        {configured && (
          <Button
            className="plain-btn"
            size="small"
            disabled={!!busy}
            loading={busy === 'test'}
            onClick={() => send('test')}
            icon={<ShieldCheck size={16} />}
          >
            {tr('测试连接')}
          </Button>
        )}
      </div>
      <p className="capabilities">{tr(p.about)}</p>
      {configured && source !== 'switch' && source !== 'douban' && (
        <Button
          size="small"
          disabled={!!busy}
          loading={busy === 'refresh-history'}
          onClick={() => send('refresh-history')}
          icon={<RotateCcw size={16} />}
        >
          {tr('刷新历史')}
        </Button>
      )}
      {source === 'switch' && (
        <NintendoLogin
          connected={!!info.historyConnected}
          imported={!!info.historyImported}
          count={info.historyCount}
          update={update}
        />
      )}
      {source === 'switch' && <h3 className="nx-heading">{tr('在线状态 · nxapi')}</h3>}
      {source === 'psn' && (
        <div className="psn-method" role="group" aria-label={tr('PSN 授权方式')}>
          {(['npsso', 'refresh'] as const).map((method) => (
            <button
              type="button"
              key={method}
              disabled={!!busy}
              aria-pressed={psnMethod === method}
              onClick={() => {
                if (psnMethod !== method) {
                  setFeedback(undefined)
                  setPsnMethod(method)
                  setConfirm(undefined)
                }
              }}
            >
              {method === 'npsso' ? 'NPSSO' : 'Refresh Token'}
            </button>
          ))}
        </div>
      )}
      {npsso ? (
        <div className="provider-help">
          <p>
            {tr(
              '在同一浏览器登录 PlayStation，然后打开索尼授权页。把 npsso 的值或整段 JSON 粘贴到下方。',
            )}
          </p>
          <div className="psn-links">
            <a href="https://www.playstation.com/" target="_blank" rel="noreferrer">
              {tr('1. 登录 PlayStation')} <ArrowUpRight size={14} />
            </a>
            <a href="https://ca.account.sony.com/api/v1/ssocookie" target="_blank" rel="noreferrer">
              {tr('2. 打开索尼授权页')} <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      ) : (
        <div className="provider-help">
          <p>{tr(p.help)}</p>
          <a href={p.href} target="_blank" rel="noreferrer">
            {tr(p.external)}
            <ArrowUpRight size={14} />
          </a>
        </div>
      )}
      <form onSubmit={submit} autoComplete="off" ref={ref} method="post" action="/api/connections">
        {p.secret && (
          <label>
            {npsso ? 'PSN NPSSO' : p.secret}
            <span className="key-input">
              <KeyRound size={16} />
              <input
                key={psnMethod}
                type="password"
                name="secret"
                required
                autoComplete="new-password"
                maxLength={4096}
                spellCheck={false}
                placeholder={
                  npsso
                    ? tr('粘贴 64 位 NPSSO 或完整 JSON')
                    : configured
                      ? tr('已保存，输入新密钥可替换')
                      : tr('粘贴 ') + p.secret
                }
              />
            </span>
          </label>
        )}
        {npsso && (
          <p className="psn-hint">{tr('NPSSO 仅用于向索尼兑换授权，不会保存。请勿分享给他人。')}</p>
        )}
        <label>
          {tr(p.id)}
          {optional && <em>{tr('可选')}</em>}
          <input
            name="id"
            type={source === 'switch' ? 'password' : 'text'}
            required={!optional}
            autoComplete="off"
            maxLength={400}
            spellCheck={false}
            placeholder={p.placeholder && tr(p.placeholder)}
          />
        </label>
        {source === 'epic' && (
          <p className="psn-hint">
            <a href="https://www.epicgames.com/account/personal" target="_blank" rel="noreferrer">
              {tr('查看 Epic 账号 ID ↗')}
            </a>
            {' · '}
            {tr.en ? 'This connection is local to this server.' : '此连接仅在当前服务器生效。'}
          </p>
        )}
        {feedback && (
          <p role="status" className={feedback.error ? 'feedback error' : 'feedback'}>
            {feedback.error ? <AlertCircle size={16} /> : <Check size={16} />}
            {tr(feedback.text)}
          </p>
        )}
        {confirm ? (
          <div className="confirm-connect">
            <p>
              {confirm === 'disconnect'
                ? tr('停止同步并移除网页保存的配置？这不会撤销平台端授权。')
                : tr('移除网页配置并恢复本机的默认连接？')}
            </p>
            <button type="button" onClick={() => setConfirm(undefined)}>
              {tr('取消')}
            </button>
            <button type="button" className="warning" onClick={() => send(confirm)}>
              {tr('确认')}
              {confirm === 'disconnect' ? tr('断开') : tr('恢复')}
            </button>
          </div>
        ) : (
          <div className="save-actions">
            <Button
              htmlType="submit"
              loading={busy === 'save'}
              disabled={!!busy}
              className="save-btn"
              icon={<Check size={17} />}
            >
              {tr('验证并保存')}
            </Button>

            {custom && fallback && (
              <button type="button" disabled={!!busy} onClick={() => setConfirm('restore')}>
                <RotateCcw size={14} />
                {tr('恢复默认')}
              </button>
            )}
            {configured && (
              <button
                type="button"
                className="disconnect"
                disabled={!!busy}
                onClick={() => setConfirm('disconnect')}
              >
                <Unplug size={15} />
                {source === 'switch' ? tr('断开全部 Switch 连接') : tr('断开连接')}
              </button>
            )}
          </div>
        )}
      </form>
    </Card>
  )
}

export default function Panel({
  initial,
  weatherEnabled,
}: {
  initial: ConnectionInfo[]
  weatherEnabled: boolean
}) {
  const tr = useT()

  const [weather, setWeather] = useState(weatherEnabled)
  const [connections, setConnections] = useState(initial)
  const selected = useSyncExternalStore(subscribe, activeSource, () => sources[0])
  const info = connections.find((c) => c.source === selected)!
  return (
    <>
      <header>
        <div className="wrap settings-bar">
          <Link prefetch={false} className="brand" href="/">
            <Image src="/sprout.svg" alt="" width={38} height={26} />
            Playlog
          </Link>
          <div className="actions">
            <LanguagePicker />
            <BackgroundPicker />
            <Link prefetch={false} className="return" href="/">
              <ArrowLeft size={16} />
              {tr('返回总览')}
            </Link>
          </div>
        </div>
      </header>
      <main className="wrap settings">
        <div className="settings-title">
          <h1>{tr('平台连接')}</h1>
          <span>
            <LockKeyhole size={14} />
            {tr('仅限本机')}
          </span>
        </div>
        <p className="settings-description">
          {tr('管理游戏和影视账号。新配置验证通过后立即生效。')}
        </p>
        <div className="connection-layout">
          <aside aria-label={tr('选择平台')}>
            {connections.map((c) => (
              <a
                key={c.source}
                href={'#' + c.source}
                aria-current={selected === c.source ? 'page' : undefined}
                aria-label={tr(providers[c.source].name)}
                className="provider-link"
              >
                <Icon source={c.source} />
                <span>{tr(providers[c.source].name)}</span>
                <i
                  className={c.configured ? 'ready' : ''}
                  title={c.configured ? tr('已配置') : tr('未连接')}
                />
                <ChevronRight size={16} />
              </a>
            ))}
          </aside>
          <div>
            <ConnectionForm key={selected} info={info} update={setConnections} />
            <p className="settings-note">
              <LockKeyhole size={14} />
              {tr('网页保存的凭据在本机加密存储，不会回显。同步的记录会展示在总览中。')}
            </p>
          </div>
        </div>
        <section id="weather">
          <h2>{tr.en ? 'Weather and time' : '天气与时间'}</h2>
          <WeatherLocation
            enabled={weather}
            save={async (area) => {
              const response = await fetch('/api/weather', {
                method: 'POST',
                redirect: 'error',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Playlog-Settings': '1',
                },
                body: JSON.stringify({ area }),
              })
              if (response.ok) setWeather(!!area)
              return response.ok
            }}
          />
        </section>
      </main>
    </>
  )
}
