'use client'
import { sourceUrl, shortcutUrl } from '../lib/site-config.ts'

import { useT, LanguagePicker } from './language'
import { browserText } from '../lib/i18n'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import Image from 'next/image'
import { passwordProof } from '../lib/password-proof'
import { registrationNoticeVersion, invitationFile, invitationFileLimit } from '../lib/registration'
import { Avatar, Checkbox, Progress, Select, Title, type SelectProps } from 'animal-island-ui'
import {
  ArrowLeft,
  Camera,
  BookOpen,
  Eye,
  Database,
  Cable,
  Cloud,
  Laptop,
  Smartphone,
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Gamepad2,
  KeyRound,
  Leaf,
  LogOut,
  Mail,
  Music2,
  Settings2,
  ShieldCheck,
  UsersRound,
  ChevronRight,
  RefreshCw,
  Trophy,
} from 'lucide-react'
import { SiDouban } from 'react-icons/si'
import {
  type Activity,
  type MusicLibrary,
  type Source,
  type ConnectionInfo,
  type AwardReport,
  type AwardIssue,
} from '../lib/types'
import Dashboard from './dashboard'
import { Brand } from './navigation'
import { PlatformIcon } from './ui'
import { BackgroundPicker } from './wallpaper'
import { usePath, island, apiPath } from './space'
import LocalImport from './local-import'
import { pageCounter, type AnalyticsSetting } from '../lib/web-analytics'
import './portal.css'

