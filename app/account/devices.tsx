import type { Device, AccountInfo, Send } from './types'
import { useT } from '../language'
import { useState } from 'react'
import { Section, Step, Go, Snippet } from './fields'
import { shortcutUrl } from '../../lib/site-config.ts'
import { KeyRound, RefreshCw } from 'lucide-react'

export const deviceLabel = { off: '未连接', personal: '已配置', shared: '共用密钥' }

export function DevicePanel({
  device,
  info,
  send,
}: {
  device: Device
  info: AccountInfo
  send: Send
}) {
  const tr = useT()

  const [secret, setSecret] = useState('')
  const [notice, setNotice] = useState('')
  const state = info.devices[device]
  const example = device === 'Mac' ? 'Safari' : tr('音乐')
  const endpoint = location.origin + '/v1/events/' + info.user!.id
  async function run(operation: 'generate' | 'check' | 'disconnect') {
    if (
      operation !== 'check' &&
      state !== 'off' &&
      !confirm(
        (operation === 'generate' ? tr('更换') : tr('停用')) +
          device +
          tr(' 的上报密钥？该设备上的旧密钥会失效，另一台设备不受影响。'),
      )
    )
      return
    setNotice('')
    const res = await send({ action: 'shortcut', device, operation }, '', operation !== 'check')
    if (!res) return
    if (operation === 'check') {
      setNotice(
        res.at
          ? tr('已收到 ') + device + tr(' 上报 · ') + new Date(res.at).toLocaleString(tr.locale)
          : tr('过去 6 小时未收到这台设备的上报。请运行一次快捷指令后再检查。'),
      )
    } else {
      setSecret(res.token || '')
      if (operation === 'disconnect') setNotice(tr('已断开 ') + device + (tr.en ? '.' : '。'))
    }
  }
  return (
    <Section title={device + tr(' 快捷指令')}>
      <p>
        {tr.en && 'Your '}
        {info.user!.published ? tr('公开') : tr('私密')}
        {tr('主页会显示 Mac 和 iPhone 各自的最近上报时间。两台设备只保留最新的一个应用名，游戏平台在线时隐藏。每次上报的有效期为 6 小时。')}
      </p>
      {state === 'shared' && (
        <p>
          {tr('当前沿用两台设备共用的个人密钥。改用专用密钥后，只需更新')} {device}{' '}
          {tr('上的快捷指令。')}
        </p>
      )}
      <Step n={1} title={tr('添加快捷指令')}>
        {shortcutUrl ? (
          <>
            <Go href={shortcutUrl}>{tr('打开 iCloud 模板')}</Go>
            <p>
              {tr('在')} {device} {tr('上添加模板，点「…」编辑。')}
              {device === 'Mac'
                ? tr('将 JSON 里的 device 从 iPhone 改成 Mac。')
                : tr('保留 device 为 iPhone。')}
              {tr('app 和 at 已经填好。')}
            </p>
          </>
        ) : (
          <p>
            {tr.en
              ? 'Create a POST request in Shortcuts with a JSON body. Set device to '
              : '新建快捷指令，使用 POST 方法和 JSON 请求体。device 填 '}
            {device}
            {tr.en
              ? ', app to the app name and at to the ISO 8601 timestamp.'
              : '，app 填应用名称，at 填 ISO 8601 格式的打开时间。'}
          </p>
        )}
      </Step>
      <Step n={2} title={tr('替换网址和授权')}>
        <p>{tr('在「获取 URL 内容」中，用下面的个人地址替换 URL。')}</p>
        <Snippet value={endpoint} />
        <p>
          {tr(
            '将含 Bearer 的整行密钥粘贴到「标头」的 Authorization 栏。密钥只显示一次，请勿分享。',
          )}
        </p>
        {secret ? (
          <div className="port-key">
            <Snippet value={'Bearer ' + secret} />
            <button className="port-secondary" onClick={() => setSecret('')}>
              {tr('隐藏密钥')}
            </button>
          </div>
        ) : (
          <div className="port-row">
            <button className="port-primary" onClick={() => run('generate')}>
              <KeyRound size={16} />
              {state === 'off'
                ? tr('生成 ') + device + tr(' 密钥')
                : state === 'shared'
                  ? tr('改用专用密钥')
                  : tr('更换密钥')}
            </button>
            {state !== 'off' && (
              <button className="danger" onClick={() => run('disconnect')}>
                {tr('断开连接')}
              </button>
            )}
          </div>
        )}
      </Step>
      <Step n={3} title={tr('选择要追踪的 App')}>
        <p>
          {tr(
            '在「快捷指令 → 自动化」新建 App 自动化，只选愿意展示的应用。选择「打开时」和「立即运行」，运行刚添加的指令。打开一次所选 App，再回来检查。',
          )}
        </p>
        <button className="port-secondary" onClick={() => run('check')}>
          <RefreshCw size={16} />
          {tr('检查上报')}
        </button>
      </Step>
      <details className="port-extra">
        <summary>{tr('不用模板，手动配置')}</summary>
        <p>
          {tr(
            '获取当前 App 名称与当前日期，将日期格式设为 ISO 8601，含秒和时区。「获取 URL 内容」选 POST，按上方填写 URL 和标头。请求体选 JSON，app 和 at 分别使用名称和日期变量。',
          )}
        </p>
        <Snippet value={JSON.stringify({ device, app: example, at: tr('格式化后的日期') })} />
      </details>
      {notice && <p role="status">{notice}</p>}
    </Section>
  )
}
