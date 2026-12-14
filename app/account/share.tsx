import type { User, Send } from './types'
import { useT } from '../language'
import { Section, Snippet } from './fields'
import { Mail } from 'lucide-react'

export function Share({ user, send }: { user: User; send: Send }) {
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
