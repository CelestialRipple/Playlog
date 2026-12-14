const clamp = (n: number) => Math.min(1, Math.max(0, n))
function smooth(t: number) {
  const n = clamp(t)
  return n * n * (3 - 2 * n)
}

export const flightMs = 710
// Slow the first frames so the strip has time to unroll. Keep a 24-frame
// page under three seconds, including its last landing.
export function cutAt(i: number) {
  return Math.round(490 + i * 66 + 260 * (1 - Math.exp(-i / 2.7)))
}

export function advance(ms: number, index: number) {
  const start = index === 0 ? 238 : cutAt(index - 1)
  return smooth(((ms - start) / (cutAt(index) - start)) * 1.27)
}

// Motion relative to the stationary destination, in page coordinates. The
// strip feeds sideways, so the frame turns upright in flight.
export function filmPose(dx: number, dy: number, scale: number, time: number) {
  const t = clamp(time)
  const rest = 1 - smooth(t / 0.94)
  const arc = Math.sin(Math.PI * clamp(t / 0.95))
  const bounce = Math.sin(Math.PI * clamp((t - 0.77) / 0.23))
  const side = dx > 0 ? 1 : -1
  return {
    x: dx * rest - arc * (1 - t) * 66,
    y: dy * (1 - smooth(t)) + arc * Math.min(86, Math.abs(dy) * 0.36) - 6 * bounce,
    z: 124 * arc,
    scale: 1 + (scale - 1) * (1 - smooth(t / 0.87)) + 0.04 * bounce,
    roll: -90 * (1 - smooth(t / 0.86)) + side * arc * 12,
    pitch: -38 * arc,
    yaw: side * arc * 1.04,
  }
}
