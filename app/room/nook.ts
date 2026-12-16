import * as T from 'three'
import {
  box,
  cyl,
  group,
  ivory,
  mesh,
  oak,
  orb,
  pipe,
  pivot,
  rim,
  soft,
  tau,
  walnut,
  type Parent,
} from './model'
import { plankHeight } from './curve'
import { surface } from './surface'
import { maple } from './textures'

function rubberPlant(parent: Parent) {
  const pot = pivot(parent)
  soft(pot, 0, 0.022, 0, 1.68, 1.52, 0.48, '#463445')
  soft(pot, 0, 0.023, 0, 1.13, 1.12, 0.56)
  cyl(pot, '#c3683e', 0, 0.09, 0, 0.428, 0.14, 0.397)
  cyl(pot, '#e0834e', 0, 0.398, 0, 0.51, 0.574, 0.368)
  cyl(pot, ivory, 0, 0.46, 0, 0.48, 0.124, 0.445)
  rim(pot, '#f7a86d', 0, 0.686, 0, 0.493, 0.065)
  cyl(pot, '#6b3b2a', 0, 0.687, 0, 0.481, 0.027)
  const crown = pivot(pot, 0, 0.676, 0)
  // Each leaf has a curved central vein and a folded, closed underside.
  for (let i = 0; i < 9; i++) {
    const leaf = group(crown, 0, 0, 0, i * 2.4 + 0.67)
    const h = 0.26 + 0.098 * i
    const reach = 0.91 - 0.055 * i
    const lift = 0.049 + 0.097 * i
    const length = 0.83 - 0.048 * i
    pipe(
      leaf,
      '#678c33',
      [
        [0, -0.01, 0],
        [0.02, h * 0.72, reach * 0.11],
        [0, h, reach * 0.39],
      ],
      0.026,
    )
    const spine = (v: number) => h + lift * v + 0.31 * Math.sin(v * Math.PI)
    const deep = new T.Color(i % 2 ? '#19704e' : '#298658')
    const tip = new T.Color(i % 2 ? '#80bb41' : '#bad854')
    surface(
      leaf,
      '#5cab44',
      16,
      16,
      (u, v) => {
        const r = Math.sin(Math.PI * v) ** 0.54
        const x = Math.cos(u * tau) * r
        return [
          0.344 * x,
          spine(v) + 0.085 * x * x + 0.037 * Math.sin(u * tau) * r,
          0.39 * reach + v * length,
        ]
      },
      {
        wrap: true,
        tint: (u, v) =>
          deep
            .clone()
            .lerp(tip, 0.12 + 0.76 * v)
            .multiplyScalar(1 - 0.23 * Math.cos(u * tau)),
      },
    )
    pipe(
      leaf,
      '#badb72',
      Array.from({ length: 7 }, (_, j) => {
        const v = j / 8
        return [0, spine(v) + 0.039 * Math.sin(Math.PI * v) ** 0.54, 0.39 * reach + v * length]
      }),
      0.011,
    )
  }
  return { pot, crown }
}

