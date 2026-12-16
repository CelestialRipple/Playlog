import { daylight } from './daylight.ts'

export const weatherTypes = ['clear', 'cloudy', 'rain', 'snow', 'fog'] as const
export type Weather = (typeof weatherTypes)[number]

// Direct light, diffuse daylight, wind strength, and depth of the visible coast.
// Nightfall stays independent of cloud cover so an overcast noon never shows stars.
const conditions = {
  clear: { direct: 1, ambient: 1, wind: 1, range: 1 },
  cloudy: { direct: 0.34, ambient: 0.91, wind: 1.6, range: 0.92 },
  rain: { direct: 0, ambient: 0.55, wind: 3.1, range: 0.71 },
  snow: { direct: 0.09, ambient: 0.89, wind: 1.3, range: 0.82 },
  fog: { direct: 0.04, ambient: 0.76, wind: 0.4, range: 0.31 },
} as const

export function roomLight(now: number, hour?: number, weather: Weather = 'clear') {
  const sky = daylight(now, hour)
  const { direct, ambient, wind, range } = conditions[weather]
  return {
    ...sky,
    weather,
    wind,
    range,
    sunlight: sky.day * direct,
    daylight: sky.day * ambient,
  }
}

export type RoomLight = ReturnType<typeof roomLight>
