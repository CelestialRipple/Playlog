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

export const portraitWidth = 6.455

export function cameraHeight(portrait: number) {
  return 1.503 - 0.45 * portrait
}

function blend(value: number) {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}

export function arrangement(aspect: number) {
  const portrait = blend((1.54 - aspect) / 0.92)
  const middle = Math.sin(portrait * Math.PI)
  const tvX = 1.417 - 1.377 * portrait + 0.26 * middle
  const tvZ = -0.287 - 2.523 * portrait - 0.36 * middle
  const sofaX = -3.044 + 1.744 * portrait - 0.34 * middle
  const sofaZ = 0.171 + 2.859 * portrait + 1.12 * middle

  // In portrait the seat and screen normals share one axis. Open both
  // towards the camera only as the room spreads out in landscape.
  const align = blend((1.54 - aspect) / 0.54)
  const axis = Math.atan2(sofaX - tvX, sofaZ - tvZ)
  return {
    portrait,
    tv: {
      x: tvX,
      z: tvZ,
      yaw: -0.691 + (axis + 0.691) * align,
      scale: 1 - 0.161 * portrait,
    },
    sofa: {
      x: sofaX,
      z: sofaZ,
      yaw: 1.268 + (axis + Math.PI - 1.268) * align,
      scale: 1 - 0.12 * portrait,
    },
  }
}

// The front view uses a sideways glance. Centre the pupils and head on
// the screen as the seat turns away from the camera in portrait.
export const eyeLine = { y: -0.095, z: 0.77, yaw: 0.69 }
export function screenGaze(target: { x: number; y: number; z: number }, portrait: number) {
  const { x, y, z } = target
  const glance = eyeLine.yaw * (1 - portrait)
  const distance = Math.hypot(x, z)
  const offset = Math.asin((eyeLine.z * Math.sin(glance)) / distance)
  const yaw = Math.atan2(x, z) - glance + offset
  // In the head's vertical plane, positive rotation around X looks down.
  const depth = x * Math.sin(yaw) + z * Math.cos(yaw)
  const pitch = Math.atan2(-y, depth) + Math.asin(eyeLine.y / Math.hypot(depth, y))
  return { yaw, pitch, glance }
}

export function cameraView(portrait: number, touch: boolean, x: number, y: number) {
  const sweep = touch ? 0.27 + 0.07 * portrait : 0.158 - 0.067 * portrait
  const middle = Math.sin(Math.PI * portrait)
  const yaw = x * sweep * (x < 0 ? 1 - 0.47 * middle ** 2 : 1)
  const level = 0.373 + 0.075 * portrait
  const travel = touch ? 0.092 + 0.023 * portrait : 0.059 - 0.012 * portrait
  const lowerLimit = Math.min(1, portrait * 1.95) * (0.445 - 0.075 * yaw + 0.012 * middle)
  const pitch = Math.max(lowerLimit, level + y * travel)
  // A turn to the right spreads the foreground seat and the console apart.
  const zoom = 1 / (1 + 1.86 * portrait * Math.max(yaw, 0) ** 2)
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
  const sill = (angle: number) => windowDepth * Math.sin(angle) - cameraHeight(portrait) * Math.cos(angle)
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
