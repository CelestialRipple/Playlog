import * as T from 'three'
import { box, cyl, group, ivory, mesh, pi, pivot, tau, type Parent, type Point } from './model'
import { surface } from './surface'

function pebble(parent: Parent, c: string, x: number, y: number, z: number, w: number, h = w, d = w) {
  const node = mesh(parent, new T.SphereGeometry(1, 14, 9), c, x, y, z)
  node.scale.set(w, h, d)
  return node
}

// A folded leaf blade with alternating cuts along both edges.
function frond(parent: Parent, angle: number, reach: number, lift: number, light: boolean) {
  const leaf = group(parent, 0, 0, 0, angle)
  const base = new T.Color(light ? '#2e8d43' : '#0d6844')
  const tip = new T.Color(light ? '#d0ef53' : '#81da42')
  const at = (u: number, t: number): Point => {
    const side = 2 * u - 1
    const cut = (side > 0 ? [7, 15, 22, 26] : [10, 18, 24]).includes(Math.round(t * 30))
    const width = 0.254 * Math.sin(pi * t) ** 0.66 * (cut ? 0.61 : 1)
    const gap = width * side
    return [reach * t + Math.abs(gap) * 0.38, lift * t + 2.46 * t * (1 - t) - 0.59 * Math.abs(gap), gap]
  }
  for (const flip of [false, true]) {
    surface(leaf, '#fff', 6, 30, at, {
      flip,
      tint: (u, t) =>
        base
          .clone()
          .lerp(tip, Math.min(1, 0.82 * t ** 1.27 + (u === 0.5 ? 0.29 : 0)))
          .multiplyScalar((flip ? 0.94 : 1.04) * (1 - 0.18 * Math.abs(2 * u - 1))),
    })
  }
}

export function palm(parent: Parent) {
  const at = (t: number) => 0.52 * t * (2 - t)
  for (let i = -2; i < 12; i++) {
    const t = i / 12,
      x = at(t)
    const band = group(parent, x, t * 2.36, 0)
    band.rotation.z = -0.43 * (1 - t)
    const r = 0.177 - 0.086 * t
    cyl(band, i % 2 ? '#cf803e' : '#e1954b', 0, 0.08, 0, r * 0.87, 0.21, r, 12)
    cyl(band, '#9d542c', 0, -0.006, 0, r, 0.036, r * 0.95, 12)
    cyl(band, '#ffc474', 0, 0.012, 0, r, 0.017, r, 12)
  }
  const crown = pivot(parent, at(1), 2.32, 0)
  for (let i = 0; i < 6; i++)
    frond(crown, -0.074 + (i * tau) / 6, 1.32 - (i % 2) * 0.213, -0.71 + 0.183 * Math.cos(3 * i), false)
  for (let i = 0; i < 5; i++)
    frond(crown, 0.22 + (i * tau) / 5, 1.18 - 0.12 * (i % 2), 0.088 + 0.228 * Math.sin(i * 4), true)
  for (let i = 0; i < 3; i++) {
    const a = i * 2.094 + 1.04
    pebble(
      crown,
      i === 0 ? '#bc6d2b' : '#904923',
      0.17 * Math.cos(a),
      -0.203,
      0.217 * Math.sin(a),
      0.154,
      0.187,
      0.155,
    )
  }
  return crown
}

function fruitTree(root: Parent, x: number, z: number, size: number) {
  const tree = group(root, x, 0, z, x * 1.8)
  tree.scale.setScalar(size)
  cyl(tree, '#7d3d2e', 0, 0.24, 0, 0.064, 0.52, 0.129, 10)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    pebble(tree, '#287348', 0.21 * Math.sin(a), 0.469, 0.21 * Math.cos(a), 0.241, 0.211, 0.24)
    pebble(
      tree,
      '#61ae39',
      0.183 * Math.sin(a + 0.46),
      0.648,
      0.183 * Math.cos(a + 0.46),
      0.264,
      0.235,
      0.234,
    )
  }
  pebble(tree, '#aad93e', 0, 0.845, 0, 0.34, 0.25, 0.34)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    const apple = group(tree, 0.41 * Math.sin(a), 0.545 + (i % 2) * 0.211, 0.41 * Math.cos(a), a)
    pebble(apple, '#fc442b', 0, 0, 0, 0.087, 0.09, 0.082)
    pebble(apple, '#ffe495', -0.031, 0.028, 0.072, 0.021, 0.024, 0.012)
    pebble(apple, '#0e834d', 0.046, 0.095, 0, 0.065, 0.025, 0.024).rotation.z = 0.61
  }
}

