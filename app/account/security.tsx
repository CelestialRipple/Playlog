import { useT } from '../language'
import { useState, useEffect } from 'react'
import { call, values } from './client'
import Image from 'next/image'
import { RefreshCw } from 'lucide-react'
import type { User, Send } from './types'
import { Section } from './fields'

export function Picture({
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

export function Security({ user, send, reset }: { user: User; send: Send; reset?: boolean }) {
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
          method="post"
          action="/api/account"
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

export function PasswordFields({ create }: { create: boolean }) {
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
