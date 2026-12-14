import type { Platform } from '../../lib/types'

export function sourceFor(format?: string): Platform | undefined {
  if (format === 'disc') return 'psn'
  if (format === 'red' || format === 'black') return 'switch'
  if (format === 'xbox' || format === 'steam' || format === 'epic') return format
}

export type Point = { x: number; y: number }
const clamp = (n: number) => Math.min(1, Math.max(0, n))
function ease(n: number) {
  const t = clamp(n)
  return t * t * (3 - 2 * t)
}

// The first few releases are distinct. Shorten the gap down the rows without
// making a tall monitor wait for an entire page to finish.
export function delay(index: number) {
  return Math.round(46 * index + 310 * (1 - Math.exp(-index / 4)))
}

export function trajectory(id: Platform, from: Point, to: Point, index: number, t: number) {
  const chip = id === 'switch'
  const disc = id === 'psn'
  const direction = to.x >= from.x ? 1 : -1
  const exit = ease(t / 0.2)
  const travel = ease((t - 0.12) / 0.84)
  const arc = Math.sin(Math.PI * clamp((t - 0.08) / 0.86))
  const lift = clamp((from.y - 70) / 160)
  const pop = Math.sin(Math.PI * clamp((t - 0.82) / 0.18))
  const turn = direction * (0.19 + 0.039 * (index % 4))
  const fan = chip ? 12 : disc ? 36 : 52
  const dx = (disc ? -43 : 0) * exit + direction * fan * arc
  const dy = chip ? -44 * exit : disc ? 24 * exit : -13 * exit
  return {
    x: from.x + dx * (1 - travel) + (to.x - from.x) * travel,
    y:
      from.y +
      dy * (1 - travel) +
      (to.y - from.y) * travel -
      (chip ? 121 : disc ? 68 : 75) * lift * arc * (1 - travel) -
      5 * pop,
    scale: 0.1 + 0.15 * exit + 0.75 * ease((t - 0.13) / 0.76) + pop * 0.045,
    roll: disc ? -Math.PI * 2 * (1 - travel) : turn * arc * 1.75,
    // Leave the vertical drive edge-on. The digital cards turn as the last
    // rows of code resolve. Use actual shell poses for the changing profile.
    yaw: disc ? -1.03 * (1 - ease((t - 0.09) / 0.64)) : direction * arc * (chip ? 0.82 : 0.66),
  }
}

// The render queue owns the WebGL context. Only the yaw changes while a
// model is airborne, so interpolation of its flight needn't redraw the mesh.
export const flightTurns = new WeakMap<HTMLCanvasElement, (yaw: number) => void>()

// Start at the spindle on the first frame, then stagger the remaining records.
export const vinylDelay = (i: number) => delay(i) + 18 * i
export const vinylDuration = 880

export function vinylPose(dx: number, dy: number, scale: number, t: number, index: number) {
  const lift = ease(t / 0.28)
  const travel = ease((t - 0.075) / 0.9)
  const rest = 1 - travel
  const arc = Math.sin(Math.PI * travel)
  const bounce = Math.sin(Math.PI * clamp((t - 0.8) / 0.2))
  const fan = (dx > 0 ? -1 : 1) * (23 + (index % 3) * 11)
  return {
    x: dx * rest + arc * fan * (1 - t),
    y: dy * rest - 49 * lift * rest - arc * 16 - bounce * 5,
    z: 100 * arc + 46 * lift * rest,
    scale: scale + (1 - scale) * ease(t / 0.89) + bounce * 0.035,
    roll: -360 * (1 - clamp(t)) ** 1.55,
    pitch: 54 * (1 - ease(t / 0.67)) - 14 * arc,
    yaw: 0.23 * rest + Math.sign(fan) * arc * 0.26,
  }
}
