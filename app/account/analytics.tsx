import { type AnalyticsSetting, pageCounter } from '../../lib/web-analytics'
import type { Send } from './types'
import { useT } from '../language'
import { useState } from 'react'
import { Section } from './fields'
import { Checkbox } from 'animal-island-ui'

export function AnalyticsPanel({ setting, send }: { setting: AnalyticsSetting; send: Send }) {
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
        method="post"
        action="/api/account"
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
