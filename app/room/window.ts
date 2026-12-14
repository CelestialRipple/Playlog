import * as T from 'three'
import { box, type Parent } from './model'
import type { daylight } from './daylight'

export function windowLight(scene: Parent) {
  const frame = '#aa653c',
    rim = '#ffce85'
  for (let i = -4; i <= 4; i++) {
    const x = -1.1 + 5.18 * (i + 0.5)
    box(scene, frame, x, 5, -4.323, 0.139, 10, 0.215, 0.024)
    box(scene, rim, x - 0.045, 5, -4.206, 0.028, 10, 0.026, 0.009)
    box(scene, '#e8a76b', x + 0.094, 5, -4.395, 0.053, 10, 0.078, 0.012)
  }
  box(scene, frame, 0, 0.091, -4.31, 24, 0.182, 0.254, 0.03)
  box(scene, rim, 0, 0.197, -4.28, 24, 0.093, 0.362, 0.035)
  box(scene, '#f8ce93', 0, 5.6, -4.31, 24, 0.11, 0.201, 0.02)

  const sun = new T.DirectionalLight()
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.1, far: 34 })
  sun.shadow.bias = -0.00032
  sun.shadow.normalBias = 0.024
  sun.shadow.radius = 3
  const sky = new T.HemisphereLight()
  const reflected = new T.DirectionalLight('#ffe6d3')
  reflected.position.set(-2, 5, 6)
  scene.add(sun, sky, reflected)
  return (light: ReturnType<typeof daylight>) => {
    const { day, height, blue, phase } = light
    sun.position.set(-6 + phase * 12, 3.4 + height * 8, -9)
    sun.color.set('#ff9b55').lerp(new T.Color('#fff3dc'), blue)
    sun.intensity = day * (1.73 + 0.5 * height)
    reflected.intensity = day * (0.52 + 0.27 * blue)
    sky.color.set('#839ff5').lerp(new T.Color('#fff4ec'), day)
    sky.groundColor.set('#6a609e').lerp(new T.Color('#ffcdad'), day)
    sky.intensity = 0.56 + day * (0.61 + 0.45 * blue)
  }
}
