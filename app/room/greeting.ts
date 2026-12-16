import { ease } from './entrance.ts'

// One glance, a little bounce and two waves, then settle back into the current activity.
export const greetingSeconds = 2.32
export function greeting(t: number) {
  const turn = ease(t, 0, 0.48) * (1 - ease(t, 1.71, greetingSeconds))
  const shoulders = ease(t, 0.09, 0.53) * (1 - ease(t, 1.79, 2.27))
  const hips = ease(t, 0.15, 0.61) * (1 - ease(t, 1.86, greetingSeconds))
  const step = ease(t, 0.49, 0.74) * (1 - ease(t, 1.26, 1.82))
  const footSwing = 0.068 * Math.sin(t * 10.4) * step
  const joy = ease(t, 0.46, 0.66) * (1 - ease(t, 1.45, 1.75))
  const hop =
    Math.sin(Math.PI * ease(t, 0.45, 0.88)) + 0.38 * Math.sin(Math.PI * ease(t, 0.88, 1.21))
  const wave = ease(t, 0.29, 0.69) * (1 - ease(t, 1.45, 1.9))
  // Deliberate changes of direction with a brief hold at the top.
  const swing =
    wave *
    (-1 +
      2 * ease(t, 0.56, 0.8) -
      2 * ease(t, 0.86, 1.03) +
      2 * ease(t, 1.06, 1.26) -
      1.5 * ease(t, 1.31, 1.52))
  const dip = ease(t, 0.15, 0.32) * (1 - ease(t, 0.32, 0.51))
  return { turn, shoulders, hips, step, footSwing, joy, hop, wave, swing, dip, time: t }
}
