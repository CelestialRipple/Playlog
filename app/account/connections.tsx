import type { AccountInfo, Send, Device } from './types'
import { useT } from '../language'
import { useState, useRef } from 'react'
import type { Source } from '../../lib/types'
import { Section } from './fields'
import { SiDouban } from 'react-icons/si'
import { PlatformIcon } from '../ui'
import { providers } from './platforms'
import { WeatherLocation } from './weather'
import { Music2, Laptop, Smartphone, CloudSun } from 'lucide-react'
import { deviceLabel, DevicePanel } from './devices'
import LocalImport from '../local-import'
import { ProviderPanel } from './provider'

export function Connections({ info, send }: { info: AccountInfo; send: Send }) {
  const tr = useT()

  const weatherLabel = tr.en ? 'Weather and time' : '天气与时间'
  const [source, setSource] = useState<Source | Device | 'music' | 'weather'>('steam')
  const panels = useRef<HTMLDivElement>(null)
  function select(next: typeof source) {
    setSource(next)
    if (window.matchMedia('(max-width: 760px)').matches) {
      requestAnimationFrame(() =>
        panels.current?.lastElementChild?.scrollIntoView({
          block: 'start',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        }),
      )
    }
  }
  return (
    <div className="port-grid" ref={panels}>
      <Section title={tr('我的平台')}>
        <div className="port-sources">
          {info.connections.map((c) => (
            <button
              key={c.source}
              onClick={() => select(c.source)}
              aria-pressed={source === c.source}
            >
              {c.source === 'douban' ? <SiDouban /> : <PlatformIcon platform={c.source} />}
              <strong>{tr(providers[c.source].name)}</strong>
              <small>{c.configured ? tr('已连接') : tr('未连接')}</small>
            </button>
          ))}

          <button onClick={() => select('music')} aria-pressed={source === 'music'}>
            <Music2 />
            <strong>Apple Music</strong>
            <small>{tr('本机导入')}</small>
          </button>
          {(['iPhone', 'Mac'] as const).map((device) => (
            <button key={device} onClick={() => select(device)} aria-pressed={source === device}>
              {device === 'Mac' ? <Laptop /> : <Smartphone />}
              <strong>{device}</strong>
              <small>{tr(deviceLabel[info.devices[device]])}</small>
            </button>
          ))}
          <button onClick={() => select('weather')} aria-pressed={source === 'weather'}>
            <CloudSun />
            <strong>{weatherLabel}</strong>
            <small>{info.weatherEnabled ? tr('已连接') : tr('未连接')}</small>
          </button>
        </div>
      </Section>
      {source === 'weather' ? (
        <Section title={weatherLabel}>
          <WeatherLocation
            key={info.user!.id}
            enabled={!!info.weatherEnabled}
            save={async (area) => !!(await send({ action: 'weather', area }))?.ok}
          />
        </Section>
      ) : source === 'music' ? (
        <Section title="Apple Music">
          <LocalImport source={source} uid={info.user!.id} published={!!info.user!.published} />
        </Section>
      ) : source === 'iPhone' || source === 'Mac' ? (
        <DevicePanel key={source} device={source} info={info} send={send} />
      ) : (
        <ProviderPanel key={source} source={source} info={info} send={send} />
      )}
    </div>
  )
}
