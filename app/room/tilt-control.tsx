import { useT } from '../language'
import { useEffect, useState, type RefObject } from 'react'
import { Orbit } from 'lucide-react'

type Props = {
  room: RefObject<{ tilt(event: DeviceOrientationEvent | null): boolean } | null>
  paused: boolean
  resume?: () => void
}

// Only mount this control in the browser. Orientation stays on the visitor's device.
export function TiltControl({ room, paused, resume }: Props) {
  const tr = useT()

  const [enabled, setEnabled] = useState(false)
  const [pending, setPending] = useState(false)
  const [note, setNote] = useState('')
  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => setNote(''), 3400)
    return () => window.clearTimeout(timer)
  }, [note])

  useEffect(() => {
    const view = room.current
    if (!enabled || paused || !view) return
    const reset = () => view.tilt(null)
    const timer = window.setTimeout(() => {
      setEnabled(false)
      setNote('没有收到体感数据，请检查设备权限')
    }, 4500)
    const move = (event: DeviceOrientationEvent) => {
      if (document.hidden || !view.tilt(event)) return
      window.clearTimeout(timer)
    }
    window.addEventListener('deviceorientation', move)
    document.addEventListener('visibilitychange', reset)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('deviceorientation', move)
      document.removeEventListener('visibilitychange', reset)
      reset()
    }
  }, [enabled, paused, room])

  if (!navigator.maxTouchPoints && !matchMedia('(any-pointer: coarse)').matches) return null

  async function toggle() {
    if (enabled) {
      setEnabled(false)
      setNote('')
      return
    }
    const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & {
      requestPermission?: () => Promise<PermissionState>
    }
    if (!window.isSecureContext || !sensor) {
      setNote('当前浏览器或连接不支持体感视角')
      return
    }
    setPending(true)
    try {
      if (sensor.requestPermission && (await sensor.requestPermission()) !== 'granted') {
        setNote('未允许体感访问，可在网站设置中开启')
        return
      }
      if (!room.current) return
      setNote('轻轻倾斜手机转动视角')
      setEnabled(true)
      resume?.()
    } catch {
      setNote('无法开启体感，请检查浏览器权限')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <button
        className="tilt-control"
        aria-label={tr('体感视角')}
        title={enabled ? tr('关闭体感视角') : tr('开启体感视角')}
        aria-pressed={enabled}
        disabled={pending}
        onClick={toggle}
      >
        <Orbit aria-hidden="true" />
        {tr('体感')}
      </button>
      {note && (
        <span className="tilt-note" role="status">
          {tr(note)}
        </span>
      )}
    </>
  )
}
