'use client'

import { useT } from '../language'
import { Loading } from 'animal-island-ui'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronDown, Clapperboard, Pause, Play, Radio } from 'lucide-react'
import {
  appLifetime,
  type AppEvent,
  type AppTimes,
  type Game,
  type Feed,
  displayTitle,
  labels,
} from '../../lib/types'
import { Cover, PlatformIcon } from '../ui'
import { modes, roomState, type Mode } from './state'
import { daylight, roomPoster } from './daylight'
import { TiltControl } from './tilt-control'
import dynamic from 'next/dynamic'
import { useWeather } from './use-weather'
import type { Weather } from './weather'
import type { mountRoom } from './scene'
import { StatusIsland } from './status-island'
import { Trailer } from './trailer'
import './room.css'

const AppScreen = dynamic(() => import('./app-screen').then((m) => m.AppScreen))

type Room = ReturnType<typeof mountRoom>

function Television({
  state,
  now,
  open,
  animate,
  onVideo,
}: {
  state: ReturnType<typeof roomState>
  animate: boolean
  onVideo: Room['setVideo']
  now: number
  open: (game: Game) => void
}) {
  const tr = useT()

  const { mode, game, live, app } = state
  if (!mode) return null
  const label = game ? displayTitle(game) : modes[mode]
  const art = game?.banner || game?.cover
  if (mode === 'iPhone' || mode === 'Mac') return <AppScreen device={mode} app={app} now={now} />
  return game ? (
    <button
      className="broadcast"
      onClick={() => open(game)}
      title={tr('查看 ') + label + tr(' 详情')}
    >
      {art && <Cover key={art} item={{ ...game, cover: art }} sizes="480px" eager />}
      {live && animate && !game.software && (
        <Trailer key={game.id} id={game.id} platform={game.platform} onVideo={onVideo} />
      )}
      <span className="tv-channel" data-live={live}>
        <PlatformIcon platform={game.platform} />
        {labels[game.platform]} · {live ? tr('正在玩') : tr('最近游玩')}
      </span>
      <strong data-length={label.length > 28 ? 'long' : label.length > 12 ? 'medium' : 'short'}>
        {label}
      </strong>
    </button>
  ) : (
    <div className="broadcast tv-standby">
      <PlatformIcon platform={mode} />
      <strong>{label}</strong>
      <span>{tr('暂无游玩记录')}</span>
    </div>
  )
}

// The stills were rendered from this room. Match their TV corners even
// when WebGL is unavailable or while the deferred 3D bundle is loading.
function poster(canvas: HTMLCanvasElement, screen: HTMLElement) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  const tall = w < h
  const width = tall ? 720 : 1440,
    height = tall ? 1620 : 900
  const scale = Math.max(w / width, h / height)
  const [a, b, d, x, y] = tall
    ? [0.231492, 0.087947, 0.277528, 345.383, 646.396]
    : [0.417933, 0.125954, 0.505048, 702.275, 141.357]
  screen.style.transform = `matrix(${a * scale},${b * scale},0,${d * scale},${(w - width * scale) / 2 + x * scale},${(h - height * scale) / 2 + y * scale})`
}

