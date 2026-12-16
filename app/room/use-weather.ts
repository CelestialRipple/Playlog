import { useEffect, useState } from 'react'
import { apiPath } from '../space'
import { weatherTypes, type Weather } from './weather'

type Scene = { weather?: Weather; lightHour?: number }

// The browser viewing a profile never needs location access.
export function useWeather(preview: boolean): Scene {
  const [sky, setSky] = useState<Scene>({})
  useEffect(() => {
    if (preview) return
    let pending = false
    let updated = 0
    const controller = new AbortController()
    async function refresh() {
      if (document.hidden || pending || Date.now() - updated < 9 * 60000) return
      pending = true
      try {
        const response = await fetch(apiPath('weather'), {
          cache: 'no-store',
          redirect: 'error',
          credentials: 'same-origin',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(7000)]),
        })
        if (!response.ok) throw Error()
        const { weather, lightHour } = await response.json()
        if (controller.signal.aborted) return
        updated = Date.now()
        setSky(
          weatherTypes.includes(weather) &&
            Number.isFinite(lightHour) &&
            lightHour >= 0 &&
            lightHour <= 24
            ? { weather, lightHour }
            : {},
        )
      } catch {
        if (!controller.signal.aborted) setSky({})
      } finally {
        pending = false
      }
    }
    function resume() {
      updated = 0
      void refresh()
    }
    void refresh()
    const timer = window.setInterval(refresh, 10 * 60000)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', resume)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', resume)
    }
  }, [preview])
  return sky
}