function teaTable(parent: Parent) {
  const table = pivot(parent)
  soft(table, 0, 0.031, 0, 2.47, 2.03, 0.43)
  for (let i = 0; i < 3; i++) {
    const foot = group(table, 0, 0, 0, 0.28 + (tau * i) / 3)
    cyl(foot, oak, 0, 0.413, 0.45, 0.102, 0.878, 0.069).rotation.x = -0.23
    cyl(foot, walnut, 0, 0.064, 0.536, 0.073, 0.092, 0.07).rotation.x = -0.23
    soft(foot, 0, 0.03, 0.536, 0.45, 0.4)
  }
  cyl(table, oak, 0, 0.814, 0, 0.796, 0.12, 0.737, 48)
  rim(table, '#b16a38', 0, 0.815, 0, 0.747, 0.035)
  cyl(table, maple(true), 0, 0.91, 0, 0.831, 0.116, 0.831, 48).castShadow = true
  rim(table, '#f2b773', 0, 0.913, 0, 0.828, 0.055)
  const book = group(table, 0.29, 0.985, 0.136, 0.32)
  soft(book, 0, -0.013, 0, 0.94, 1.08, 0.36)
  for (const offset of [0, 0.091]) box(book, '#28867e', 0, offset, 0, 0.548, 0.033, 0.704, 0.013)
  box(book, ivory, -0.014, 0.045, 0, 0.522, 0.088, 0.651, 0.022)
  box(book, '#1e736d', -0.248, 0.046, 0, 0.068, 0.124, 0.699, 0.033)
  box(book, '#fce695', 0, 0.111, 0, 0.247, 0.006, 0.115)
  box(book, '#da5349', 0.052, 0.036, 0.356, 0.088, 0.018, 0.13)
  const tea = group(table, -0.304, 0.968, -0.105, -0.24)
  soft(tea, 0, 0.003, 0, 0.93, 0.86)
  cyl(tea, ivory, 0, 0.039, 0, 0.309, 0.062, 0.234, 32)
  rim(tea, ivory, 0, 0.062, 0, 0.298, 0.021)
  const glaze = new T.MeshPhongMaterial({ color: '#efa331', specular: '#846042', shininess: 35 })
  const cup = cyl(tea, glaze, 0, 0.224, 0, 0.224, 0.317, 0.163, 32)
  cup.castShadow = cup.receiveShadow = true
  cyl(tea, '#fff2cb', 0, 0.241, 0, 0.213, 0.041, 0.205, 32)
  rim(tea, ivory, 0, 0.38, 0, 0.21, 0.021)
  cyl(tea, '#6c3120', 0, 0.379, 0, 0.193, 0.012, 0.193, 32)
  mesh(tea, new T.TorusGeometry(0.109, 0.036, 8, 24), '#fabc46', -0.226, 0.239, 0)
  orb(tea, '#ffeaca', -0.045, 0.389, 0.057, 0.083, 0.009, 0.033)
  const swirls = [0, 1].map(() =>
    pipe(
      tea,
      new T.MeshBasicMaterial({ color: '#fffee8', transparent: true, depthWrite: false }),
      [
        [0, 0, 0],
        [0.05, 0.119, 0],
        [-0.023, 0.262, 0.01],
        [0.04, 0.385, 0],
      ],
      0.014,
    ),
  )
  return { table, swirls }
}

export function readingNook(parent: Parent) {
  const { pot, crown } = rubberPlant(parent)
  const { table, swirls } = teaTable(parent)
  return {
    layout(width: number, portrait: number) {
      const p = portrait
      const x = -Math.max(4.42 - 1.82 * p, Math.min(5.75, width * 0.5 - 0.89))
      pot.scale.setScalar(0.853 - 0.255 * p)
      const z = -1.73 - 0.55 * p
      pot.position.set(x, plankHeight(x, z), z)
      const tx = Math.min(5.78, width * 0.5 - 0.865) - 0.54 * p
      const tz =
        2.58 + 1.31 * p + 0.773 * (1 - p) * (1 - T.MathUtils.smoothstep(width, 10.42, 12.5))
      table.position.set(tx, plankHeight(tx, tz), tz)
      table.scale.setScalar(0.754 + 0.218 * p)
    },
    tick(time: number) {
      crown.rotation.z = 0.024 * Math.sin(time * 1.5)
      crown.rotation.x = 0.018 * Math.cos(time * 1.19)
      swirls.forEach((curl, i) => {
        const f = (time * 0.51 + 0.51 * i + 0.17) % 1
        curl.position.set(0.084 * (i ? -1 : 1) + 0.066 * Math.sin(f * tau), 0.43 + 0.365 * f, 0)
        curl.scale.setScalar(0.445 + 0.58 * f)
        curl.rotation.y = f * 2 + 0.53 * i
        const steam = curl.material as T.MeshBasicMaterial
        steam.opacity = 0.61 * Math.sin(Math.PI * f)
      })
    },
  }
}