function pine(root: Parent, x: number, z: number, size: number) {
  const tree = group(root, x, 0, z)
  tree.scale.setScalar(size)
  cyl(tree, '#63392a', 0, 0.22, 0, 0.057, 0.42, 0.084, 9)
  for (let i = 0; i < 3; i++) {
    const r = 0.33 - i * 0.06
    surface(
      tree,
      ['#105c54', '#198154', '#51b349'][i],
      24,
      6,
      (u, v) => {
        const a = u * tau,
          w = r * Math.pow(1 - v, 0.67) * (0.94 + 0.075 * Math.cos(6 * a))
        return [
          Math.sin(a) * w,
          0.236 + i * 0.221 + 0.49 * v - 0.035 * Math.sin(a * 6) * (1 - v),
          Math.cos(a) * w,
        ]
      },
      { wrap: true },
    )
  }
}

function beacon(root: Parent) {
  const tower = group(root, 0, 0, 0, -0.47)
  cyl(tower, '#254257', 0, 0.059, 0, 0.27, 0.118, 0.285)
  for (let i = 0; i < 4; i++)
    cyl(
      tower,
      i % 2 ? '#fff5dc' : '#ec432c',
      0,
      0.222 + i * 0.223,
      0,
      0.219 - 0.023 * i,
      0.225,
      0.242 - 0.023 * i,
    )
  box(tower, '#1c697b', 0, 0.236, 0.235, 0.112, 0.22, 0.039, 0.022)
  for (let i = 0; i < 2; i++)
    pebble(tower, '#1b3952', 0, 0.472 + i * 0.384, 0.201 - i * 0.044, 0.042, 0.06, 0.022)
  cyl(tower, '#26475b', 0, 1.021, 0, 0.243, 0.066, 0.223)
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8
    cyl(tower, '#26475b', 0.221 * Math.sin(a), 1.103, 0.221 * Math.cos(a), 0.01, 0.116, 0.01, 5)
  }
  const rail = mesh(tower, new T.TorusGeometry(0.222, 0.012, 5, 24), '#26475b', 0, 1.153, 0)
  rail.rotation.x = pi / 2
  cyl(tower, '#ffe086', 0, 1.176, 0, 0.13, 0.25)
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5
    cyl(tower, '#26475b', 0.13 * Math.sin(a), 1.17, 0.13 * Math.cos(a), 0.014, 0.24, 0.014, 5)
  }
  cyl(tower, '#b32c26', 0, 1.304, 0, 0.196, 0.05, 0.199)
  cyl(tower, '#fc522d', 0, 1.39, 0, 0.044, 0.139, 0.196)
  pebble(tower, '#ffd76f', 0, 1.483, 0, 0.045)
}

export function island(root: Parent, lighthouse: boolean) {
  // Concentric shallow water, a rolled sand lip, earth and spring turf.
  pebble(root, '#b3f9eb', 0, 0.006, 0, 1.86, 0.018, 0.94)
  pebble(root, '#62e6da', 0, 0.015, 0, 1.8, 0.019, 0.88)
  pebble(root, '#fffbce', 0, 0.025, 0, 1.694, 0.027, 0.83)
  pebble(root, '#ffd079', 0, 0.019, 0, 1.605, 0.135, 0.793)
  const shelf = group(root, 0.07, 0.105, -0.123)
  cyl(shelf, '#cc8241', 0, 0.106, 0, 0.95, 0.212, 1.015, 32).scale.z = 0.561
  pebble(shelf, '#96d540', 0, 0.212, 0, 0.993, 0.101, 0.59)
  const grove = group(shelf, 0, 0.295, 0)
  if (lighthouse) beacon(grove)
  else fruitTree(grove, 0, 0, 0.89)
  pine(grove, 0.413, -0.107, 0.99)
  pine(grove, -0.52, -0.089, 0.68)
  fruitTree(grove, 0.708, 0.123, 0.63)
  fruitTree(grove, -0.667, 0.164, 0.514)
  for (let i = 0; i < 9; i++)
    pebble(
      shelf,
      i % 2 ? '#83b940' : '#48a256',
      0.83 * Math.sin(1.63 * i),
      0.257,
      0.46 * Math.cos(1.63 * i),
      0.14,
      0.12,
      0.135,
    )
  for (const side of [-1, 1]) {
    const rock = group(root, side * 1.21, 0.023, 0.24)
    pebble(rock, '#827678', 0, 0, 0, 0.169, 0.19, 0.197)
    pebble(rock, '#a69483', side * 0.122, 0, 0.12, 0.154, 0.112, 0.157)
  }
}

