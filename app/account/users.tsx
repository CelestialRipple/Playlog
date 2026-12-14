import type { AccountInfo, Send, User } from './types'
import { useT } from '../language'
import { Section } from './fields'

export function Users({
  info,
  send,
  go,
}: {
  info: AccountInfo
  send: Send
  go: (n: number) => void
}) {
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
