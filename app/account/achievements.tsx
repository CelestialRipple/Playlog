import type { AwardIssue, Source, ConnectionInfo, AwardReport } from '../../lib/types'
import { useT } from '../language'
import { useState, useRef, useCallback, useEffect } from 'react'
import { call } from './client'
import { Trophy, RefreshCw } from 'lucide-react'
import { Progress } from 'animal-island-ui'

const reasons: Record<AwardIssue, string> = {
  empty: '成就列表为空',
  unavailable: '平台未返回统计',
  restricted: '访问受限',
  auth: '授权失效',
  limited: '请求限流',
  temporary: '网络或服务异常',
}

export function ScanPanel({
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