export function sailboat(root: Parent) {
  pebble(root, '#d4ffff', 0, 0.004, 0, 0.465, 0.032, 0.15)
  const ship = pivot(root, 0, 0.018, 0, 0.28)
  pebble(ship, '#c76b3d', 0, 0.064, 0, 0.358, 0.112, 0.136)
  pebble(ship, '#ffb653', 0, 0.115, 0, 0.37, 0.062, 0.145)
  pebble(ship, ivory, 0, 0.142, 0, 0.379, 0.037, 0.154)
  cyl(ship, '#90503a', 0, 0.491, 0, 0.014, 0.735, 0.014, 8)
  for (const side of [-1, 1]) {
    const width = side < 0 ? 0.311 : 0.241
    surface(
      ship,
      side < 0 ? ivory : '#ff7938',
      8,
      7,
      (u, v) => [
        side * (0.026 + u * width * (1 - v)),
        0.193 + 0.565 * v + 0.064 * u * (1 - v) - 0.094 * v * (side === 1 ? 1 : 0),
        0.095 * Math.sin(u * pi) * (1 - v),
      ],
      { flip: side < 0 },
    )
  }
  surface(ship, '#f5442d', 7, 2, (u, v) => [
    -0.196 * (1 - u),
    0.809 + 0.111 * u * (v - 0.5) + 0.012 * Math.sin(u * tau),
    0.03 * Math.cos(u * pi),
  ])
  return ship
}

export function cloud(parent: Parent) {
  // Billows share a low, soft base and rise independently on top.
  const shade = new T.Color('#e7f5ff'),
    cream = new T.Color('#fffcf0')
  for (const [x, z, w, h] of [
    [-0.66, 0, 0.251, 0.132],
    [-0.423, 0.025, 0.31, 0.254],
    [-0.087, 0, 0.35, 0.421],
    [0.231, 0.036, 0.28, 0.267],
    [0.494, 0, 0.311, 0.113],
    [-0.096, 0.162, 0.293, 0.185],
  ]) {
    surface(
      parent,
      '#fff',
      18,
      10,
      (u, v) => {
        const a = u * tau,
          b = (v - 0.5) * pi
        return [
          x + w * Math.sin(a) * Math.cos(b),
          (v < 0.5 ? 0.079 : h) * Math.sin(b),
          z + w * 0.78 * Math.cos(a) * Math.cos(b),
        ]
      },
      {
        wrap: true,
        tint: (_, v) =>
          shade
            .clone()
            .lerp(cream, v)
            .multiplyScalar(1.73 - 0.61 * v),
      },
    )
  }
}
export function cape(parent: Parent) {
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 0.491
    pebble(
      parent,
      i % 2 ? '#299689' : '#35977b',
      x,
      0,
      Math.cos(i * 2) * 0.346,
      0.623,
      0.238 + 0.274 * Math.cos(x),
      0.46,
    )
  }
}

export function gull(root: Parent) {
  return [-1, 1].map((side) => {
    const wing = pivot(root)
    for (const flip of [false, true])
      surface(
        wing,
        '#246b79',
        8,
        2,
        (u, v) => [u * side, 0.256 * Math.sin(pi * u) + (0.14 * v - 0.08) * (1 - u * u), 0.08 * u],
        { flip },
      )
    return wing
  })
}
