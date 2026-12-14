import { useT } from '../language'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Boxes, RotateCcw, Smartphone, Vibrate, X } from 'lucide-react'
import { displayTitle, labels, platforms, type Game } from '../../lib/types'
import { PlatformIcon } from '../ui'
import type { play } from './pile-view'
import './pile.css'

type Scene = ReturnType<typeof play>
type Props = { games: Game[]; inspect: (game: Game) => void }

export function PileButton({ games, inspect }: Props) {
  const tr = useT()

  const [snapshot, setSnapshot] = useState<Game[]>()
  return (
    <>
      <button
        className="open-pile"
        type="button"
        disabled={!games.length}
        aria-haspopup="dialog"
        title={tr('让所有平台的游戏一起落进盒子')}
        onClick={() => setSnapshot(games)}
      >
        <Boxes aria-hidden />
        {tr('游戏盒')}
      </button>
      {snapshot && <Pile games={snapshot} inspect={inspect} close={() => setSnapshot(undefined)} />}
    </>
  )
}

function Pile({ games, inspect, close }: Props & { close: () => void }) {
  const tr = useT()

  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Scene | null>(null)
  const [selected, setSelected] = useState<Game>()
  const [failed, setFailed] = useState(false)
  const [motion, setMotion] = useState(false)
  const [message, setMessage] = useState('')
  const [ready, setReady] = useState(false)
  const counts = platforms.map((id) => ({
    id,
    count: games.filter((g) => g.platform === id).length,
  }))
  const [canShake] = useState(() => navigator.maxTouchPoints > 0 && !!window.DeviceMotionEvent)
  useEffect(() => {
    const node = dialog.current!
    const surface = canvas.current!
    node.showModal()
    let disposed = false
    import('./pile-view')
      .then(({ play }) => {
        if (disposed) return
        scene.current = play(surface, games, setSelected, () => setFailed(true))
        setReady(true)
      })
      .catch(() => {
        if (!disposed) setFailed(true)
      })
    return () => {
      disposed = true
      node.close()
      scene.current?.dispose()
      scene.current = null
    }
  }, [games])
  useEffect(() => {
    if (!motion) return
    let last = 0
    const timeout = window.setTimeout(() => {
      setMotion(false)
      setMessage('未收到传感器数据，可以点击「摇一摇」')
    }, 4000)
    function move(e: DeviceMotionEvent) {
      const raw = e.acceleration
      const direct = raw && [raw.x, raw.y, raw.z].some((v) => v != null)
      const a = direct ? raw : e.accelerationIncludingGravity
      if (!a || [a.x, a.y, a.z].every((v) => v == null)) return
      clearTimeout(timeout)
      const force = Math.hypot(a.x || 0, a.y || 0, a.z || 0)
      if (force > (direct ? 10 : 17) && e.timeStamp - last > 550) {
        last = e.timeStamp
        scene.current?.shake()
      }
    }
    window.addEventListener('devicemotion', move)
    return () => {
      clearTimeout(timeout)
      window.removeEventListener('devicemotion', move)
    }
  }, [motion])
  async function enable() {
    setMessage('')
    if (motion) {
      setMotion(false)
      return
    }
    const sensor = window.DeviceMotionEvent as typeof DeviceMotionEvent & {
      requestPermission?: () => Promise<PermissionState>
    }
    try {
      if (sensor.requestPermission && (await sensor.requestPermission()) !== 'granted')
        throw Error()
      setMotion(true)
    } catch {
      setMessage('体感未获授权，可以点击「摇一摇」')
    }
  }
  return (
    <dialog
      ref={dialog}
      className="pile-dialog"
      aria-labelledby="pile-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="pile-frame">
        <div className="pile-top">
          <h2 id="pile-title">
            <Boxes aria-hidden />
            {tr('游戏盒')}{' '}
            <span>
              {games.length} {tr('件', games.length)}
            </span>
          </h2>
          <button className="pile-close" aria-label={tr('关闭游戏盒')} onClick={close}>
            <X />
          </button>
        </div>
        <div className="pile-tank">
          <canvas
            ref={canvas}
            className="pile-canvas"
            aria-label={tr('全平台 ') + games.length + tr(' 件收藏，点选看名称，拖动可以抛起')}
          />
          {selected ? (
            <button
              className="pile-peek"
              onClick={() => {
                close()
                inspect(selected)
              }}
            >
              <PlatformIcon platform={selected.platform} />
              <span>{displayTitle(selected)}</span>
              <ArrowUpRight size={16} />
            </button>
          ) : (
            <span className="pile-hint" role="status">
              {failed
                ? tr('浏览器无法启动游戏盒，请关闭后重试')
                : !ready
                  ? tr('正在打开游戏盒…')
                  : tr(message) ||
                    (motion ? tr('轻摇手机，或拖动任意游戏') : tr('点选看名称 · 拖动可抛起'))}
            </span>
          )}
        </div>
        <div className="pile-bottom">
          <div className="pile-counts">
            {counts.map(({ id, count }) => (
              <span key={id} title={labels[id]} aria-label={labels[id] + ' ' + count + tr(' 件')}>
                <PlatformIcon platform={id} />
                {count}
              </span>
            ))}
          </div>
          <div className="pile-buttons">
            {canShake && (
              <button aria-pressed={motion} onClick={enable}>
                <Smartphone />
                {tr('体感')}
              </button>
            )}
            <button
              disabled={!ready || failed}
              onClick={() => {
                scene.current?.reset()
                setMessage('')
              }}
            >
              <RotateCcw />
              {tr('重来')}
            </button>
            <button
              className="shake"
              disabled={!ready || failed}
              onClick={() => scene.current?.shake()}
            >
              <Vibrate />
              {tr('摇一摇')}
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
