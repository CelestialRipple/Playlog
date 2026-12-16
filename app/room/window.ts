import * as T from 'three'
import { painted, type Parent } from './model'
import type { RoomLight } from './weather'

// One batch of small, softly focused flecks in the sunlight.
export function sunDust(scene: Parent) {
  const geo = new T.BufferGeometry()
  const coords = new T.BufferAttribute(new Float32Array(36 * 3), 3)
  geo.setAttribute('position', coords)
  const dust = new T.PointsMaterial({
    color: '#fff5c3',
    transparent: true,
    depthWrite: false,
    size: 5,
    map: painted(32, 32, (c) => {
      const g = c.createRadialGradient(16, 16, 0, 16, 16, 16)
      g.addColorStop(0, '#fff')
      g.addColorStop(0.31, '#ffffff98')
      g.addColorStop(1, '#ffffff00')
      c.fillStyle = g
      c.fillRect(0, 0, 32, 32)
    }),
  })
  const points = new T.Points(geo, dust)
  points.frustumCulled = false
  scene.add(points)
  return (time: number, day: number) => {
    points.visible = day > 0.05
    if (!points.visible) return
    dust.opacity = 0.57 * day
    for (let i = 0; i < coords.count; i++) {
      const a = time * (0.22 + 0.017 * (i % 6)) + i * 3.59
      coords.setXYZ(
        i,
        4.54 * Math.sin(i * 241.1) + 0.21 * Math.cos(a),
        2.01 + 1.634 * Math.cos(a * 0.73),
        -1.2 + 2.6 * Math.sin(i * 52.2) + 0.321 * Math.sin(a),
      )
    }
    coords.needsUpdate = true
  }
}

export function windowLight(scene: Parent) {
  const sun = new T.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 34 })
  sun.shadow.bias = -0.00032
  sun.shadow.normalBias = 0.024
  sun.shadow.intensity = 0.83
  const sky = new T.HemisphereLight()
  const reflected = new T.DirectionalLight('#fff2e3')
  reflected.position.set(-2, 5, 6)
  scene.add(sun, sky, reflected)
  return (light: RoomLight) => {
    const { day, height, blue, phase } = light
    sun.position.set(-9 + phase * 12, 3.4 + height * 6.9, -9)
    sun.color.set('#ff9b55').lerp(new T.Color('#fff3dc'), blue)
    const cover = day - light.sunlight
    // Diffuse window fill still models the furniture when the sun is hidden.
    sun.color.lerp(new T.Color('#cae4ff'), cover)
    sun.intensity = light.sunlight * (1.14 + 0.12 * height) + 0.31 * cover
    reflected.intensity = light.daylight * (0.46 + 0.12 * blue)
    sky.color.set('#a0b4ff').lerp(new T.Color('#e2f1ff'), day)
    sky.groundColor.set('#6a609e').lerp(new T.Color('#e7d9d9'), day)
    sky.intensity = 0.67 + light.daylight * (0.76 + 0.5 * blue)
    sky.color.lerp(new T.Color('#b0cdff'), cover)
    sky.groundColor.lerp(new T.Color('#bbb6d6'), cover * 0.54)
    sun.shadow.intensity = 0.83 - cover * 0.45
  }
}
