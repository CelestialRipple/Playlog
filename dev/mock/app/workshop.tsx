'use client'
import { useState, useMemo, useEffect } from 'react'
import { SlidersHorizontal, RotateCcw } from 'lucide-react'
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
    [
      'light',
      en ? 'Light' : '光照',
      lighting,
      en ? ['Site time', 'Noon', 'Sunset', 'Night'] : ['跟随时间', '白天', '黄昏', '夜晚'],
    ],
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
