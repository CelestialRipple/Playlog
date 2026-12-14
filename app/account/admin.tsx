import type { AccountInfo, Send } from './types'
import { useT } from '../language'
import { useState } from 'react'
import { Checkbox } from 'animal-island-ui'
import { Section, PortalSelect } from './fields'
import { values } from './client'
import { AnalyticsPanel } from './analytics'
import { AccessForm } from './access'

export function Admin({ info, send, upload }: { info: AccountInfo; send: Send; upload: string }) {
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
          method="post"
          action="/api/account"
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
          method="post"
          action="/api/account"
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
