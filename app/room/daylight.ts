import { siteTimeZone } from '../../lib/site-config.ts'
import type { Mode } from './state.ts'

const clock = new Intl.DateTimeFormat('en-GB', {timeZone: siteTimeZone, hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
let cachedMinute = -1, localHour = 0
// This is a stylized twelve-hour arc, not an astronomical ephemeris.
export function daylight(now: number, hourOverride?:number) {
  const minute = Math.floor(now / 60000)
  if (cachedMinute !== minute) {
    const [h,m] = clock.format(now).split(':').map(Number)
    localHour = h + m / 60
    cachedMinute = minute
  }
  const hour = hourOverride ?? localHour
  const phase = Math.max(0, Math.min(1, (hour - 6) / 12))
  const height = Math.sin(phase * Math.PI)
  const smooth = (t: number) => {
    const x = Math.max(0, Math.min(1, t))
    return x * x * (3 - 2 * x)
  }
  const day = smooth((Math.min(hour - 6, 18 - hour) + 0.67) / 1.34)
  return { phase, height, day, blue: smooth(height / 0.57), night: day < 0.5 }
}

export function roomPoster(mode: Mode | null, tall: boolean, night: boolean) {
  const suffix = mode ? '-' + (mode === 'iPhone' ? 'phone' : mode.toLowerCase()) : ''
  return '/lounge' + suffix + (tall ? '-tall' : '') + (night ? '-night' : '') + '.webp'
}
