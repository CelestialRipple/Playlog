import * as T from 'three'
import { display } from './furniture'
import { mesh, painted, sides, soft, type Parent } from './model'
import type { Mode } from './state'
import { videoLight } from './video-light'

const tint: Record<Mode, string> = {
  psn: '#6ebaff',
  steam: '#7bdcff',
  xbox: '#8aedbc',
  switch: '#a2caff',
  iPhone: '#8cd6ef',
  Mac: '#9dd1ff',
}

// Aim broad cones from either half of the panel at the player. The
// diffuse spill follows the line between the two pieces of furniture.
export function screenLight(tv: Parent, seat: Parent) {
  const sources = sides.map((side) => {
    const spot = new T.SpotLight(0xffffff, 0, 9, 1.21, 0.93, 1.4)
    spot.position.set(side * 1.04, display.y + 0.09, display.z + 0.2)
    spot.target.position.set(0, 1.91, 0.49)
    tv.add(spot)
    seat.add(spot.target)
    return spot
  })
  const bounce = new T.PointLight(0xffffff, 0, 8, 1.65)
  bounce.position.set(0, display.y - 0.1, 1.26)
  tv.add(bounce)
  const reflected = new T.PointLight(0xffffff, 0, 5.2, 1.66)
  reflected.position.set(-1.48, 2.6, 1.69)
  seat.add(reflected)
  const width = display.width + 2.5,
    height = display.height + 2.5
  // The glass scatters a little light beyond the frame. The halo is depth
  // tested, so a console in front of the panel still has a crisp silhouette.
  const scatter = painted(384, 288, (c) => {
    c.shadowColor = 'white'
    c.shadowBlur = 29
    c.fillStyle = 'white'
    const w = (display.width / width) * 384,
      h = (display.height / height) * 288
    c.fillRect((384 - w) / 2, (288 - h) / 2, w, h)
  })
  const bloom = new T.MeshBasicMaterial({
    map: scatter,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  mesh(tv, new T.PlaneGeometry(width, height), bloom, 0, display.y, display.z + 0.005)
  // Leave a small clearance above the rug even as the console scales down.
  const spillHeight = 0.029
  const spill = soft(tv, 0, spillHeight, 2.12, 5.42, 4.15, 0)
  spill.material.blending = T.AdditiveBlending
  const video = videoLight()
  const color = new T.Color(),
    palette = new T.Color()
  const floorPoint = new T.Vector3()
  function aim() {
    floorPoint.set(0, 0, 0.33)
    tv.worldToLocal(seat.localToWorld(floorPoint))
    spill.position.set(floorPoint.x * 0.48, spillHeight, floorPoint.z * 0.48)
    spill.rotation.set(-Math.PI / 2, Math.atan2(floorPoint.x, floorPoint.z), 0, 'YXZ')
  }
  function update(
    t: number,
    delta: number,
    mode: Mode | null,
    blend: number,
    night: number,
    turn: number,
  ) {
    color.set('#92f5e5')
    if (mode) color.lerp(palette.set(tint[mode]), blend)
    color.lerp(palette.set('#dadfff'), 0.16)
    const hues = video.update(t, delta, color)
    // Only simulate a flicker on static artwork. Live frames carry their own brightness.
    const brightness = hues.dynamic
      ? 1
      : (mode === 'Mac' || mode === 'iPhone' ? 1 - (0.56 - 0.33 * night) * blend : 1) *
        (0.96 + 0.044 * Math.sin(t * 1.31) + 0.024 * Math.sin(t * 3.52))
    for (const [i, spot] of sources.entries()) {
      spot.color.copy(i === 0 ? hues.left : hues.right)
      const flicker = hues.dynamic ? 0 : 0.8 * Math.cos(2.24 * t + i * 2)
      spot.intensity = (10 + 13.8 * night + flicker) * brightness
    }
    reflected.color.copy(hues.panel)
    reflected.position.set(-1.48 - 0.53 * turn, 2.6 + 0.85 * turn, 1.69 - 1.21 * turn)
    reflected.intensity = night * brightness * (1.72 + 4.3 * turn)
    bounce.color.copy(hues.floor)
    bounce.intensity = night * brightness * 3.25
    bloom.color.copy(hues.panel)
    bloom.opacity = (0.32 + night * 0.34) * brightness
    spill.material.color.copy(hues.floor)
    spill.material.opacity = (0.035 + night * 0.067) * brightness
  }
  return { update, aim, setVideo: video.setVideo }
}
