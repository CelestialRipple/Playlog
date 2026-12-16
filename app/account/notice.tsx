import { useT } from '../language'
import { Eye, Database, Cable, Cloud, ArrowUpRight, BookOpen, ChevronRight } from 'lucide-react'
import { sourceUrl } from '../../lib/site-config.ts'
import { useState } from 'react'
import { Section } from './fields'

export function NoticeContent() {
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
      tr.en ? 'Optional location' : '可选定位',
      tr.en
        ? 'If enabled, Playlog stores encrypted coordinates rounded to 0.1° and sends them to Open-Meteo. Public weather and daylight may suggest your region. You can remove this location at any time.'
        : '启用后，Playlog 加密保存取到小数点后一位的经纬度，并发送给 Open-Meteo。公开的天气和光照可能提示你所在的区域。你可以随时清除位置。',
    ],
    [
      Cloud,
      tr('导入与快捷指令'),
      tr(
        '本地导入会上传你确认的记录。启用快捷指令后，服务器会保留每台设备最近的上报时间和两台设备中最新的应用名，最长 6 小时。这些信息可能公开显示，请避开敏感应用。',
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
      {sourceUrl && (
        <p className="port-host">
          {tr.en
            ? 'You can also host your own copy of Playlog.'
            : '希望自己掌控数据？你也可以自行部署 Playlog。'}{' '}
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
            {tr.en ? 'Source code' : '查看源代码'}
            <ArrowUpRight size={15} aria-hidden />
          </a>
        </p>
      )}
    </div>
  )
}

export function RegistrationNotice({ onAccept }: { onAccept: () => void }) {
  const tr = useT()
  const [checked, setChecked] = useState(false)
  return (
    <Section title={tr('注册须知与免责声明')}>
      <div className="port-read">
        <BookOpen size={18} aria-hidden /> Playlog · {tr('预览版')}
      </div>
      <NoticeContent />
      <form
        method="post"
        action="/api/account"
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
