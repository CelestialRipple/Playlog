import type { Mode } from './state'

export function ease(value: number, from: number, to: number) {
  const u = Math.min(1, Math.max(0, (value - from) / (to - from)))
  return u * u * (3 - 2 * u)
}

// The palm reaches the pocket before the prop starts growing. The cabinet
// follows a few frames later. Both rebound once and land exactly at 1.
function pop(t: number) {
  return 1.1 * ease(t, 0, 0.69) - 0.13 * ease(t, 0.69, 0.88) + 0.03 * ease(t, 0.88, 1)
}
export function pickup(t: number) {
  return {
    reach: ease(t, 0, 0.27),
    lift: ease(t, 0.27, 0.9),
    catch: ease(t, 0.43, 0.78),
    look: ease(t, 0.02, 0.28) * (1 - ease(t, 0.38, 0.86)),
    gear: pop((t - 0.28) / 0.55),
    console: pop((t - 0.42) / 0.56),
  }
}

// The renderer owns this clock so a background tab cannot skip the action.
// On a different selection, put the old prop away before switching it.
export function entrance() {
  let target: Mode | null = null
  let mode: Mode | null = null
  let progress = 0
  return {
    select(next: Mode | null, instant: boolean) {
      target = next
      if (!next || instant || !mode) {
        mode = next
        progress = next && instant ? 1 : 0
      }
    },
    advance(dt: number) {
      if (mode && mode !== target) {
        progress = Math.max(0, progress - dt / 0.49)
        if (progress <= 0.27) mode = target
      } else if (mode) progress = Math.min(1, progress + dt / 1.32)
      return { mode, progress }
    },
  }
}