const empty: Activity = {
  feeds: [],
  douban: { configured: false, movies: [], stale: false, degraded: false },
}
export default function Portal({ overview }: { overview?: ReactNode }) {
  const tr = useT()

  const [intro, setIntro] = useState<{ initial: Activity; music: MusicLibrary }>()
  const path = usePath()
  const uid = island(path)
  const account = path === '/account' || path === '/account/'
  useEffect(() => {
    if (!path || account) return
    const ctrl = new AbortController()
    fetch(apiPath('opening'), { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then(setIntro)
      .catch(() => {})
    return () => ctrl.abort()
  }, [path, account])
  useEffect(() => {
    if (uid) document.title = uid + tr(' 的娱乐室 · Playlog')
  }, [uid, tr])
  if (!path && !overview) return null
  if (account) return <Account />
  return (
    <Dashboard
      overview={overview}
      key={uid}
      initial={intro?.initial ?? empty}
      music={intro?.music ?? { tracks: [] }}
      canEdit={false}
    />
  )
}

type Access = 'on' | 'off' | 'pending'
type User = {
  id: string
  role: 'admin' | 'user'
  email?: string
  created: number
  last_login: number
  setup?: boolean
  hasPassword: boolean
  recovered: boolean
  published: number
  disabled: number
  api: Access
  embed: Access
}
type Device = 'iPhone' | 'Mac'
type AccountInfo = {
  avatar?: string
  devices: Record<Device, 'off' | 'shared' | 'personal'>
  method: 'email' | 'password' | 'both'
  open: boolean
  invite: boolean
  inviteUrl?: string
  mailReady: boolean
  user?: User
  connections: (ConnectionInfo & { online?: boolean })[]
  admin?: {
    inviteUrl?: string
    analytics: AnalyticsSetting
    list: User[]
    counts: { total: number; pending: number }
    offset: number
    keyCount: number
    fileCount: number
    usedCount: number
    reusable: boolean
    smtp: { port: number; username: string; from: string; host: string } | null
  }
}
type Result = { at?: string | null; ok?: boolean; url?: string; id?: string; token?: string }
type Send = (
  input: Record<string, unknown>,
  success?: string,
  refresh?: boolean,
) => Promise<Result | undefined>
const tabs = [
  ['connect', '平台连接', Gamepad2],
  ['share', '分享与接口', Code2],
  ['security', '登录安全', KeyRound],
  ['admin', '站点设置', Settings2],
  ['users', '用户管理', UsersRound],
] as const
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="port-panel">
      <h2>{title}</h2>
      {children}
    </section>
  )
}
function PortalSelect({ label, ...props }: SelectProps & { label: string }) {
  return (
    <div
      className="port-select"
      onKeyDown={(e) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
        const field = e.currentTarget
        // The select updates aria-activedescendant but leaves long menus at the top.
        requestAnimationFrame(() => {
          const id = field.querySelector('[role="combobox"]')?.getAttribute('aria-activedescendant')
          const option = id && document.getElementById(id)
          if (!option || !field.contains(option)) return
          field.querySelector('[data-current]')?.removeAttribute('data-current')
          option.setAttribute('data-current', '')
          option.scrollIntoView({ block: 'nearest', behavior: 'instant' })
        })
      }}
      onPointerOver={(e) =>
        e.currentTarget.querySelector('[data-current]')?.removeAttribute('data-current')
      }
    >
      <span>{label}</span>
      <Select aria-label={label} {...props} />
    </div>
  )
}
function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget))
}
async function call(input?: Record<string, unknown>, offset = 0) {
  const tr = browserText()

  const res = await fetch('/api/account' + (offset ? '?offset=' + offset : ''), {
    method: input ? 'POST' : 'GET',
    headers: input ? { 'Content-Type': 'application/json', 'X-Playlog': '1' } : {},
    body: input ? JSON.stringify(input) : undefined,
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    signal: AbortSignal.timeout(35000),
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error || tr('暂时无法操作，请重试。'))
  return result
}

async function makePortrait(file: File) {
  const tr = browserText()

  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error(tr('请选择 10 MB 以内的 JPG、PNG 或 WebP 图片。'))
  const img = await createImageBitmap(file)
  try {
    const size = Math.min(img.width, img.height)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 160
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff9e9'
    context.fillRect(0, 0, 160, 160)
    context.imageSmoothingQuality = 'high'
    context.drawImage(
      img,
      (img.width - size) / 2,
      (img.height - size) / 2,
      size,
      size,
      0,
      0,
      160,
      160,
    )
    for (const quality of [0.9, 0.8, 0.65, 0.5, 0.35, 0.2]) {
      const data = canvas.toDataURL('image/jpeg', quality)
      if (data.length <= 15400) return data
    }
    throw Error(tr('请换一张较小的图片。'))
  } finally {
    img.close()
  }
}
function AvatarEditor({ image, busy, send }: { image?: string; busy: boolean; send: Send }) {
  const tr = useT()

  const input = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [reading, setReading] = useState(false)
  async function save(value: string | null) {
    if (
      await send(
        { action: 'avatar', image: value },
        value ? tr('头像已更新。') : tr('已恢复默认头像。'),
      )
    ) {
      setPreview('')
      setError('')
    }
  }
  return (
    <fieldset className="port-avatar" disabled={busy || reading}>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/jpeg,image/png,image/webp"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0]
          e.currentTarget.value = ''
          if (!file) return
          setReading(true)
          setError('')
          setPreview('')
          try {
            setPreview(await makePortrait(file))
          } catch (err) {
            setError(
              err instanceof Error && !(err instanceof DOMException)
                ? err.message
                : tr('图片无法读取，请重新选择。'),
            )
          } finally {
            setReading(false)
          }
        }}
      />
      <button type="button" className="port-photo" onClick={() => input.current?.click()}>
        <Avatar
          size={76}
          className="member-portrait"
          src={preview || image || '/sprout.svg'}
          alt=""
        />
        <span>
          <Camera size={14} />
          {reading ? tr('处理中') : tr('更换头像')}
        </span>
      </button>
      {preview ? (
        <>
          <button type="button" className="port-primary" onClick={() => save(preview)}>
            {tr('保存头像')}
          </button>
          <button type="button" onClick={() => setPreview('')}>
            {tr('取消')}
          </button>
        </>
      ) : (
        image && (
          <button
            type="button"
            onClick={() => {
              if (confirm(tr('恢复默认头像？'))) void save(null)
            }}
          >
            {tr('恢复默认')}
          </button>
        )
      )}
      {error && <small role="alert">{tr(error)}</small>}
    </fieldset>
  )
}
function Account() {
  const tr = useT()

  const [info, setInfo] = useState<AccountInfo>()
  const [busy, setBusy] = useState(false)
  const [upload, setUpload] = useState('')
  const [message, notice] = useState('')
  const [tab, select] = useState(() => location.hash.slice(1))
  useEffect(() => {
    document.title = tr('账号与设置 · Playlog')
  }, [tr])
  useEffect(() => {
    const sync = () => {
      select(location.hash.slice(1))
      notice('')
    }
    window.addEventListener('hashchange', sync)
    call()
      .then(setInfo)
      .catch(() => notice('未能读取账号，请刷新重试。'))
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  const user = info?.user
  const admin = user?.role === 'admin'
  const resetting = !!user && (user.setup || (tab === 'reset' && user.recovered))
  const current =
    tabs.slice(0, admin ? tabs.length : 3).find(([key]) => key === tab)?.[0] || 'connect'
  const home = user ? '/u/' + user.id : '/'
  const send: Send = async (body, success, refresh = true) => {
    if (busy) return
    setBusy(true)
    notice('')
    try {
      const { plain, previous, repeat, inviteFile, ...payload } = body
      if (admin && body.action === 'policy' && inviteFile instanceof File && inviteFile.name) {
        if (inviteFile.size > invitationFileLimit) throw Error(tr('请选择 4 MB 以内的文本文件。'))
        const { blocks, count } = invitationFile(await inviteFile.text())
        const receipts: string[] = []
        for (const block of blocks) {
          setUpload(
            tr('正在导入注册码') +
              ' · ' +
              count.toLocaleString(tr.locale) +
              ' · ' +
              (receipts.length + 1) +
              '/' +
              blocks.length,
          )
          const { receipt } = await call({ action: 'invite-block', block, uid: user.id })
          if (!receipt) throw Error(tr('注册码文件不完整或已过期，请重新选择并保存。'))
          receipts.push(receipt)
        }
        payload.inviteReceipts = receipts
      }
      if (typeof plain === 'string') {
        if (repeat !== undefined && repeat !== plain) throw Error(tr('两次填写的密码不一致。'))
        if (!crypto.subtle) throw Error(tr('请通过 HTTPS 打开本站。'))
        const id = user?.id || String(body.id)
        payload.proof = await passwordProof(id, plain)
        if (typeof previous === 'string' && previous)
          payload.oldProof = await passwordProof(id, previous)
      }
      const result = await call({ ...payload, uid: user?.id })
      if (result.id) {
        if (body.action === 'bootstrap' || result.setup || body.mode === 'recover') {
          setInfo(await call())
          location.hash = result.setup ? 'security' : 'reset'
        } else location.replace('/u/' + result.id)
        return
      }
      if (body.action === 'logout') {
        location.replace('/')
        return
      }
      if (refresh) setInfo(await call(undefined, info?.admin?.offset))
      if (body.action === 'change-password' && resetting)
        location.hash = admin ? 'admin' : 'connect'
      notice(result.queued ? tr('申请已提交，等待管理员审核。') : success || '')
      return result
    } catch (e) {
      notice(e instanceof Error ? e.message : tr('操作失败，请重试。'))
    } finally {
      setUpload('')
      setBusy(false)
    }
  }
  return (
    <div className="portal">
      <header>
        <div className="wrap port-header">
          <a className="port-back" href={home} aria-label={user ? tr('我的主页') : tr('返回首页')}>
            <ArrowLeft size={18} />
            <span>{user ? tr('我的主页') : tr('返回首页')}</span>
          </a>
          <Brand href={home} />
          <div className="actions">
            <LanguagePicker />
            <BackgroundPicker />
            {user && (
              <button
                className="port-logout"
                aria-label={tr('退出登录')}
                onClick={() => send({ action: 'logout' })}
              >
                <LogOut size={18} />
                <span>{tr('退出登录')}</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main className={'wrap port-main' + (user && !resetting ? '' : ' signed-out')}>
        {info && user && !resetting && (
          <>
            <div className="port-welcome">
              <div className="port-person">
                {!admin && <AvatarEditor image={info.avatar} busy={busy} send={send} />}
                <div>
                  <Title variant="ribbon" color="app-teal">
                    <Leaf size={18} />
                    {admin ? tr('管理中心') : tr('我的 Playlog')}
                  </Title>
                  <h1>{user.id}</h1>
                  <p>
                    {admin ? tr('管理员') : tr('普通用户')}　{user.email || tr('尚未绑定邮箱')}
                  </p>
                </div>
              </div>
              <a href={home} className="port-link">
                {user.published ? tr('我的公开主页') : tr('我的私密主页')}{' '}
                <ArrowUpRight size={17} />
              </a>
            </div>
            <nav className="port-tabs" aria-label={tr('账号设置')}>
              {tabs.slice(0, admin ? tabs.length : 3).map(([key, name, Icon]) => (
                <a key={key} aria-current={current === key ? 'page' : undefined} href={'#' + key}>
                  <Icon size={17} />
                  {tr(name)}
                  {key === 'users' && !!info.admin?.counts.pending && (
                    <b>{info.admin.counts.pending}</b>
                  )}
                </a>
              ))}
            </nav>
          </>
        )}
        {message && (
          <div role="status" className="port-status" onClick={() => notice('')}>
            {tr(message)}
          </div>
        )}
        {!info && !message && <p role="status">{tr('正在读取账号…')}</p>}
        {info && (
          <fieldset disabled={busy} aria-busy={busy} inert={busy}>
            {!user ? (
              <AccessForm
                info={info}
                send={send}
                mode={
                  tab === 'admin'
                    ? 'bootstrap'
                    : tab === 'recover' && info.mailReady
                      ? 'recover'
                      : tab === 'register' && info.open
                        ? 'register'
                        : 'login'
                }
                key={tab}
              />
            ) : resetting ? (
              <Security user={user} send={send} reset />
            ) : current === 'security' ? (
              <div className="port-grid equal">
                <Security user={user} send={send} />
                {info.mailReady && <AccessForm mode="bind" send={send} info={info} />}
              </div>
            ) : current === 'admin' && info.admin ? (
              <Admin info={info} send={send} upload={upload} />
            ) : current === 'users' && info.admin ? (
              <Users
                info={info}
                send={send}
                go={(n) =>
                  call(undefined, n)
                    .then(setInfo)
                    .catch(() => notice(tr('未能载入用户。')))
                }
              />
            ) : current === 'share' ? (
              <Share user={user} send={send} />
            ) : (
              <Connections info={info} send={send} />
            )}
          </fieldset>
        )}
      </main>
    </div>
  )
}
function Picture({
  mode,
  loaded,
  rotate,
}: {
  mode: string
  loaded: () => void
  rotate: () => void
}) {
  const tr = useT()

  const [data, setData] = useState<{ challenge: string; image: string } | null>()
  useEffect(() => {
    let active = true
    call({ action: 'picture', mode })
      .then((r) => {
        if (active) {
          setData(r)
          loaded()
        }
      })
      .catch(() => {
        if (active) setData(null)
      })
    return () => {
      active = false
    }
  }, [mode, loaded])
  return (
    <div className="port-picture">
      <div className="port-picture-row">
        {data ? (
          <Image alt={tr('五位图形验证码')} src={data.image} width={180} height={56} unoptimized />
        ) : (
          <small role="status">{data === null ? tr('图片加载失败') : tr('正在生成图片…')}</small>
        )}
        <button className="port-secondary" type="button" onClick={rotate}>
          <RefreshCw size={15} />
          {tr('换一张')}
        </button>
      </div>
      <input type="hidden" name="challenge" value={data?.challenge || ''} />
      <label>
        {tr('图形验证码')}
        <input
          name="answer"
          disabled={!data}
          autoCapitalize="characters"
          spellCheck={false}
          autoComplete="off"
          pattern="[a-zA-Z0-9]{5}"
          maxLength={5}
          required
          placeholder={tr('输入图中 5 位字符，不区分大小写')}
        />
      </label>
    </div>
  )
}
function Security({ user, send, reset }: { user: User; send: Send; reset?: boolean }) {
  const tr = useT()

  return (
    <Section
      title={user.setup ? tr('创建管理员密码') : reset ? tr('重设登录密码') : tr('登录安全')}
    >
      <div className="port-security">
        <p>
          {tr('账号 ID')}　<strong>{user.id}</strong>　·　
          {user.hasPassword ? tr('已设置密码') : tr('尚未设置密码')}
        </p>
        {user.setup ? (
          <p>
            {tr('你的管理员账号已关联原来的数据。请先为')} {user.id}{' '}
            {tr('设置密码，稍后可以选择是否配置 SMTP。')}
          </p>
        ) : (
          <p>
            {user.email
              ? tr('你也可以用已验证的邮箱登录。')
              : tr('此账号未绑定邮箱，请妥善保存密码。')}
            {tr('设置或更改密码后，其他设备需重新登录。')}
          </p>
        )}
        <form
          onSubmit={async (e) => {
            const form = e.currentTarget
            const data = values(e)
            if (
              await send(
                { ...data, action: 'change-password' },
                tr('密码已保存，下次可以使用账号 ID 和密码登录。'),
              )
            )
              form.reset()
          }}
        >
          <input
            type="text"
            name="username"
            autoComplete="username"
            readOnly
            value={user.id}
            hidden
          />
          {user.hasPassword && !user.recovered && (
            <label>
              {tr('当前密码')}
              <input
                name="previous"
                type="password"
                required
                autoComplete="current-password"
                maxLength={128}
              />
            </label>
          )}
          {user.hasPassword && user.recovered && (
            <p>{tr('已通过邮箱或管理码验证，可直接设置新密码。')}</p>
          )}
          <PasswordFields create />
          <button className="port-primary">
            {user.setup
              ? tr('创建密码并进入管理中心')
              : user.hasPassword
                ? tr('更改密码')
                : tr('设置密码')}
          </button>
        </form>
      </div>
    </Section>
  )
}
function PasswordFields({ create }: { create: boolean }) {
  const tr = useT()

  return (
    <>
      <label>
        {create ? tr('设置新密码') : tr('密码')}
        <input
          type="password"
          name="plain"
          required
          minLength={create ? 12 : 1}
          maxLength={128}
          autoComplete={create ? 'new-password' : 'current-password'}
          placeholder={create ? tr('12–128 个字符') : tr('输入密码')}
        />
      </label>
      {create && (
        <label>
          {tr('确认密码')}
          <input
            name="repeat"
            required
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            placeholder={tr('再次输入新密码')}
          />
        </label>
      )}
    </>
  )
}
function NoticeContent() {
  const tr = useT()
  const sections = [
    [
      Eye,
      tr('主页默认公开'),
      tr(
        '任何人都能查看和复制你的 ID、头像、游戏时长、成就、在线状态及已同步的影视和音乐记录。想保密的话，请先到「分享与接口」关闭公开，再连接平台或导入数据。',
      ),
    ],
    [
      Database,
      tr('账号与数据'),
      tr(
        'Playlog 使用 Cloudflare 存储账号、登录时间、密码摘要、可选邮箱和同步记录。管理员可查看 ID、绑定邮箱和登录时间。浏览器用 Cookie 保持登录，服务端用 IP 摘要限流。若开启访问统计，统计服务会收到公开页面的栏目、IP 和浏览器信息。',
      ),
    ],
    [
      Cable,
      tr('第三方授权'),
      tr(
        '平台授权凭据加密保存，用于同步。部分连接依赖非官方接口或第三方服务，存在授权泄露、失效和账号受限的风险。请只连接本人的账号，停用时在本站断开，并到对应平台撤销授权。',
      ),
    ],
    [
      Cloud,
      tr('导入与快捷指令'),
      tr(
        '本地导入会上传你确认的记录。启用快捷指令后，设备名、应用名和打开时间可能公开显示。仅保留最新状态，最长 6 小时。请避开敏感应用。',
      ),
    ],
  ] as const
  return (
    <div className="port-terms">
      <p className="port-preview">
        {tr(
          'Playlog 目前处于预览阶段。服务可能中断、变更或停止，记录也可能不完整或丢失。本站无法保证服务持续可用或数据准确，请自行备份重要记录。',
        )}
      </p>
      {sections.map(([Icon, title, copy]) => (
        <div className="port-term" key={title}>
          <Icon size={18} aria-hidden />
          <div>
            <h3>{title}</h3>
            <p>{copy}</p>
          </div>
        </div>
      ))}
      {sourceUrl && <p className="port-host">{tr.en ? "You can also host your own copy of Playlog." : "希望自己掌控数据？你也可以自行部署 Playlog。"}{" "}<a href={sourceUrl} target="_blank" rel="noopener noreferrer">{tr.en ? "Source code" : "查看源代码"}<ArrowUpRight size={15} aria-hidden /></a></p>}
    </div>
  )
}

function RegistrationNotice({ onAccept }: { onAccept: () => void }) {
  const tr = useT()
  const [checked, setChecked] = useState(false)
  return (
    <Section title={tr('注册须知与免责声明')}>
      <div className="port-read">
        <BookOpen size={18} aria-hidden /> Playlog · {tr('预览版')}
      </div>
      <NoticeContent />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!checked) return
          onAccept()
          window.scrollTo(0, 0)
        }}
      >
        <label className="port-agree">
          <input
            type="checkbox"
            required
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
          />
          <span>{tr('我已阅读并同意以上须知与免责声明，了解主页默认公开。')}</span>
        </label>
        <button className="port-primary" disabled={!checked}>
          {tr('继续注册')}
          <ChevronRight size={17} />
        </button>
      </form>
      <div className="port-links">
        <a href="#login">{tr('返回登录')}</a>
      </div>
    </Section>
  )
}

function AccessForm({
  info,
  send,
  mode,
}: {
  info: AccountInfo
  send: Send
  mode: 'bootstrap' | 'register' | 'login' | 'bind' | 'recover'
}) {
  const tr = useT()

  const setup = mode === 'bootstrap',
    register = mode === 'register',
    recover = mode === 'recover',
    bind = mode === 'bind'
  const choose =
    !bind && !setup && !recover && info.mailReady && (!register || info.method === 'both')
  const [usePassword, pick] = useState(!info.mailReady || info.method !== 'email')
  const password =
    !bind &&
    !setup &&
    !recover &&
    (choose ? usePassword : !info.mailReady || info.method === 'password')
  const [sent, setSent] = useState(false)
  const [round, rotate] = useState(0)
  const [ready, setReady] = useState(false)
  const loaded = useCallback(() => setReady(true), [])
  function renew() {
    setReady(false)
    rotate((n) => n + 1)
  }
  const label = setup
    ? tr('管理员登录')
    : register
      ? tr('创建 Playlog 账号')
      : recover
        ? tr('找回密码')
        : bind
          ? tr('验证收件邮箱')
          : password
            ? tr('账号登录')
            : tr('邮箱登录')
  const [wait, setWait] = useState(0)
  const [accepted, setAccepted] = useState(false)
  useEffect(() => {
    if (!wait) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])
  if (register && !accepted) return <RegistrationNotice onAccept={() => setAccepted(true)} />
  return (
    <Section title={label}>
      {register && (
        <details className="port-review">
          <summary>{tr('注册须知与免责声明')}</summary>
          <NoticeContent />
        </details>
      )}
      {!bind && (
        <div className="port-emblem">
          {setup ? <ShieldCheck /> : register ? <Leaf /> : password ? <KeyRound /> : <Mail />}
        </div>
      )}
      {choose && (
        <div
          className="port-method"
          role="group"
          aria-label={register ? tr('注册方式') : tr('登录方式')}
        >
          {[true, false].map((p) => (
            <button
              key={String(p)}
              type="button"
              aria-pressed={password === p}
              onClick={() => {
                if (password !== p) {
                  pick(p)
                  setSent(false)
                  renew()
                }
              }}
            >
              {p ? tr('账号密码') : tr('邮箱验证码')}
            </button>
          ))}
        </div>
      )}
      {setup ? (
        <p>
          {tr(
            '首次登录或恢复账号时使用本机一次性管理码。日常登录请返回登录页使用密码或已绑定的邮箱。',
          )}
        </p>
      ) : bind ? (
        <p>
          {tr('可选。验证后可用邮箱登录或找回密码。')}
          {info.user?.role === 'admin' ? tr('此邮箱也用于接收权限申请。') : ''}
        </p>
      ) : (
        <p>
          {register
            ? tr('主页默认公开，可在「分享与接口」中设为仅自己可见。')
            : recover
              ? tr('输入已绑定的邮箱，验证后即可设置新密码。')
              : password
                ? tr('使用公开 ID 和密码登录。')
                : info.mailReady
                  ? tr('验证邮箱后即可登录 Playlog。')
                  : tr('邮箱登录尚未启用。')}
        </p>
      )}
      <form
        onSubmit={async (e) => {
          const data = values(e)
          const action = setup ? 'bootstrap' : password ? 'password' : sent ? 'verify' : 'send'
          const result = await send(
            {
              ...data,
              action,
              mode,
              noticeVersion: register && accepted ? registrationNoticeVersion : undefined,
            },
            action === 'send'
              ? tr('请查收验证码，10 分钟内有效。登录时请使用已注册的邮箱。')
              : bind
                ? tr('邮箱已验证。')
                : '',
            bind && sent,
          )
          if (action === 'send' || password) renew()
          if (result && action === 'send') {
            setSent(true)
            setWait(60)
          }
          if (result && action === 'verify' && bind) {
            setSent(false)
          }
        }}
      >
        {(register || password) && (
          <label>
            {register ? tr('公开 ID') : tr('账号 ID')}
            <input
              required
              name="id"
              autoComplete="username"
              autoCapitalize="none"
              pattern="[a-z][a-z0-9_\-]{2,29}"
              placeholder={register ? tr('3–30 位，首位为小写字母') : tr('你的公开 ID')}
              readOnly={sent}
            />
          </label>
        )}
        {password && <PasswordFields create={register} />}
        {!setup && !password && (
          <label>
            {tr('邮箱')}
            <input
              name="email"
              required
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              readOnly={sent}
              defaultValue={bind ? info.user?.email || '' : ''}
            />
          </label>
        )}
        {register && info.invite && (
          <div className="port-invite">
            <label htmlFor="signup-invite">{tr('注册码')}</label>
            <input
              id="signup-invite"
              name="invite"
              type="password"
              autoComplete="off"
              required
              readOnly={sent}
            />
            {info.inviteUrl && (
              <a href={info.inviteUrl} target="_blank" rel="noopener noreferrer">
                {tr('获取注册码')}
                <ArrowUpRight size={15} aria-hidden />
              </a>
            )}
          </div>
        )}
        {!setup && !sent && (password || info.mailReady) && (
          <Picture
            key={round}
            mode={password ? 'password-' + mode : mode}
            loaded={loaded}
            rotate={renew}
          />
        )}
        {(sent || setup) && (
          <label>
            {setup ? tr('一次性管理码') : tr('邮箱验证码')}
            <input
              name="code"
              type={setup ? 'password' : 'text'}
              autoComplete="one-time-code"
              placeholder={setup ? tr('仅在本页使用') : tr('8 位验证码')}
              required
            />
          </label>
        )}
        <button
          className="port-primary"
          disabled={
            !setup && (password ? !ready : !info.mailReady || (!sent && (!ready || wait > 0)))
          }
        >
          {setup
            ? tr('进入管理中心')
            : password
              ? register
                ? tr('注册并登录')
                : tr('登录')
              : sent
                ? label
                : wait
                  ? tr('重新发送 · ') + wait + 's'
                  : tr('发送验证码')}{' '}
          <ChevronRight size={17} />
        </button>
        {sent && (
          <button type="button" className="port-secondary" onClick={() => setSent(false)}>
            {tr('修改邮箱或重新发送')}
            {wait ? ' · ' + wait + 's' : ''}
          </button>
        )}
      </form>
      {!bind && (
        <div className="port-links">
          {register || setup || recover ? (
            <a href="#login">{tr('返回登录')}</a>
          ) : info.open ? (
            <a href="#register">{tr('注册账号')}</a>
          ) : (
            <span>{tr('注册暂未开放')}</span>
          )}
          {!setup && !register && !recover && info.mailReady && (
            <a href="#recover">{tr('忘记密码')}</a>
          )}
          {!setup && <a href="#admin">{tr('管理员入口')}</a>}
        </div>
      )}
    </Section>
  )
}
const providers = {
  steam: {
    name: 'Steam',
    about: '同步游戏库、时长、成就和在线状态。连接后可从本机补充家庭共享等库外记录。',
    id: 'SteamID',
    hint: '17 位数字或含 /profiles/ 的数字主页地址',
    idUrl: 'https://store.steampowered.com/account/',
    idLink: '查看账号明细',
    secret: 'Web API Key',
    url: 'https://steamcommunity.com/dev/apikey',
    link: '获取 Steam 密钥',
    help: '登录后复制页面上的 32 位密钥。如果还没有，先按 Steam 的提示注册。',
  },
  psn: {
    name: 'PlayStation',
    about: '同步游戏、时长、奖杯和在线状态。独立的可见奖杯组会标为「仅奖杯记录」。',
    id: 'Account ID',
    secret: 'NPSSO',
    url: 'https://ca.account.sony.com/api/v1/ssocookie',
    link: '获取 NPSSO',
    help: '在同一浏览器先登录，再打开授权页。可以整段复制返回的 JSON。NPSSO 仅用于换取授权，请勿分享。',
  },
  xbox: {
    name: 'Xbox',
    about: '同步游戏、成就、玩家分数和在线状态。',
    id: 'XUID',
    secret: 'OpenXBL API Key',
    url: 'https://xbl.io/dashboard',
    link: '打开 OpenXBL',
    help: '确认第三方服务的权限后，用 Microsoft 账号登录，复制 Dashboard 中的个人 API Key。',
  },
  epic: {
    name: 'Epic Games',
    about: '同步 egdata 已收录的公开成就。连接后可从本机导入 Epic 启动器中的游戏。',
    id: 'Epic 账号 ID',
    hint: '32 位账号 ID 或 Epic 商店个人档案链接',
    idUrl: 'https://www.epicgames.com/account/personal',
    idLink: '查看 Epic 账号',
    secret: 'egdata API Key',
    url: 'https://devs.egdata.app/',
    link: '打开 egdata',
    help: '将 Epic 成就档案设为公开。在 egdata 创建有 profiles:read 权限的项目密钥，复制 API Key。',
  },
  switch: {
    name: 'Nintendo Switch',
    about: '游玩历史和在线状态可以单独连接。',
    id: 'nxapi 状态链接',
    hint: '公开状态链接或 16 位标识',
    idUrl: 'https://github.com/samuelthomas2774/nxapi',
    idLink: '查看 nxapi 配置',
    help: '复制 nxapi 的公开状态链接。没有链接时，可以只接入游玩历史。',
  },
  douban: {
    name: '豆瓣',
    about: '同步公开的影视记录，无需密码或 Cookie。',
    id: '豆瓣主页',
    hint: '主页链接或豆瓣 ID',
    idUrl: 'https://www.douban.com/mine/',
    idLink: '打开我的豆瓣',
    help: '登录后打开自己的个人主页，复制浏览器地址栏里包含 /people/ 的链接。',
  },
}
function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="port-go" href={href} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight size={15} />
    </a>
  )
}
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="port-step">
      <h3>
        <b>{n}</b>
        {title}
      </h3>
      {children}
    </div>
  )
}
const deviceLabel = { off: '未连接', personal: '已配置', shared: '共用密钥' }
function DevicePanel({ device, info, send }: { device: Device; info: AccountInfo; send: Send }) {
  const tr = useT()

  const [secret, setSecret] = useState('')
  const [notice, setNotice] = useState('')
  const state = info.devices[device]
  const example = device === 'Mac' ? 'Safari' : tr('音乐')
  const endpoint = location.origin + '/v1/events/' + info.user!.id
  async function run(operation: 'generate' | 'check' | 'disconnect') {
    if (
      operation !== 'check' &&
      state !== 'off' &&
      !confirm(
        (operation === 'generate' ? tr('更换') : tr('停用')) +
          device +
          tr(' 的上报密钥？该设备上的旧密钥会失效，另一台设备不受影响。'),
      )
    )
      return
    setNotice('')
    const res = await send({ action: 'shortcut', device, operation }, '', operation !== 'check')
    if (!res) return
    if (operation === 'check') {
      setNotice(
        res.at
          ? tr('已收到 ') + device + tr(' 上报 · ') + new Date(res.at).toLocaleString(tr.locale)
          : tr('最新状态中没有这台设备的上报。请在设备上运行快捷指令后再检查。'),
      )
    } else {
      setSecret(res.token || '')
      if (operation === 'disconnect') setNotice(tr('已断开 ') + device + (tr.en ? '.' : '。'))
    }
  }
  return (
    <Section title={device + tr(' 快捷指令')}>
      <p>
        {tr('游戏离线时，')}
        {info.user!.published ? tr('公开') : tr('私密')}
        {tr('主页会显示最近打开的应用。两台设备只保留最新一条，最多 6 小时。')}
      </p>
      {state === 'shared' && (
        <p>
          {tr('当前沿用两台设备共用的个人密钥。改用专用密钥后，只需更新')} {device}{' '}
          {tr('上的快捷指令。')}
        </p>
      )}
      <Step n={1} title={tr('添加快捷指令')}>
        {shortcutUrl ? <><Go href={shortcutUrl}>
          {tr('打开 iCloud 模板')}
        </Go>
        <p>
          {tr('在')} {device} {tr('上添加模板，点「…」编辑。')}
          {device === 'Mac'
            ? tr('将 JSON 里的 device 从 iPhone 改成 Mac。')
            : tr('保留 device 为 iPhone。')}
          {tr('app 和 at 已经填好。')}
        </p></> : <p>{tr.en ? 'Create a POST request in Shortcuts with a JSON body. Set device to ' : '新建快捷指令，使用 POST 方法和 JSON 请求体。device 填 '}{device}{tr.en ? ', app to the app name and at to the ISO 8601 timestamp.' : '，app 填应用名称，at 填 ISO 8601 格式的打开时间。'}</p>}
      </Step>
      <Step n={2} title={tr('替换网址和授权')}>
        <p>{tr('在「获取 URL 内容」中，用下面的个人地址替换 URL。')}</p>
        <Snippet value={endpoint} />
        <p>
          {tr(
            '将含 Bearer 的整行密钥粘贴到「标头」的 Authorization 栏。密钥只显示一次，请勿分享。',
          )}
        </p>
        {secret ? (
          <div className="port-key">
            <Snippet value={'Bearer ' + secret} />
            <button className="port-secondary" onClick={() => setSecret('')}>
              {tr('隐藏密钥')}
            </button>
          </div>
        ) : (
          <div className="port-row">
            <button className="port-primary" onClick={() => run('generate')}>
              <KeyRound size={16} />
              {state === 'off'
                ? tr('生成 ') + device + tr(' 密钥')
                : state === 'shared'
                  ? tr('改用专用密钥')
                  : tr('更换密钥')}
            </button>
            {state !== 'off' && (
              <button className="danger" onClick={() => run('disconnect')}>
                {tr('断开连接')}
              </button>
            )}
          </div>
        )}
      </Step>
      <Step n={3} title={tr('选择要追踪的 App')}>
        <p>
          {tr(
            '在「快捷指令 → 自动化」新建 App 自动化，只选愿意展示的应用。选择「打开时」和「立即运行」，运行刚添加的指令。打开一次所选 App，再回来检查。',
          )}
        </p>
        <button className="port-secondary" onClick={() => run('check')}>
          <RefreshCw size={16} />
          {tr('检查上报')}
        </button>
      </Step>
      <details className="port-extra">
        <summary>{tr('不用模板，手动配置')}</summary>
        <p>
          {tr(
            '获取当前 App 名称与当前日期，将日期格式设为 ISO 8601，含秒和时区。「获取 URL 内容」选 POST，按上方填写 URL 和标头。请求体选 JSON，app 和 at 分别使用名称和日期变量。',
          )}
        </p>
        <Snippet value={JSON.stringify({ device, app: example, at: tr('格式化后的日期') })} />
      </details>
      {notice && <p role="status">{notice}</p>}
    </Section>
  )
}
function Connections({ info, send }: { info: AccountInfo; send: Send }) {
  const tr = useT()

  const [source, setSource] = useState<Source | Device | 'music'>('steam')
  const panels = useRef<HTMLDivElement>(null)
  function select(next: Source | Device | 'music') {
    setSource(next)
    if (window.matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() =>
        panels.current?.lastElementChild?.scrollIntoView({
          block: 'start',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        }),
      )
    }
  }
  return (
    <div className="port-grid" ref={panels}>
      <Section title={tr('我的平台')}>
        <div className="port-sources">
          {info.connections.map((c) => (
            <button
              key={c.source}
              onClick={() => select(c.source)}
              aria-pressed={source === c.source}
            >
              {c.source === 'douban' ? <SiDouban /> : <PlatformIcon platform={c.source} />}
              <strong>{tr(providers[c.source].name)}</strong>
              <small>{c.configured ? tr('已连接') : tr('未连接')}</small>
            </button>
          ))}

          <button onClick={() => select('music')} aria-pressed={source === 'music'}>
            <Music2 />
            <strong>Apple Music</strong>
            <small>{tr('本机导入')}</small>
          </button>
          {(['iPhone', 'Mac'] as const).map((device) => (
            <button key={device} onClick={() => select(device)} aria-pressed={source === device}>
              {device === 'Mac' ? <Laptop /> : <Smartphone />}
              <strong>{device}</strong>
              <small>{tr(deviceLabel[info.devices[device]])}</small>
            </button>
          ))}
        </div>
      </Section>
      {source === 'music' ? (
        <Section title="Apple Music">
          <LocalImport source={source} uid={info.user!.id} published={!!info.user!.published} />
        </Section>
      ) : source === 'iPhone' || source === 'Mac' ? (
        <DevicePanel key={source} device={source} info={info} send={send} />
      ) : (
        <ProviderPanel key={source} source={source} info={info} send={send} />
      )}
    </div>
  )
}
const reasons: Record<AwardIssue, string> = {
  empty: '成就列表为空',
  unavailable: '平台未返回统计',
  restricted: '访问受限',
  auth: '授权失效',
  limited: '请求限流',
  temporary: '网络或服务异常',
}
function ScanPanel({
  source,
  uid,
  connection,
}: {
  source: Source
  uid: string
  connection: ConnectionInfo
}) {
  const tr = useT()

  const [data, setData] = useState<AwardReport>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const scan = useRef({ serial: 0 })
  const load = useCallback(
    async (manual = false) => {
      const request = ++scan.current.serial
      setBusy(true)
      try {
        const response = await call({
          uid,
          source,
          action: 'connection',
          operation: manual ? 'repair-achievements' : 'achievement-status',
        })
        if (scan.current.serial === request) {
          setData(response.report)
          setMessage('')
        }
      } catch (e) {
        if (scan.current.serial === request)
          setMessage(e instanceof Error ? e.message : '暂时无法读取同步进度。')
      } finally {
        if (scan.current.serial === request) setBusy(false)
      }
    },
    [source, uid],
  )
  useEffect(() => {
    const pending = scan.current
    const timer = setTimeout(() => void load(), 0)
    return () => {
      clearTimeout(timer)
      pending.serial++
    }
  }, [load, connection])
  useEffect(() => {
    if (!data?.active) return
    const timer = window.setInterval(() => {
      if (!document.hidden && !busy) void load()
    }, 30000)
    return () => window.clearInterval(timer)
  }, [data, load, busy])
  const archive = data?.phase === 'archive'
  const status = !data
    ? tr('读取中')
    : data.active
      ? data.problem
        ? tr('等待重试')
        : archive
          ? tr('核对奖杯档案')
          : data.phase === 'history'
            ? tr('读取游戏库')
            : tr('补全中')
      : data.problem
        ? tr('本轮未完成')
        : !data.updated
          ? tr('待检查')
          : data.checked < data.total
            ? tr('有待查游戏')
            : tr('已检查')
  const at = (n: number) =>
    new Date(n).toLocaleString(tr.locale, {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  return (
    <div className="port-scan">
      <div className="port-scan-top">
        <strong>
          <Trophy size={17} />
          {source === 'psn' ? tr('奖杯') : tr('成就')}
          {tr('同步')}
        </strong>
        <span role="status">{!data && message ? tr('读取失败') : status}</span>
      </div>
      {data && (
        <>
          <Progress
            percent={data.total ? Math.floor((data.checked / data.total) * 100) : 0}
            wave
            animated={data.active}
            tone="mint"
            size="small"
            showInfo={false}
            aria-label={tr('游戏核查进度')}
          />
          <div className="port-scan-numbers">
            <span>
              {tr('已查')}{' '}
              <b>
                {data.checked} / {data.total}
              </b>{' '}
              {tr('款')}
            </span>
            <span>
              {tr('有完整进度')} <b>{data.covered}</b> {tr('款')}
            </span>
          </div>
          {data.extra > 0 && (
            <p>
              {tr('另有')} {data.extra} {tr('组「仅奖杯记录」，未计入时长。')}
            </p>
          )}
          {Object.keys(data.issues).length > 0 && (
            <details>
              <summary>{tr('查看未获取或更新失败的原因')}</summary>
              {Object.entries(data.issues).map(([key, count]) => (
                <div key={key}>
                  {tr(reasons[key as AwardIssue])} · {count} {tr('款')}
                </div>
              ))}
              <small>{tr('更新失败时保留上次记录。平台未返回数据的游戏可能没有成就。')}</small>
            </details>
          )}
          {data.problem && (
            <p>
              {tr(reasons[data.problem])}
              {tr.en ? '. ' : '。'}
              {data.problem === 'auth' || data.problem === 'restricted'
                ? tr('请检查登录授权和资料可见范围。')
                : tr('已保留上次成功获取的数据。')}
            </p>
          )}
          {data.active && (
            <p>
              {tr('关掉网页后仍会继续。')}
              {data.due ? tr('下一批最早在 ') + at(data.due) + tr(' 开始。') : ''}
            </p>
          )}
        </>
      )}
      <div className="port-scan-footer">
        <small>{data?.updated ? tr('上次检查 ') + at(data.updated) : tr('按游戏分批核查')}</small>
        <button
          className="port-secondary"
          type="button"
          disabled={busy}
          onClick={() => void load(!!data && !data.active)}
        >
          <RefreshCw size={14} />
          {!data || data.active
            ? tr('刷新进度')
            : tr('补全') + (source === 'psn' ? tr('奖杯') : tr('成就'))}
        </button>
      </div>
      {message && <p role="alert">{tr(message)}</p>}
    </div>
  )
}

function ProviderPanel({ source, info, send }: { source: Source; info: AccountInfo; send: Send }) {
  const tr = useT()

  const [psnMethod, setPsnMethod] = useState('npsso')
  const [nintendo, authorize] = useState('')
  const item = info.connections.find((v) => v.source === source)!
  const p = providers[source]
  const name = tr(p.name)
  const [history, showHistory] = useState(true)
  const optionalId = source === 'xbox' || source === 'psn'
  const run = (operation: string, extra = {}) =>
    send(
      { ...extra, action: 'connection', source, operation },
      operation === 'disconnect'
        ? tr('已断开此平台。')
        : operation === 'start-history'
          ? ''
          : operation === 'refresh-history'
            ? tr('历史记录已刷新。')
            : operation === 'test'
              ? tr('连接验证通过。')
              : tr('已保存，访问主页即可按需同步。'),
      operation !== 'start-history',
    )
  return (
    <Section title={name}>
      <p>
        {tr(p.about)} {tr('保存后显示在')}
        {info.user?.published ? tr('公开') : tr('私密')}
        {tr('主页。')}
      </p>
      {item.configured && (source === 'steam' || source === 'epic') && (
        <LocalImport source={source} uid={info.user!.id} published={!!info.user!.published} />
      )}
      {item.configured && (source === 'steam' || source === 'psn' || source === 'xbox') && (
        <ScanPanel uid={info.user!.id} connection={item} source={source} />
      )}
      {source === 'switch' && (
        <div className="port-method" role="group" aria-label={tr('Switch 连接内容')}>
          <button aria-pressed={history} onClick={() => showHistory(true)}>
            {tr('游玩历史')}
            {item.historyConnected ? ' ✓' : ''}
          </button>
          <button aria-pressed={!history} onClick={() => showHistory(false)}>
            {tr('在线状态')}
            {item.online ? ' ✓' : ''}
          </button>
        </div>
      )}
      {source === 'switch' && history ? (
        <>
          <Step n={1} title={tr('登录 Nintendo Account')}>
            <p>{tr('在打开的 Nintendo 页面选择账号。请在 10 分钟内完成。')}</p>
            <button
              className="port-secondary"
              onClick={async () => {
                const tab = window.open('about:blank', '_blank')
                if (tab) tab.opener = null
                const res = await run('start-history')
                if (res?.url) {
                  authorize(res.url)
                  if (tab) tab.location.replace(res.url)
                } else tab?.close()
              }}
            >
              {nintendo ? tr('重新获取登录链接') : tr('打开 Nintendo 登录页')}{' '}
              <ArrowUpRight size={15} />
            </button>
            {nintendo && <Go href={nintendo}>{tr('再次打开')}</Go>}
          </Step>
          <form
            onSubmit={async (e) => {
              const data = values(e)
              await run('save-history', data)
              authorize('')
            }}
          >
            <Step n={2} title={tr('复制「选择此人」的链接')}>
              <p>{tr('右键或长按「选择此人」，复制链接地址，粘贴到这里。链接只能使用一次。')}</p>
              <input
                aria-label={tr('Nintendo 授权链接')}
                autoComplete="off"
                type="password"
                required
                name="secret"
                placeholder={tr('粘贴完整链接')}
                disabled={!nintendo}
              />
            </Step>
            <button className="port-primary" disabled={!nintendo}>
              {tr('连接游玩历史')}
            </button>
          </form>
        </>
      ) : (
        <form
          key={source}
          autoComplete="off"
          onSubmit={async (e) => {
            const form = e.currentTarget
            const data = values(e)
            if (source === 'psn') data.psnMethod = psnMethod
            if (await run('save', data)) {
              form.reset()
              setPsnMethod('npsso')
            }
          }}
        >
          {'idUrl' in p && (
            <Step n={1} title={tr('填写') + tr(p.id)}>
              <Go href={p.idUrl}>{tr(p.idLink)}</Go>
              <p>
                {source === 'steam'
                  ? tr('复制账号名称下方的 17 位 SteamID。')
                  : source === 'epic'
                    ? tr('复制账号 ID，也可以直接用商店个人档案链接。')
                    : tr(p.help)}
              </p>
              <input
                name="id"
                aria-label={tr(p.id)}
                required
                autoComplete="off"
                spellCheck={false}
                placeholder={tr(p.hint)}
              />
            </Step>
          )}
          {'secret' in p && (
            <Step
              n={optionalId ? 1 : 2}
              title={
                psnMethod === 'refresh'
                  ? tr('填写 Refresh Token')
                  : tr('获取并粘贴 ') + tr(p.secret)
              }
            >
              {psnMethod === 'npsso' && (
                <>
                  {source === 'psn' && (
                    <Go href="https://www.playstation.com/">{tr('登录 PlayStation')}</Go>
                  )}
                  <Go href={p.url}>{tr(p.link)}</Go>
                  <p>{tr(p.help)}</p>
                </>
              )}
              <input
                key={psnMethod}
                type="password"
                required
                name="secret"
                aria-label={psnMethod === 'refresh' ? 'Refresh Token' : tr(p.secret)}
                autoComplete="new-password"
                placeholder={
                  source === 'psn' && psnMethod === 'npsso'
                    ? tr('粘贴完整 JSON 或 64 位 NPSSO')
                    : tr('粘贴 ') + (psnMethod === 'refresh' ? 'Refresh Token' : tr(p.secret))
                }
              />
            </Step>
          )}
          {optionalId && (
            <details className="port-extra">
              <summary>{tr('高级选项 · 默认连接本人')}</summary>
              {source === 'psn' && (
                <PortalSelect
                  label={tr('授权方式')}
                  value={psnMethod}
                  onChange={setPsnMethod}
                  options={[
                    { key: 'npsso', label: 'NPSSO' },
                    { key: 'refresh', label: 'Refresh Token' },
                  ]}
                />
              )}
              <label>
                {tr(p.id)}
                {tr('（可选）')}
                <input
                  name="id"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder={tr('留空使用本人账号')}
                />
              </label>
            </details>
          )}
          <button className="port-primary">
            {item.configured && (source !== 'switch' || item.online)
              ? tr('验证并更新')
              : tr('连接') + (source === 'switch' ? tr('在线状态') : name)}
          </button>
        </form>
      )}
      {item.configured && (
        <div className="port-manage">
          <div className="port-row">
            <button className="port-secondary" type="button" onClick={() => run('test')}>
              {tr('测试连接')}
            </button>
            {(source !== 'switch' || item.historyConnected) && (
              <button
                className="port-secondary"
                type="button"
                onClick={() => run('refresh-history')}
              >
                <RefreshCw size={15} />
                {tr('刷新')}
                {source === 'douban' ? tr('一页影视') : tr('游戏')}
                {tr('历史')}
              </button>
            )}
          </div>
          <div className="port-row">
            {source === 'switch' && item.historyConnected && (
              <button
                className="danger"
                onClick={() => {
                  if (confirm(tr('停止同步 Nintendo Store 游玩历史？'))) void run('remove-history')
                }}
              >
                {tr('断开历史')}
              </button>
            )}
            <button
              className="danger"
              type="button"
              onClick={() => {
                if (confirm(tr('断开 ') + name + tr(' 后将停止同步，原授权需要重新填写。')))
                  void run('disconnect')
              }}
            >
              {source === 'switch' ? tr('全部断开') : tr('断开连接')}
            </button>
          </div>
        </div>
      )}
    </Section>
  )
}

function Snippet({ value }: { value: string }) {
  const tr = useT()

  const [done, set] = useState(false)
  return (
    <div className="port-code">
      <code>{value}</code>
      <button
        title={tr('复制')}
        aria-label={tr('复制')}
        onClick={() =>
          navigator.clipboard
            .writeText(value)
            .then(() => set(true))
            .catch(() => set(false))
        }
      >
        {done ? <Check size={17} /> : <Copy size={17} />}
      </button>
    </div>
  )
}
function Share({ user, send }: { user: User; send: Send }) {
  const tr = useT()

  const base = location.origin
  const link = base + '/u/' + user.id
  return (
    <div className="port-grid equal">
      <Section title={tr('分享我的 Playlog')}>
        <p>
          {user.published
            ? tr('当前公开，访客可以查看你的主页。')
            : tr('当前仅自己可见。已暂停公开 API 和嵌入，原有授权保留。')}
        </p>
        <button
          className={user.published ? 'port-secondary' : 'port-primary'}
          onClick={() => {
            if (!user.published && !confirm(tr('公开主页和已申请通过的接口？'))) return
            void send(
              { action: 'visibility', published: !user.published },
              user.published ? tr('主页已设为仅自己可见。') : tr('主页已公开。'),
            )
          }}
        >
          {user.published ? tr('设为仅自己可见') : tr('公开我的主页')}
        </button>
        <Snippet value={link} />
      </Section>
      {(['api', 'embed'] as const).map((f) => (
        <Section key={f} title={f === 'api' ? tr('实时状态 API') : tr('网页嵌入')}>
          <p>
            {f === 'api'
              ? tr('返回游戏与设备状态，在线状态缓存 2 分钟。可另加 /games 或 /other。')
              : tr('将状态条放到博客或网站，点击可进入你的主页。')}
          </p>
          {user[f] === 'on' ? (
            <Snippet
              value={
                f === 'api'
                  ? base + '/api/u/' + user.id + '/status'
                  : '<iframe src="' +
                    base +
                    '/embed/' +
                    user.id +
                    '" title="Playlog" width="100%" height="68" style="border:0"></iframe>'
              }
            />
          ) : (
            <button
              disabled={user[f] === 'pending'}
              className="port-secondary"
              onClick={() =>
                send({ action: 'apply', feature: f }, tr('已邮件通知管理员，等待审核。'))
              }
            >
              <Mail size={16} />
              {user[f] === 'pending' ? tr('等待审核') : tr('申请权限')}
            </button>
          )}
        </Section>
      ))}
    </div>
  )
}
function AnalyticsPanel({ setting, send }: { setting: AnalyticsSetting; send: Send }) {
  const tr = useT()

  const [code, edit] = useState(setting.code)
  const [enabled, toggle] = useState(setting.enabled)
  let counter,
    problem = ''
  try {
    if (code.trim() || enabled) counter = pageCounter(code)
  } catch (e) {
    problem = e instanceof Error ? e.message : tr('请检查统计代码。')
  }
  return (
    <Section title={tr('网站访问统计')}>
      <p>
        {setting.enabled ? tr('已开启，统计公开页面的访问量。') : tr('当前未开启访问统计。')}
        {tr('支持 Umami（云端或自托管）和带 data-domain 的 Plausible 基础代码。')}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (problem) return
          await send(
            { action: 'analytics', enabled, code: code.trim() },
            enabled
              ? tr('已开启网站统计，新打开的公开页面将开始上报。')
              : tr('已保存，网站统计已关闭。'),
          )
        }}
      >
        <label>
          {tr('统计代码')}
          <textarea
            name="analytics"
            spellCheck={false}
            autoComplete="off"
            rows={4}
            maxLength={2048}
            placeholder={tr(
              '<script defer src="https://cloud.umami.is/script.js" data-website-id="你的网站 ID"></script>',
            )}
            value={code}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <small>
          {tr(
            '在统计服务里复制网站的跟踪代码。只读取公开标识和上报地址，请勿粘贴 API 密钥。关闭后清空并保存即可移除。',
          )}
        </small>
        {counter && (
          <div className="port-analytics">
            <strong>
              {counter.provider} · {counter.site}
            </strong>
            <span>{counter.endpoint}</span>
          </div>
        )}
        {problem && <p role="alert">{tr(problem)}</p>}
        <Checkbox
          className="port-check"
          options={[{ value: 'enabled', label: tr('开启访问统计') }]}
          value={enabled ? ['enabled'] : []}
          onChange={(values) => toggle(values.includes('enabled'))}
        />
        <small>
          {tr(
            '仅统计公开页面及栏目切换。玩家主页合并计数，省略账号 ID 和查询参数。登录、设置和私密主页不参与统计。',
          )}
        </small>
        <button className="port-primary" disabled={!!problem}>
          {tr('保存统计设置')}
        </button>
      </form>
    </Section>
  )
}
function Admin({ info, send, upload }: { info: AccountInfo; send: Send; upload: string }) {
  const tr = useT()

  const config = info.admin!
  const smtp = config.smtp
  const [port, setPort] = useState(String(smtp?.port || 465))
  const [method, setMethod] = useState<string>(info.method)
  const [policy, setPolicy] = useState({
    open: info.open,
    invite: info.invite,
    reusable: config.reusable,
    append: true,
    clearFile: false,
  })
  const check = (key: keyof typeof policy, label: string) => (
    <Checkbox
      className="port-check"
      options={[{ value: key, label }]}
      value={policy[key] ? [key] : []}
      onChange={(values) => setPolicy({ ...policy, [key]: values.includes(key) })}
    />
  )
  return (
    <div className="port-grid equal">
      <Section title={tr('注册设置')}>
        <p>{info.open ? tr('当前允许新用户注册。') : tr('当前已关闭注册，已有用户仍可登录。')}</p>
        <form
          onSubmit={async (e) => {
            const form = e.currentTarget
            const data = values(e)
            if (
              await send(
                {
                  action: 'policy',
                  method,
                  ...policy,
                  inviteKey: data.key,
                  inviteUrl: data.inviteUrl,
                  inviteFile: data.inviteFile,
                },
                tr('注册策略已保存。'),
              )
            ) {
              const key = form.elements.namedItem('key') as HTMLTextAreaElement
              const file = form.elements.namedItem('inviteFile') as HTMLInputElement
              key.value = ''
              file.value = ''
              setPolicy((current) => ({ ...current, clearFile: false }))
            }
          }}
        >
          {check('open', tr('开放注册'))}
          <PortalSelect
            label={tr('普通用户注册方式')}
            value={method}
            onChange={setMethod}
            options={[
              { key: 'password', label: tr('仅账号密码') },
              { key: 'email', label: tr('仅邮箱验证码') },
              { key: 'both', label: tr('两种都允许') },
            ]}
          />
          <p>
            {tr('只影响新用户注册。账号密码注册无需邮箱或 SMTP，已有用户可继续使用原登录方式。')}
          </p>
          {check('invite', tr('注册时需要注册码'))}
          {policy.invite && (
            <label>
              {tr('获取注册码链接（可选）')}
              <input
                name="inviteUrl"
                type="url"
                defaultValue={config.inviteUrl || ''}
                maxLength={2048}
                placeholder="https://example.com/invite"
                autoComplete="off"
              />
              <small>{tr('将公开显示在注册码输入框右侧。填写 HTTPS 网址，留空隐藏。')}</small>
            </label>
          )}
          {check('reusable', tr('允许重复使用注册码'))}
          <label>
            {tr('手动注册码 · 最多 200 个，每行一个')}
            <textarea
              name="key"
              autoComplete="off"
              spellCheck={false}
              rows={4}
              placeholder={tr('每个至少 6 个字符，留空保留原有注册码')}
            />
          </label>
          {config.keyCount > 0 && (
            <>
              <p>
                {tr('已配置')} {config.keyCount} {tr('个，使用过')} {config.usedCount}{' '}
                {tr('个。保存后不会显示原文。')}
              </p>
              {check('append', tr('追加新码，取消勾选则替换'))}
            </>
          )}
          <label>
            {tr('批量导入注册码 · TXT')}
            <input
              name="inviteFile"
              type="file"
              accept=".txt,text/plain"
              disabled={policy.clearFile}
            />
          </label>
          <p>
            {tr(
              'UTF-8 文本，每行一个，最多 30 万个、4 MB。保存时自动去重并替换之前的文件，手动填写的码单独保留。',
            )}
          </p>
          {config.fileCount > 0 && (
            <>
              <strong>
                {tr('已导入注册码')} · {config.fileCount.toLocaleString(tr.locale)}
              </strong>
              {check('clearFile', tr('保存时移除已导入的文件'))}
            </>
          )}
          <p>{tr('关闭重复使用后，每个码只能注册一个账号。已使用的码会失效。')}</p>
          <button className="port-primary">{upload || tr('保存注册设置')}</button>
        </form>
      </Section>
      <Section title={tr('SMTP 发件服务')}>
        <p>{tr('可选。用于邮箱登录、注册和权限通知。未配置时仍可在「用户管理」中审核申请。')}</p>
        <details className="port-zoho">
          <summary>{tr('Zoho Mail 怎么填？')}</summary>
          <p>
            {tr('在')}{' '}
            <a href="https://mail.zoho.com/zm/" target="_blank" rel="noreferrer">
              Zoho Mail
            </a>{' '}
            {tr(
              '的服务器配置详情中核对数据中心。美区付费组织用 smtppro.zoho.com，个人或免费组织用 smtp.zoho.com。可选 465 或 587。',
            )}
          </p>
          <p>
            {tr('用户名填完整邮箱。首次调试时，发件地址也填该邮箱，其他地址须是已授权的发件别名。')}
          </p>
          <p>
            {tr('进入')}{' '}
            <a href="https://accounts.zoho.com/" target="_blank" rel="noreferrer">
              {tr('Zoho 账号')}
            </a>{' '}
            {tr(
              '的「安全」→「应用专用密码」，为 Playlog 生成一个密码，粘贴到 SMTP 授权码。修改服务器、用户名或端口后需要重新填写授权码。',
            )}
          </p>
        </details>
        <form
          onSubmit={async (e) => {
            const form = e.currentTarget
            const data = { ...values(e), port }
            if ((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'test') {
              await send(
                { ...data, action: 'test-smtp' },
                tr(
                  '连接、登录及发件地址初步检查通过。未发信、未保存。请保存 SMTP 后验证收件邮箱。',
                ),
                false,
              )
              return
            }
            if (
              await send({ ...data, action: 'smtp' }, tr('已保存发件设置，请用下方邮箱验证收信。'))
            )
              (form.elements.namedItem('password') as HTMLInputElement).value = ''
          }}
        >
          <label>
            {tr('SMTP 服务器')}
            <input name="host" required defaultValue={smtp?.host} placeholder="smtp.example.com" />
          </label>
          <PortalSelect
            label={tr('端口')}
            value={port}
            onChange={setPort}
            options={[
              { key: '465', label: '465 · TLS' },
              { key: '587', label: '587 · STARTTLS' },
            ]}
          />
          <label>
            {tr('发件地址')}
            <input type="email" name="from" required defaultValue={smtp?.from} />
          </label>
          <label>
            {tr('SMTP 用户名')}
            <input name="username" required defaultValue={smtp?.username} autoComplete="off" />
          </label>
          <label>
            {tr('SMTP 授权码')}
            <input
              type="password"
              required={!smtp}
              name="password"
              autoComplete="new-password"
              placeholder={smtp ? tr('已加密保存，留空不更改') : tr('输入 SMTP 授权码')}
            />
          </label>
          <div className="port-row">
            <button className="port-primary" type="submit">
              {tr('保存 SMTP')}
            </button>
            <button type="submit" value="test" className="port-secondary">
              {tr('测试连接')}
            </button>
          </div>
          <small>{tr('测试使用当前表单，不保存设置，也不会发送邮件。')}</small>
        </form>
      </Section>
      <AnalyticsPanel
        key={JSON.stringify(config.analytics)}
        setting={config.analytics}
        send={send}
      />
      {info.mailReady && <AccessForm mode="bind" send={send} info={info} />}
    </div>
  )
}
function Users({ info, send, go }: { info: AccountInfo; send: Send; go: (n: number) => void }) {
  const tr = useT()

  const { counts, list, offset } = info.admin!
  const change = (u: User, feature: string, enabled: boolean) => {
    if (
      feature === 'disabled' &&
      !confirm(enabled ? tr('停用此账号并注销所有会话？') : tr('恢复此账号？'))
    )
      return
    void send({ action: 'manage', id: u.id, feature, enabled }, tr('用户权限已更新。'))
  }
  return (
    <Section title={tr('全部用户 · ') + counts.total + tr(' 人')}>
      <p>
        {counts.pending
          ? tr('有 ') + counts.pending + tr(' 名用户等待审核，已排在最前面。')
          : tr('目前没有待审核的申请。')}
      </p>
      {list.map((u) => (
        <div className="port-member" key={u.id}>
          <div>
            <a href={'/u/' + u.id}>{u.id} ↗</a>　
            {u.role === 'admin' ? tr('管理员') : u.disabled ? tr('已停用') : tr('普通用户')}
            <p>{u.email || tr('未绑定邮箱')}</p>
            <small>
              {tr('注册于')} {new Date(u.created).toLocaleDateString(tr.locale)} ·{' '}
              {u.last_login
                ? tr('上次登录 ') + new Date(u.last_login).toLocaleString(tr.locale)
                : tr('尚未登录')}
            </small>
          </div>
          {u.role !== 'admin' && (
            <div className="port-row">
              {(['api', 'embed'] as const).map((f) => (
                <div key={f}>
                  <button
                    className={u[f] === 'pending' ? 'port-primary' : 'port-secondary'}
                    onClick={() => change(u, f, u[f] !== 'on')}
                  >
                    {u[f] === 'on' ? tr('关闭') : u[f] === 'pending' ? tr('批准') : tr('开启')}
                    {f === 'api' ? ' API' : tr('嵌入')}
                  </button>
                  {u[f] === 'pending' && (
                    <button className="danger" onClick={() => change(u, f, false)}>
                      {tr('拒绝')}
                    </button>
                  )}
                </div>
              ))}
              <button className="danger" onClick={() => change(u, 'disabled', !u.disabled)}>
                {u.disabled ? tr('恢复') : tr('停用')}
              </button>
            </div>
          )}
        </div>
      ))}
      <div className="port-row">
        {offset > 0 && (
          <button className="port-secondary" onClick={() => go(offset - 40)}>
            {tr('上一页')}
          </button>
        )}
        {offset + 40 < counts.total && (
          <button className="port-secondary" onClick={() => go(offset + 40)}>
            {tr('下一页')}
          </button>
        )}
      </div>
    </Section>
  )
}
