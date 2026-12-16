'use client'

import { useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPinOff } from 'lucide-react'
import { gridCell, type Area } from '../../lib/area'
import { useT } from '../language'
import './weather.css'

function locate() {
  return new Promise<Area>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve(gridCell(coords)), reject, {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 0,
    })
  })
}

export function WeatherLocation({
  enabled,
  save,
}: {
  enabled: boolean
  save: (area: Area | null) => Promise<boolean>
}) {
  const { en } = useT()
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function update(remove: boolean) {
    if (busy) return
    if (!remove && (!window.isSecureContext || !navigator.geolocation)) {
      setNote(
        en
          ? 'Use HTTPS or localhost in a browser with location access.'
          : '请通过 HTTPS 或 localhost 打开，并使用支持定位的浏览器。',
      )
      return
    }
    setBusy(true)
    setNote(remove ? (en ? 'Removing…' : '正在清除…') : en ? 'Locating…' : '正在定位…')
    let locating = !remove
    try {
      const area = remove ? null : await locate()
      if (!mounted.current) return
      locating = false
      if (!(await save(area))) throw Error()
      setNote(
        remove
          ? en
            ? 'Location removed.'
            : '已清除位置。'
          : en
            ? 'Location saved.'
            : '位置已保存。',
      )
    } catch (error) {
      const denied = error && typeof error === 'object' && 'code' in error && error.code === 1
      setNote(
        !locating
          ? en
            ? 'Could not save. Try again.'
            : '保存失败，请重试。'
          : denied
            ? en
              ? 'Location is blocked. Allow it in your browser settings to try again.'
              : '定位权限已关闭。请在浏览器的网站设置中允许定位后重试。'
            : en
              ? 'Location unavailable. Try again.'
              : '暂时无法定位，请稍后重试。',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="weather-location">
      <p>{en ? 'Use your location to set both automatically.' : '用定位自动获取'}</p>
      <div>
        <button type="button" disabled={busy} onClick={() => update(false)}>
          <LocateFixed size={17} />
          {enabled
            ? en
              ? 'Update location'
              : '更新位置'
            : en
              ? 'Use current location'
              : '使用当前位置'}
        </button>
        {enabled && (
          <button type="button" disabled={busy} onClick={() => update(true)}>
            <MapPinOff size={16} />
            {en ? 'Remove location' : '清除位置'}
          </button>
        )}
      </div>
      <small role="status">{note}</small>
    </div>
  )
}