export default function Lounge({
  lightHour: previewHour,
  weather: previewWeather,
  roomTools,
  feeds,
  app,
  appTimes,
  appSyncFailed,
  loading,
  open,
}: {
  lightHour?: number
  weather?: Weather
  roomTools?: ReactNode
  feeds: Feed[]
  app?: AppEvent
  appTimes?: AppTimes
  appSyncFailed?: boolean
  loading: boolean
  open: (game: Game) => void
}) {
  const tr = useT()

  const sky = useWeather(previewWeather !== undefined || previewHour !== undefined)
  const lightHour = previewHour ?? sky.lightHour
  const weather = previewWeather ?? sky.weather
  const [preview, setPreview] = useState<Mode>()
  const [now, setNow] = useState(() => Date.now())
  // Device rows keep counting down even while the main app name is hidden.
  const macAt = appTimes?.Mac ?? (app?.device === 'Mac' ? app.at : undefined)
  const phoneAt = appTimes?.iPhone ?? (app?.device === 'iPhone' ? app.at : undefined)
  useEffect(() => {
    const starts = [macAt, phoneAt].map((at) => Date.parse(at ?? '')).filter(Number.isFinite)
    if (!starts.length) return
    const tick = () => {
      window.clearTimeout(timer)
      const current = Date.now()
      setNow(current)
      const next = starts
        .map((start) => current - start)
        .filter((age) => age >= -60000 && age < appLifetime)
        .map((age) => 60000 - (age % 60000))
      if (next.length) timer = window.setTimeout(tick, Math.min(...next))
    }
    let timer = window.setTimeout(tick, 0)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [macAt, phoneAt])
  const state = roomState(feeds, app, now, preview, loading)
  const [posterReady, setPosterReady] = useState(false)
  const [dark, setDark] = useState<boolean | null>(null)
  const [staticRoom, setStaticRoom] = useState(false)
  const [tuned, setTuned] = useState(false)
  const [arriving, setArriving] = useState(true)
  // Give slow cover images time to decode, but never block the title on them.
  const playing = Boolean(state.mode && (tuned || staticRoom))
  useEffect(() => {
    if (!playing || !arriving) return
    // Also unmount the overlay if transitions are disabled by the browser.
    const timeout = window.setTimeout(() => setArriving(false), 3200)
    return () => window.clearTimeout(timeout)
  }, [playing, arriving])
  const [ready, setReady] = useState(false)
  const [paused, setPaused] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    screen = useRef<HTMLDivElement>(null)
  const room = useRef<Room | null>(null)
  const onVideo = useCallback((video: HTMLVideoElement | null) => room.current?.setVideo(video), [])
  const greetButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const surface = canvas.current!,
      display = screen.current!
    let gone = false
    // Keep the loading channel inside its bezel even on a cold cache.
    const backdrop = new Image()
    backdrop.onload = backdrop.onerror = () => {
      if (!gone) setPosterReady(true)
    }
    const updateSky = () => setDark(daylight(Date.now()).night)
    const clock = window.setInterval(updateSky, 60000)
    document.addEventListener('visibilitychange', updateSky)
    backdrop.fetchPriority = 'high'
    backdrop.src = roomPoster(
      null,
      surface.clientWidth < surface.clientHeight,
      daylight(Date.now()).night,
    )
    updateSky()
    const fallback = new ResizeObserver(() => poster(surface, display))
    function still() {
      if (gone) return
      room.current?.destroy()
      room.current = null
      setReady(false)
      setStaticRoom(true)
      poster(surface, display)
      fallback.observe(surface)
    }
    poster(surface, display)
    fallback.observe(surface)
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const preference = () => setPaused(motion.matches)
    preference()
    motion.addEventListener('change', preference)
    import('./scene')
      .then(({ mountRoom }) => {
        if (gone) return
        fallback.disconnect()
        room.current = mountRoom(surface, display, still, () => setTuned(true), greetButton.current)
        setReady(true)
      })
      .catch(still)
    return () => {
      gone = true
      window.clearInterval(clock)
      document.removeEventListener('visibilitychange', updateSky)
      backdrop.onload = backdrop.onerror = null
      motion.removeEventListener('change', preference)
      fallback.disconnect()
      room.current?.destroy()
      room.current = null
    }
  }, [])
  useEffect(() => {
    room.current?.update(state.mode, paused, lightHour, weather)
  }, [state.mode, paused, ready, lightHour, weather])

  const posterMode = staticRoom ? state.mode : null
  const background = (tall: boolean) => {
    const night = lightHour === undefined ? !!dark : daylight(0, lightHour).night
    const still = (mode: Mode | null) => 'url(' + roomPoster(mode, tall, night) + ')'
    return posterMode ? still(posterMode) + ', ' + still(null) : still(null)
  }
  return (
    <section
      className="lounge"
      aria-label={tr('当前动态')}
      data-rendered={ready}
      data-paused={paused}
    >
      {!ready && dark !== null && (
        <div
          className="lounge-poster"
          data-mode={posterMode}
          style={{ '--wide': background(false), '--tall': background(true) } as CSSProperties}
          aria-hidden="true"
        />
      )}
      <canvas ref={canvas} aria-hidden="true" />
      <button
        type="button"
        ref={greetButton}
        className="greet-player"
        aria-label={tr('和 Playlog 角色打招呼')}
        title={tr('和 Playlog 角色打招呼')}
        hidden={!ready}
      />
      <div
        className="tv-screen"
        ref={screen}
        aria-live="polite"
        data-projected={posterReady || ready}
        data-tuned={playing}
        aria-busy={!playing}
      >
        <Television
          state={state}
          now={now}
          open={open}
          animate={ready && tuned && !paused}
          onVideo={onVideo}
        />
        {(arriving || !state.mode) && (
          <div
            className="tv-boot"
            onTransitionEnd={(event) => {
              if (event.target === event.currentTarget && event.propertyName === 'opacity')
                setArriving(false)
            }}
          >
            <Loading
              type="circle"
              showBoat
              className="sea-channel"
              zIndex={1}
              tip={
                <span className="sea-dots" aria-label={tr('正在读取状态')}>
                  <i />
                  <i />
                  <i />
                </span>
              }
            />
          </div>
        )}
      </div>
      <div className="lounge-bar">
        {roomTools}
        <div className="lounge-controls">
          <label title={tr('切换场景预览')}>
            {preview ? <Clapperboard /> : <Radio />}
            {preview ? tr('预览 · ') + modes[preview] : tr('跟随状态')}
            <ChevronDown />
            <select
              aria-label={tr('场景预览')}
              value={preview ?? ''}
              onChange={(e) => setPreview((e.currentTarget.value as Mode) || undefined)}
            >
              <option value="">{tr('跟随状态')}</option>
              <optgroup label={tr('预览场景')}>
                {Object.entries(modes).map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </optgroup>
            </select>
          </label>
          {ready && <TiltControl room={room} paused={paused} resume={() => setPaused(false)} />}
          {ready && (
            <button
              onClick={() => setPaused(!paused)}
              title={paused ? tr('播放动画') : tr('暂停动画')}
              aria-label={paused ? tr('播放动画') : tr('暂停动画')}
            >
              {paused ? <Play fill="currentColor" /> : <Pause fill="currentColor" />}
            </button>
          )}
        </div>
      </div>
      <StatusIsland
        feeds={feeds}
        app={app}
        appTimes={appTimes}
        appSyncFailed={appSyncFailed}
        now={now}
        loading={loading}
      />
    </section>
  )
}
