'use client'

import { useEffect, useRef } from 'react'
import type { Game } from '../../lib/types'
import { apiPath } from '../space'

// Keep the cover mounted until the browser presents the first decoded frame.
export function Trailer({
  id,
  platform,
  onVideo,
}: Pick<Game, 'id' | 'platform'> & { onVideo: (video: HTMLVideoElement | null) => void }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const video = ref.current!
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (connection?.saveData || !video.canPlayType('video/mp4')) return
    const controller = new AbortController()
    let visible = false,
      requested = false,
      stopped = false
    let frame: number | undefined
    let buffering: number | undefined
    const active = () => visible && !document.hidden && !stopped
    function hide() {
      window.clearTimeout(buffering)
      if (video.dataset.playing) onVideo(null)
      delete video.dataset.playing
      if (frame !== undefined) video.cancelVideoFrameCallback(frame)
      frame = undefined
    }
    function show() {
      frame = undefined
      if (active() && !video.paused && video.readyState >= 2) {
        video.dataset.playing = 'true'
        onVideo(video)
      }
    }
    // Brief waits at a loop boundary should keep the last frame on screen.
    function waiting() {
      window.clearTimeout(buffering)
      buffering = window.setTimeout(hide, 550)
    }
    function playing() {
      window.clearTimeout(buffering)
      if (frame !== undefined || video.dataset.playing) return
      if (typeof video.requestVideoFrameCallback === 'function')
        frame = video.requestVideoFrameCallback(show)
      else show()
    }
    function stop() {
      stopped = true
      controller.abort()
      hide()
      video.pause()
      if (video.hasAttribute('src')) {
        video.removeAttribute('src')
        video.load()
      }
    }
    function play() {
      video.muted = true
      video.play().catch((error) => {
        if (error?.name !== 'AbortError') stop()
      })
    }
    async function load() {
      requested = true
      try {
        const response = await fetch(apiPath('activity') + '?trailer=' + platform, {
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9500)]),
        })
        if (!response.ok) return
        const clip = await response.json()
        if (stopped || clip?.id !== id || typeof clip.src !== 'string') return
        video.src = clip.src
        if (active()) play()
      } catch {
        // A missing preview or a blocked autoplay must never hide the artwork.
        stop()
      }
    }
    function sync() {
      if (!active()) {
        hide()
        video.pause()
      } else if (!requested) void load()
      else if (video.hasAttribute('src') && video.paused) play()
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(video)
    document.addEventListener('visibilitychange', sync)
    video.addEventListener('playing', playing)
    video.addEventListener('waiting', waiting)
    video.addEventListener('pause', hide)
    video.addEventListener('error', stop)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      video.removeEventListener('playing', playing)
      video.removeEventListener('waiting', waiting)
      video.removeEventListener('pause', hide)
      video.removeEventListener('error', stop)
      stop()
    }
  }, [id, platform, onVideo])
  return (
    <video
      ref={ref}
      className="tv-trailer"
      muted
      playsInline
      loop
      preload="none"
      crossOrigin="anonymous"
      disablePictureInPicture
      disableRemotePlayback
      aria-hidden="true"
    />
  )
}
