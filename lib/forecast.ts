import type { Weather } from '../app/room/weather.ts'
import type { Area } from './area.ts'

export const weatherTTL = 30 * 60
export type Forecast = {
  at: number
  weather: Weather
  day: boolean
  sunrise: number | null
  sunset: number | null
}

// Open-Meteo WMO interpretation codes. Ice pellets and freezing rain use rain.
export function skyFor(code: number): Weather | undefined {
  if (code === 0 || code === 1) return 'clear'
  if (code === 2 || code === 3) return 'cloudy'
  if (code === 45 || code === 48) return 'fog'
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow'
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) return 'rain'
}

export async function forecast(area: Area): Promise<Forecast> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.search = new URLSearchParams({
    latitude: String(area.lat10 / 10),
    longitude: String(area.lon10 / 10),
    current: 'weather_code,is_day',
    daily: 'sunrise,sunset',
    timezone: 'auto',
    forecast_days: '1',
    timeformat: 'unixtime',
  }).toString()
  const response = await fetch(url, {
    redirect: 'error',
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(4500),
  })
  if (!response.ok) throw Error('Weather unavailable')
  const { current, daily } = await response.json()
  const weather = skyFor(current?.weather_code)
  if (!weather || (current?.is_day !== 0 && current?.is_day !== 1)) throw Error('Invalid weather')
  const instant = (value: unknown) =>
    typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value * 1000 : null
  return {
    at: Date.now(),
    weather,
    day: current.is_day === 1,
    sunrise: instant(daily?.sunrise?.[0]),
    sunset: instant(daily?.sunset?.[0]),
  }
}

// Map local sunrise and sunset onto the room's 6–18 arc. Publish only the
// quarter-hour lighting step, never a timezone, sun table or provider response.
export function publicSky(value?: Forecast, now = Date.now()) {
  if (!value || now - value.at > 3 * 3600000) return {}
  const { sunrise, sunset, day, weather } = value
  let hour = day ? 12 : 0
  if (sunrise && sunset && sunset > sunrise) {
    const solar = 6 + (12 * (now - sunrise)) / (sunset - sunrise)
    hour = solar < 5.25 || solar > 18.75 ? 0 : Math.round(solar * 4) / 4
  }
  return { weather, lightHour: hour }
}
