import { useT } from '../language'
import Link from 'next/link'
import { useRef, useState } from 'react'
import type { ConnectionInfo } from '../../lib/types'

export default function NintendoLogin({
  connected,
  imported,
  count,
  update,
}: {
  connected: boolean
  imported: boolean
  count?: number
  update: (d: ConnectionInfo[]) => void
}) {
  const tr = useT()

  const ref = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  async function send(
    action:
      | 'start-history'
      | 'save-history'
      | 'remove-history'
      | 'import-history'
      | 'refresh-history',
    history?: unknown,
  ) {
    if (busy) return
    if (
      action === 'remove-history' &&
      !window.confirm(
        tr('移除 Nintendo Store 授权并隐藏导入历史？nxapi 在线状态和本机观测记录会保留。'),
      )
    )
      return
    setBusy(true)
    setError(false)
    setMessage('')
    try {
      const response = await fetch('/api/connections', {
        method: 'POST',
        cache: 'no-store',
        credentials: 'same-origin',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'X-Playlog-Settings': '1' },
        body: JSON.stringify({
          source: 'switch',
          history,
          action,
          secret: action === 'save-history' ? ref.current?.value : '',
        }),
        signal: AbortSignal.timeout(35000),
      })
      const data = await response.json()
      setError(!response.ok)
      if (!response.ok) {
        setMessage(data.error || tr('授权未完成，请重试。'))
        return
      }
      if (action === 'refresh-history') {
        update(data.connections)
        setMessage(tr('已重新读取 Nintendo Store 游玩历史。'))
        return
      }
      if (ref.current) ref.current.value = ''
      if (action === 'start-history') {
        setUrl(data.url)
        return
      }
      setUrl('')
      update(data.connections)
      setMessage(
        action === 'save-history'
          ? tr('已保存 Nintendo Store 授权。')
          : action === 'import-history'
            ? tr('已导入本机游玩记录。')
            : tr('已移除游玩历史授权。'),
      )
    } catch {
      setError(true)
      setMessage(tr('未能连接本机服务，请刷新后重试。'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="nx-login">
      <h3 className="nx-heading">
        {tr('游玩历史 · Nintendo Store')}{' '}
        {imported ? tr('已导入') : connected ? tr('已连接') : tr('未连接')}
      </h3>
      <p>
        {tr('可选的非官方接入，接口可能变动。请确认接受')}{' '}
        <a target="_blank" rel="noreferrer" href="https://github.com/robtme/nintendo-go">
          {tr('使用风险')}
        </a>
        {tr('。仅在任天堂网站登录，本机会加密保存会话并在游戏库展示可读取的记录。')}
      </p>
      {connected && (
        <p className="nx-count">
          {count === undefined ? (
            tr('本机还没有历史快照。')
          ) : count === 0 ? (
            tr('已授权，接口返回 0 条记录。可稍后重新同步。')
          ) : (
            <>
              {imported ? tr('已导入') : tr('已同步')} <strong>{count}</strong> {tr('条游玩记录')}
              {' · '}
              <Link href="/#games-switch" prefetch={false}>
                {tr('查看游戏库 ↗')}
              </Link>
            </>
          )}
        </p>
      )}
      <div className="nx-actions">
        {connected && !imported && (
          <button
            type="button"
            className="plain-btn"
            disabled={busy}
            onClick={() => send('refresh-history')}
          >
            {busy ? tr('处理中…') : tr('立即同步')}
          </button>
        )}
        <button
          type="button"
          className="plain-btn"
          disabled={busy}
          onClick={() => send('start-history')}
        >
          {url || connected ? tr('重新生成登录链接') : tr('生成任天堂登录链接')}
        </button>
        {connected && (
          <button
            className="disconnect"
            type="button"
            disabled={busy}
            onClick={() => send('remove-history')}
          >
            {imported ? tr('移除导入记录') : tr('移除历史授权')}
          </button>
        )}
      </div>
      {url && (
        <form
          method="post"
          action="/api/connections"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault()
            void send('save-history')
          }}
        >
          <p>
            1.{' '}
            <a href={url} target="_blank" rel="noreferrer">
              {tr('打开任天堂登录页 ↗')}
            </a>
            {tr('，登录绑定主机的本人账号。')}
          </p>
          <p>
            {tr('2. 右键「选择此人」按钮，复制链接地址，在 10 分钟内粘贴到下方。不要分享该链接。')}
          </p>
          <label>
            {tr('授权回调链接')}
            <input
              type="password"
              required
              ref={ref}
              autoComplete="new-password"
              placeholder="npf…://auth#…"
              maxLength={6000}
              spellCheck={false}
            />
          </label>
          <button type="submit" className="save-btn" disabled={busy}>
            {busy ? tr('同步中…') : tr('验证并同步历史')}
          </button>
        </form>
      )}
      {!connected && (
        <details className="nx-import">
          <summary>{tr('已有游玩历史 JSON？从文件导入')}</summary>
          <p>
            {tr(
              '支持 Nintendo Store 格式的 playHistories。只导入游戏数据，不包含登录授权，不会自动更新。',
            )}
          </p>
          <input
            type="file"
            accept=".json,application/json"
            aria-label={tr('导入游玩历史 JSON')}
            disabled={busy}
            onChange={async (e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!file) return
              try {
                if (file.size > 2 * 1024 * 1024) throw new Error()
                const { playHistories, hiddenTitleList, recentPlayHistories } = JSON.parse(
                  await file.text(),
                )
                if (!Array.isArray(playHistories)) throw new Error()
                await send('import-history', {
                  playHistories,
                  hiddenTitleList,
                  recentPlayHistories,
                })
              } catch {
                setError(true)
                setMessage(tr('请选择含 playHistories 的 JSON 文件，最大 2 MB。'))
              }
            }}
          />
        </details>
      )}
      {message && (
        <p role="status" className={'feedback' + (error ? ' error' : '')}>
          {tr(message)}
        </p>
      )}
    </section>
  )
}
