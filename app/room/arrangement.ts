import type { PerspectiveCamera } from 'three'
import type { Mode } from './state'

export const equipment = {
  psn: { console: 'psn', held: 'dualsense' },
  xbox: { console: 'xbox', held: 'xbox' },
  steam: { console: 'steam', held: 'xbox' },
  switch: { console: 'switch', held: 'joycon' },
  Mac: { console: null, held: 'Mac' },
  iPhone: { console: null, held: 'iPhone' },
} as const satisfies Record<Mode, { console: string | null; held: string }>

export const portraitWidth = 7.96
export const cameraHeight = 1.503

// Keep the screen and seat at similar depths so the profile remains
// visible in portrait without making the player turn away from the TV.
export function arrangement(aspect: number) {
  const u = Math.min(1, Math.max(0, (1.54 - aspect) / 0.92))
  const portrait = u * u * (3 - 2 * u)
  return {
    portrait,
    tv: {
      x: 1.417 - 0.277 * portrait,
      z: -0.287 + 0.017 * portrait,
      yaw: -0.691 - 0.029 * portrait,
      scale: 1 - 0.14 * portrait,
    },
    sofa: {
      x: -3.044 + 0.514 * portrait,
      z: 0.171 + 0.23 * portrait,
      yaw: 1.268 + 0.092 * portrait,
      scale: 1 - 0.09 * portrait,
    },
  }
}

// The painted pupils look to the right. Aim from the midpoint of the
// eyes on the curved face, with the target relative to the head pivot.
export const eyeLine = { y: -0.095, z: 0.77, yaw: 0.69 }
export function screenGaze({ x, y, z }: { x: number; y: number; z: number }) {
  const distance = Math.hypot(x, z)
  const offset = Math.asin((eyeLine.z * Math.sin(eyeLine.yaw)) / distance)
  const yaw = Math.atan2(x, z) - eyeLine.yaw + offset
  // In the head's vertical plane, positive rotation around X looks down.
  const depth = x * Math.sin(yaw) + z * Math.cos(yaw)
  const pitch = Math.atan2(-y, depth) + Math.asin(eyeLine.y / Math.hypot(depth, y))
  return { yaw, pitch }
}

export function cameraView(portrait: number, touch: boolean, x: number, y: number) {
  const yaw = x * (touch ? 0.27 + 0.07 * portrait : 0.158 - 0.067 * portrait)
  const level = 0.373 + 0.075 * portrait
  const travel = touch ? 0.092 + 0.023 * portrait : 0.059 - 0.012 * portrait
  const pitch = Math.max(0.36 * portrait, level + y * travel)
  // Leave space for the console at the right end of the TV bench.
  const zoom = 1 / (1 + 0.38 * portrait * Math.max(-yaw, 0))
  return { yaw, pitch, zoom }
}

// The indoor view keeps a parallel projection for the HTML television.
// Outside, use a level, shifted perspective lens. Move the eye relative to
// the opening, never rotate a backdrop with the furniture.
export const seaLens = 5.4
export const coastDepth = { palm: 1.65, boat: 8.7, island: 22 } as const
export const windowDepth = 4.32
export function coastalView(portrait: number, yaw: number, pitch: number) {
  const level = 0.373 + 0.075 * portrait
  const sill = (angle: number) => windowDepth * Math.sin(angle) - cameraHeight * Math.cos(angle)
  return {
    x: -windowDepth * Math.sin(yaw),
    y: 1.68 - (sill(pitch) - sill(level)),
    horizon: 1.335 + 1.026 * portrait,
  }
}

export function setSeaView(
  camera: PerspectiveCamera,
  width: number,
  height: number,
  view: ReturnType<typeof coastalView>,
  reflected = false,
) {
  camera.position.set(view.x, reflected ? -view.y : view.y, seaLens)
  camera.fov = (2 * Math.atan(height / (2 * seaLens)) * 180) / Math.PI
  // On the mirror target the waterline lies along the bottom edge.
  camera.setViewOffset(width, height, 0, reflected ? -height / 2 : view.horizon, width, height)
}
