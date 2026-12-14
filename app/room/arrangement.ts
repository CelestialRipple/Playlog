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

// Open the furniture towards the viewer in landscape to show the player's
// profile. In portrait, put the seat in the foreground below the screen.
export function arrangement(aspect: number) {
  const u = Math.min(1, Math.max(0, (1.54 - aspect) / 0.92))
  const portrait = u * u * (3 - 2 * u)
  const middle = Math.sin(portrait * Math.PI)
  return {
    portrait,
    tv: {
      x: 1.417 - 1.306 * portrait + 0.14 * middle,
      // Leave space below the screen for the ears when the player turns.
      z: -0.287 - 2.333 * portrait - 0.16 * middle,
      yaw: -0.691 + 0.208 * portrait,
      scale: 1 - 0.161 * portrait,
    },
    sofa: {
      x: -3.044 + 1.36 * portrait,
      z: 0.171 + 2.674 * portrait + 0.37 * middle,
      yaw: 1.268 + 0.69 * portrait,
      scale: 1 - 0.12 * portrait,
    },
  }
}

// A low camera from behind the sofa can put the ears in front of the
// TV's HTML surface. Keep the full horizontal sweep and limit only the
// part of the vertical motion that would make the two overlap.
export function cameraView(portrait: number, touch: boolean, x: number, y: number) {
  const yaw = x * (touch ? 0.27 + 0.07 * portrait : 0.158 - 0.067 * portrait)
  const level = 0.373 + 0.075 * portrait
  const travel = touch ? 0.092 + 0.023 * portrait : 0.059 - 0.012 * portrait
  const lowerLimit = Math.min(1, portrait * 1.18) * (0.425 - 0.17 * yaw)
  const pitch = Math.max(lowerLimit, level + y * travel)
  // Turn right and the two outside corners spread apart in this projection.
  const zoom = 1 / (1 + 1.86 * portrait * Math.max(yaw, 0) ** 2)
  return { yaw, pitch, zoom }
}

// The indoor view keeps a parallel projection for the HTML television.
// Outside, use a level, shifted perspective lens. Move the eye relative to
// the opening, never rotate a backdrop with the furniture.
export const seaLens = 5.4
export const coastDepth = { palm: 1.65, boat: 8.7, island: 13.5 } as const
export const windowDepth = 4.32
export function coastalView(portrait: number, yaw: number, pitch: number) {
  const level = 0.373 + 0.075 * portrait
  const y = 1.503 - 0.45 * portrait
  const sill = (angle: number) => windowDepth * Math.sin(angle) - y * Math.cos(angle)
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
