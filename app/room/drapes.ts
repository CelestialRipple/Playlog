import * as T from 'three'
import { windowDepth } from './arrangement'
import { plankHeight } from './curve'
import { box, cyl, group, mesh, orb, pipe, pivot, rim, sides, tau, type Parent } from './model'
import { surface } from './surface'

// Each rail follows the same curved edge as the last row of floorboards.
function rail(scene: Parent, color: string, y: number, z: number, h: number, d: number) {
  const g = new T.BoxGeometry(40, h, d, 128)
  const position = g.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    position.setY(i, position.getY(i) + plankHeight(x, -windowDepth))
  }
  g.computeVertexNormals()
  mesh(scene, g, color, 0, y, -windowDepth + z)
}

function curtain(parent: Parent, side: number) {
  const drape = pivot(parent)
  const knot = group(drape, 0, 1.46, 0)
  const bottom = pivot(knot)
  const ochre = new T.Color('#e5a35d')
  const linen = new T.Color('#fff2cb')
  const fold = new T.Color('#d99769')
  const trim = new T.Color('#54a88c')
  const inner = new T.Color('#fff9dd')
  for (const lower of [true, false]) {
    const part = lower ? bottom : knot
    surface(
      part,
      '#fff',
      48,
      50,
      (u, v) => {
        const t = lower ? 1 - v : v
        const width = 0.155 + (lower ? 0.47 * t : 1.91 * Math.pow(t, 0.69))
        const wave = Math.cos(tau * (4 * u + 0.06 * t))
        const x = side * ((u - 0.5) * 2 * width - (lower ? 0.019 : 0.86) * t ** 2)
        // Extend the top fold beyond the frame when a phone tilts back.
        const y = lower ? -1.35 * t + 0.04 * t * wave : 6.2 * t + 3 * Math.max(0, (t - 0.62) / 0.38) ** 3
        const z = (0.069 + 0.077 * Math.sqrt(t)) * wave + 0.036 + 0.2 * Math.sin(3.14 * t)
        return [x, y, z]
      },
      {
        flip: side < 0,
        tint: (u, v) => {
          const pleat = 0.5 + 0.5 * Math.cos(tau * 4 * u)
          const warp = Math.round(u * 48)
          const hem = Math.round(v * 50)
          let yarn = warp % 12 === 4 ? inner : linen
          if (warp === 47 || warp === 1) yarn = ochre
          if (lower && (hem === 3 || hem === 9 || hem === 6)) yarn = trim
          return yarn.clone().lerp(fold, 0.17 * (1 - pleat))
        },
      },
    )
  }
  const loop = cyl(knot, '#2f8a78', 0, 0, 0.041, 0.202, 0.155, 0.197)
  loop.scale.z = 0.88
  for (const s of sides) rim(knot, '#ffe39b', 0, 0.069 * s, 0.041, 0.199, 0.018).scale.y = 0.88
  pipe(
    knot,
    '#bc782c',
    [
      [0, 0, 0.211],
      [-side * 0.14, -0.09, 0.284],
      [-side * 0.186, -0.264, 0.303],
    ],
    0.023,
  )
  orb(knot, '#ffe2a1', -side * 0.185, -0.249, 0.303, 0.055)
  cyl(knot, '#f3af42', -side * 0.185, -0.375, 0.303, 0.033, 0.19, 0.095)
  return { drape, bottom }
}

export function bayWindow(scene: Parent) {
  rail(scene, '#8f4e35', 0.097, 0.033, 0.244, 0.33)
  rail(scene, '#d18350', 0.157, 0.09, 0.121, 0.277)
  rail(scene, '#914c2c', 0.224, 0.06, 0.048, 0.36)
  rail(scene, '#efad6b', 0.28, 0.084, 0.09, 0.433)
  rail(scene, '#ffe0a3', 0.315, 0.087, 0.033, 0.444)
  for (const x of [-15, -10.6, -6.22, -2.33, 1.63, 5.93, 10.25, 14.75]) {
    const post = group(scene, x, plankHeight(x, -windowDepth), -windowDepth)
    box(post, '#a95635', 0, 5.32, 0, 0.164, 10, 0.25, 0.03)
    box(post, '#e4a36c', 0, 5.32, 0.12, 0.132, 10, 0.06, 0.017)
    box(post, '#ffdaa2', -0.046, 5.32, 0.151, 0.023, 10, 0.013)
    box(post, '#79472e', 0, 0.346, 0.064, 0.21, 0.06, 0.28, 0.015)
  }
  const panels = sides.map((side) => curtain(scene, side))
  return {
    layout(width: number, p: number) {
      const x = Math.min(8, width / 2) - 0.21 + 0.62 * p
      panels.forEach(({ drape }, i) => {
        drape.position.set(sides[i] * x, plankHeight(x, -windowDepth), -windowDepth + 0.43)
        drape.scale.x = 1 - 0.38 * p
      })
    },
    flutter(t: number) {
      panels.forEach(({ bottom }, i) => {
        bottom.rotation.z = 0.033 * Math.sin(1.38 * t + i) + 0.011 * Math.sin(2.1 * t)
        bottom.rotation.x = -0.047 * (1 + Math.cos(1.09 * t + i))
      })
    },
  }
}
