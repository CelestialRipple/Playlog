import { ease } from './entrance.ts'

// One glance, a little bounce, then settle back into the current activity.
export const greetingSeconds = 2.32
export function greeting(t: number) {
  const turn = ease(t, 0, 0.48) * (1 - ease(t, 1.71, greetingSeconds))
  const joy = ease(t, 0.46, 0.66) * (1 - ease(t, 1.45, 1.75))
  const hop = Math.sin(Math.PI * ease(t, 0.45, 0.88)) + 0.38 * Math.sin(Math.PI * ease(t, 0.88, 1.21))
  return { turn, joy, hop, time: t }
}
