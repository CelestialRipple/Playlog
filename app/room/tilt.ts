import { Euler, MathUtils, Quaternion, Vector3 } from 'three'

type Orientation = Pick<DeviceOrientationEvent, 'alpha' | 'beta' | 'gamma'>

// Measure the screen normal relative to the way the phone was held on activation.
// Relative rotations avoid jumps when alpha wraps or the phone passes upright.
export function tiltReader() {
  const angles = new Euler()
  const attitude = new Quaternion()
  const origin = new Quaternion()
  const normal = new Vector3()
  let angle: number | undefined
  const unit = (n: number) => MathUtils.clamp(n / Math.sin(MathUtils.degToRad(19)), -1, 1)
  return (sample: Orientation | null, rotation: number) => {
    if (!sample) {
      angle = undefined
      return
    }
    const { alpha, beta, gamma } = sample
    if (beta === null || gamma === null || ![alpha ?? 0, beta, gamma].every(Number.isFinite)) return
    const rad = MathUtils.degToRad
    attitude.setFromEuler(angles.set(rad(beta), rad(gamma), rad(alpha ?? 0), 'ZXY'))
    if (angle !== rotation) {
      angle = rotation
      origin.copy(attitude).invert()
      return { x: 0, y: 0 }
    }
    normal.set(0, 0, 1).applyQuaternion(attitude).applyQuaternion(origin)
    const cos = Math.cos(rad(rotation)),
      sin = Math.sin(rad(rotation))
    return {
      x: unit(normal.x * cos - normal.y * sin),
      y: unit(-normal.y * cos - normal.x * sin),
    }
  }
}
