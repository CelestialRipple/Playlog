import type { AccountInfo, Send } from './types'
import { useT } from '../language'
import { useState, useCallback, useEffect } from 'react'
import { RegistrationNotice, NoticeContent } from './notice'
import { Section } from './fields'
import { ShieldCheck, Leaf, KeyRound, Mail, ArrowUpRight, ChevronRight } from 'lucide-react'
import { values } from './client'
import { registrationNoticeVersion } from '../../lib/registration'
import { PasswordFields, Picture } from './security'

export function AccessForm({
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
        method="post"
        action="/api/account"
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
