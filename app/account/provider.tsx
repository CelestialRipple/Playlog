import { optionalAccountId, supportsImport, supportsScan, type Source } from '../../lib/types'
import type { AccountInfo, Send } from './types'
import { useT } from '../language'
import { useState } from 'react'
import { providers } from './platforms'
import { Section, Step, Go, PortalSelect } from './fields'
import LocalImport from '../local-import'
import { ScanPanel } from './achievements'
import { ArrowUpRight, RefreshCw } from 'lucide-react'
import { values } from './client'

export function ProviderPanel({
  source,
  info,
  send,
}: {
  source: Source
  info: AccountInfo
  send: Send
}) {
  const tr = useT()

  const [psnMethod, setPsnMethod] = useState('npsso')
  const [nintendo, authorize] = useState('')
  const item = info.connections.find((v) => v.source === source)!
  const p = providers[source]
  const name = tr(p.name)
  const [history, showHistory] = useState(true)
  const optionalId = optionalAccountId(source)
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
      {item.configured && supportsImport(source) && (
        <LocalImport source={source} uid={info.user!.id} published={!!info.user!.published} />
      )}
      {item.configured && supportsScan(source) && (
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
            method="post"
            action="/api/account"
            onSubmit={async (e) => {
              const data = values(e)
              e.currentTarget.reset()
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
          method="post"
          action="/api/account"
          key={source}
          autoComplete="off"
          onSubmit={async (e) => {
            const form = e.currentTarget
            const data = values(e)
            const credential = form.elements.namedItem('secret')
            if (credential instanceof HTMLInputElement) credential.value = ''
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
                autoComplete="off"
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
