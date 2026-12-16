'use client'
import { useState, useMemo, useEffect } from 'react'
import {
  SlidersHorizontal,
  RotateCcw,
  Sun,
  Cloudy,
  CloudRain,
  Snowflake,
  CloudFog,
  Sunrise,
  Clock,
  Moon,
} from 'lucide-react'
import { weatherTypes } from '../../../app/room/weather'
import { DashboardView } from '../../../app/dashboard'
import { useT } from '../../../app/language'
import {
  options,
  encode,
  preferenceKey,
  library,
  sizes,
  devices,
  states,
  awards,
  lighting,
  hours,
  type Options,
} from '../fixtures'
import './workshop.css'

const skies = {
  clear: [Sun, '晴天', 'Sunny'],
  cloudy: [Cloudy, '多云', 'Cloudy'],
  rain: [CloudRain, '下雨', 'Rain'],
  snow: [Snowflake, '下雪', 'Snow'],
  fog: [CloudFog, '海雾', 'Sea fog'],
} as const

function SkyPicker({
  view,
  periods,
  onChange,
}: {
  view: Options
  periods: string[]
  onChange: (next: Options) => void
}) {
  const { en } = useT()
  const TimeIcon = { auto: Clock, noon: Sun, sunset: Sunrise, night: Moon }[view.light]

  return (
    <div className="lounge-controls mock-sky" role="group" aria-label={en ? 'Weather' : '天气'}>
      {weatherTypes.map((sky) => {
        const [Icon, zh, label] = skies[sky]
        const title = en ? label : zh
        return (
          <button
            key={sky}
            aria-pressed={view.weather === sky}
            aria-label={title}
            title={title}
            onClick={() => onChange({ ...view, weather: sky })}
          >
            <Icon />
            {view.weather === sky && <span>{title}</span>}
          </button>
        )
      })}
      <label title={en ? 'Time of day' : '选择时段'}>
        <TimeIcon />
        <span>{periods[lighting.indexOf(view.light)]}</span>
        <select
          aria-label={en ? 'Time of day' : '选择时段'}
          value={view.light}
          onChange={(e) => onChange({ ...view, light: e.currentTarget.value as Options['light'] })}
        >
          {lighting.map((period, i) => (
            <option key={period} value={period}>
              {periods[i]}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export default function Workshop({ initial, now }: { initial: Options; now: number }) {
  const { en } = useT()
  const [view, setView] = useState(initial)
  const [time, setTime] = useState(now)
  const [open, toggle] = useState(false)
  useEffect(() => {
    const close = () => toggle(false)
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('hashchange', close)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('hashchange', close)
      window.removeEventListener('keydown', escape)
    }
  }, [])
  const { activity, music } = useMemo(() => library(view, time), [view, time])
  const refresh = async () => setTime(Date.now())
  function change(next: Options) {
    document.cookie = preferenceKey + '=' + encode(next) + '; Path=/; SameSite=Strict'
    setView(next)
    setTime(Date.now())
  }
  const app = view.device === 'Mac' || view.device === 'iPhone'
  const periods = en
    ? ['Site time', 'Noon', 'Sunset', 'Night']
    : ['跟随时间', '白天', '黄昏', '夜晚']
  const controls = [
    [
      'device',
      en ? 'Device' : '设备',
      devices,
      ['PS5', 'Switch', 'Steam', 'Xbox', 'iPhone', 'Mac'],
    ],
    [
      'state',
      en ? 'Status' : '在线状态',
      states,
      en
        ? ['Playing', 'Online', 'Away', 'Offline', 'Sync error']
        : ['游戏中', '在线', '离开', '离线', '同步失败'],
    ],
    ['light', en ? 'Light' : '光照', lighting, periods],
    ['size', en ? 'Games' : '游戏数量', sizes, sizes.map(String)],
    [
      'award',
      en ? 'Progress' : '成就进度',
      awards,
      en ? ['Mixed', 'Completed', 'Partial', 'Unknown'] : ['混合', '白金', '部分完成', '未知'],
    ],
  ] as const
  return (
    <>
      <DashboardView
        key={view.size + '-' + view.award}
        canEdit={false}
        music={music}
        lightHour={hours[view.light]}
        weather={view.weather}
        roomTools={<SkyPicker view={view} periods={periods} onChange={change} />}
        activity={{
          data: activity,
          busy: false,
          initializing: false,
          failed: false,
          refresh,
          read: refresh,
        }}
      />
      <aside className="mock-dock" aria-label={en ? 'Local preview' : '本地预览'}>
        {open && (
          <section id="mock-tools">
            <header>
              <strong>{en ? 'Local preview' : '本地预览'}</strong>
              <button onClick={() => change(options())}>
                <RotateCcw size={14} />
                {en ? 'Reset' : '重置'}
              </button>
            </header>
            {controls.map(
              ([key, label, values, labels]) =>
                (key !== 'state' || !app) && (
                  <label key={key}>
                    {label}
                    <select
                      name={key}
                      value={view[key]}
                      onChange={(e) =>
                        change({
                          ...view,
                          [key]: key === 'size' ? Number(e.target.value) : e.target.value,
                        })
                      }
                    >
                      {values.map((v, i) => (
                        <option key={v} value={v}>
                          {labels[i]}
                        </option>
                      ))}
                    </select>
                  </label>
                ),
            )}
            <small>
              {en ? 'Fictional records · No connected accounts' : '虚构记录 · 未连接真实账号'}
            </small>
          </section>
        )}
        <button
          aria-expanded={open}
          aria-controls={open ? 'mock-tools' : undefined}
          onClick={() => toggle(!open)}
        >
          <SlidersHorizontal size={17} /> {en ? 'Preview' : '调试'}
        </button>
      </aside>
    </>
  )
}
