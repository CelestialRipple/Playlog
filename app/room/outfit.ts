import * as T from 'three'
import { cyl, group, orb, pipe, pivot, rim, pi, tau, sides, type Parent, type Point } from './model'
import { skin } from './portrait'
import { profile, surface } from './surface'

const cotton = '#bde6fd'
const royal = '#5078d2'
const velvet = '#da2448'
const wine = '#a51538'
const brass = '#ffbf42'

// Each ring is [height, half width, half depth]. The flared hem sits
// over the thighs, with tighter gathers above and below the belt.
function tunic(torso: Parent) {
  const cut = profile([
    [0.034, 0.43, 0.378],
    [0.064, 0.469, 0.406],
    [0.237, 0.314, 0.272],
    [0.311, 0.333, 0.279],
    [0.46, 0.358, 0.282],
    [0.58, 0.313, 0.226],
    [0.647, 0.156, 0.15],
  ])
  surface(
    torso,
    cotton,
    64,
    25,
    (u, v) => {
      const a = tau * u,
        { x: y, y: w, z: d } = cut(v)
      const fold = 1 + (0.025 + 0.066 * (1 - v) ** 6) * Math.cos(9 * a)
      const hem = (1 - v) ** 4
      return [
        w * Math.sin(a) * fold,
        y + hem * (0.038 * Math.cos(7 * a) + 0.102 * Math.max(0, Math.cos(a))),
        d * Math.cos(a) * fold * (1 - 0.19 * Math.max(0, -Math.cos(a))),
      ]
    },
    { wrap: true },
  )
  cyl(torso, skin, 0, 0.705, 0, 0.155, 0.36)
  orb(torso, royal, 0, 0.6, 0.167, 0.242, 0.163, 0.09)
  pipe(
    torso,
    '#f5ffff',
    [
      [-0.237, 0.558, 0.19],
      [-0.145, 0.468, 0.25],
      [0, 0.43, 0.277],
      [0.145, 0.468, 0.25],
      [0.237, 0.558, 0.19],
    ],
    0.011,
  )
  cyl(torso, '#393952', 0, 0.25, 0, 0.338, 0.077, 0.343, 36).scale.z = 0.853
  rim(torso, brass, 0, 0.25, 0.292, 0.063, 0.014).rotation.x = 0
  orb(torso, '#393952', 0, 0.25, 0.292, 0.059, 0.044, 0.017)
  // A stitched pocket opening marks the start of the pickup motion.
  pipe(
    torso,
    '#77a6d7',
    [
      [-0.356, 0.204, 0.074],
      [-0.384, 0.175, 0.13],
      [-0.341, 0.19, 0.211],
    ],
    0.012,
  )
}

function cloak(torso: Parent) {
  const cape = pivot(torso, 0, 0.65, 0)
  const outline = profile([
    [0, 0.216, 0.207],
    [-0.076, 0.418, 0.33],
    [-0.208, 0.495, 0.395],
    [-0.41, 0.539, 0.436],
    [-0.643, 0.635, 0.513],
  ])
  const cloth = new T.MeshLambertMaterial({ color: velvet, side: T.DoubleSide })
  surface(cape, cloth, 64, 22, (u, v) => {
    const { x: y, y: w, z: d } = outline(v)
    const a = (u - 0.5) * (4.65 - 0.95 * v)
    const fold = 1 + (0.036 + 0.06 * v) * Math.cos(8 * a + 0.19)
    return [
      w * Math.sin(a) * fold,
      y + v ** 3 * (0.035 * Math.cos(7 * a) + 0.043 * a * a),
      -d * Math.cos(a) * fold + 0.023,
    ]
  })
  // Stand collar and overlapping folds, fastened just below the chin.
  rim(torso, wine, 0, 0.677, 0.012, 0.222, 0.073).scale.y = 0.91
  for (const s of sides) {
    const fold = orb(torso, velvet, s * 0.16, 0.648, 0.008, 0.254, 0.079, 0.272)
    fold.rotation.z = s * 0.07
    pipe(
      torso,
      velvet,
      [
        [s * 0.086, 0.619, 0.266],
        [s * 0.267, 0.607, 0.19],
        [s * 0.402, 0.537, 0.062],
        [s * 0.46, 0.43, -0.008],
      ],
      0.049,
    )
    orb(torso, brass, s * 0.079, 0.62, 0.281, 0.064, 0.034, 0.031).rotation.z = s * 0.144
  }
  orb(torso, '#ffdf74', 0, 0.617, 0.298, 0.04)
  return cape
}

export function blouseSleeve(parent: Parent) {
  const puff = profile([
    [0, 0.109, 0.1],
    [0.145, 0.16, 0.14],
    [0.428, 0.18, 0.153],
    [0.554, 0.157, 0.14],
    [0.628, 0.105, 0.104],
  ])
  surface(
    parent,
    cotton,
    40,
    18,
    (u, v) => {
      const a = tau * u,
        { x: z, y: w, z: h } = puff(v)
      const pleat = 1 + 0.046 * Math.cos(7 * a)
      return [w * pleat * Math.cos(a), h * pleat * Math.sin(a), z]
    },
    { wrap: true },
  )
  orb(parent, royal, 0, 0, 0.084, 0.138, 0.115, 0.091)
  orb(parent, skin, 0, 0, 0.753, 0.098, 0.098, 0.157)
  const frill = profile([
    [0.569, 0.136, 0],
    [0.623, 0.112, 0],
    [0.73, 0.193, 0],
    [0.753, 0.17, 0],
    [0.704, 0.09, 0],
  ])
  surface(
    parent,
    '#c9ebff',
    48,
    13,
    (u, v) => {
      const a = tau * u,
        { x: z, y: r } = frill(v)
      const wave = Math.cos(a * 7) * Math.sin(pi * v)
      return [(r + 0.021 * wave) * Math.cos(a), (r + 0.021 * wave) * Math.sin(a), z + 0.02 * wave]
    },
    { wrap: true },
  )
}

function leg(seated: Parent, s: number) {
  const thigh = group(seated, 0.2 * s, 0.04, 0.117, s * 0.091)
  // The rings turn through the seated knee. The outside goes over the
  // kneecap while the inside follows the much shorter crease behind it.
  const outside = profile([
    [0.16, 0.14, -0.06],
    [0.19, 0.174, 0.19],
    [0.201, 0.185, 0.446],
    [0.205, 0.164, 0.637],
    [0.206, 0.106, 0.743],
    [0.207, 0.022, 0.794],
    [0.204, -0.07, 0.796],
    [0.186, -0.138, 0.765],
    [0.13, -0.174, 0.73],
  ])
  const inside = profile([
    [0, -0.127, -0.06],
    [0, -0.14, 0.158],
    [0, -0.144, 0.274],
    [0, -0.124, 0.342],
    [0, -0.105, 0.369],
    [0, -0.096, 0.384],
    [0, -0.108, 0.406],
    [0, -0.144, 0.433],
    [0, -0.174, 0.47],
  ])
  const trousers = (u: number, t: number): Point => {
    const a = tau * u
    const front = outside(t),
      back = inside(t)
    const fold = 1 + (0.012 + 0.032 * t ** 4) * Math.cos(8 * a)
    const mix = (1 + fold * Math.cos(a)) / 2
    return [
      front.x * Math.sin(a) * fold,
      T.MathUtils.lerp(back.y, front.y, mix),
      T.MathUtils.lerp(back.z, front.z, mix),
    ]
  }
  // Follow the zigzag with the mesh itself so there is no second layer
  // of fabric flickering over the curved knee at narrow viewing angles.
  const blue = new T.Color(royal),
    ice = new T.Color('#bedcff')
  surface(
    thigh,
    royal,
    48,
    32,
    (u, v) => {
      const row = Math.round(v * 32)
      const crest = 1 - Math.abs(((u * 8) % 2) - 1)
      const top = 0.489 + 0.198 * crest,
        bottom = top + 0.081
      if (row < 18) return trousers(u, (top * row) / 18)
      if (row === 18) return trousers(u, top - 0.001)
      if (row <= 22) return trousers(u, T.MathUtils.lerp(top, bottom, (row - 19) / 3))
      if (row === 23) return trousers(u, bottom + 0.001)
      return trousers(u, T.MathUtils.lerp(bottom, 1, (row - 23) / 9))
    },
    { wrap: true, flip: true, tint: (_, v) => (v * 32 >= 19 && v * 32 <= 22 ? ice : blue) },
  )
  const cuff = '#4769bb'
  cyl(thigh, cuff, 0, -0.181, 0.6, 0.139, 0.056, 0.13)
  rim(thigh, cuff, 0, -0.199, 0.6, 0.121, 0.013)
  // Only the stocking and shoe swing, leaving the cuff above the calf.
  const shin = pivot(thigh, 0, -0.199, 0.6)
  const sock = profile([
    [0.088, -0.349, 0],
    [0.091, -0.228, 0],
    [0.112, -0.138, 0],
    [0.111, -0.057, 0],
    [0.1, 0.088, 0],
  ])
  surface(
    shin,
    '#f7f9ff',
    24,
    14,
    (u, v) => {
      const { x: r, y } = sock(v)
      return [r * Math.sin(u * tau), y, r * Math.cos(u * tau)]
    },
    { wrap: true },
  )
  orb(shin, '#f7f9ff', 0, -0.337, 0.023, 0.104, 0.103, 0.126)
  const shoe = group(shin, 0, -0.397, 0.098)
  const plum = '#904159'
  orb(shoe, '#533638', 0, -0.068, 0, 0.159, 0.054, 0.246)
  orb(shoe, plum, 0, -0.008, 0.068, 0.162, 0.106, 0.185)
  orb(shoe, plum, 0, 0, -0.106, 0.143, 0.114, 0.136)
  orb(shoe, '#f4ebf6', 0, 0.068, 0.017, 0.118, 0.047, 0.121)
  pipe(
    shoe,
    plum,
    [
      [-0.127, 0.028, 0.077],
      [-0.09, 0.09, 0.07],
      [0, 0.116, 0.062],
      [0.09, 0.09, 0.07],
      [0.127, 0.028, 0.077],
    ],
    0.016,
  )
  orb(shoe, brass, s * 0.139, 0.04, 0.075, 0.021)
  return shin
}

function makeTail(seated: Parent) {
  const tail = pivot(seated, -0.226, 0.021, -0.216)
  const path = new T.CatmullRomCurve3([
    new T.Vector3(0, 0, 0),
    new T.Vector3(-0.36, 0.066, -0.117),
    new T.Vector3(-0.583, 0.118, -0.099),
    new T.Vector3(-0.735, 0.283, -0.157),
    new T.Vector3(-0.87, 0.328, -0.289),
    new T.Vector3(-1.023, 0.332, -0.38),
  ])
  const n = 36
  const { normals, binormals } = path.computeFrenetFrames(n, false)
  const tip = new T.Color('#bc652f'),
    fur = new T.Color('#ffcf54')
  surface(
    tail,
    '#ffcf54',
    24,
    n,
    (u, v) => {
      const i = Math.round(v * n),
        a = u * tau
      const r = (0.079 + 0.035 * v) * Math.sqrt(1 - T.MathUtils.smoothstep(v, 0.869, 1))
      const p = path.getPointAt(v)
      p.addScaledVector(normals[i], r * Math.cos(a)).addScaledVector(binormals[i], r * Math.sin(a))
      return [p.x, p.y, p.z]
    },
    {
      wrap: true,
      tint: (u, v) =>
        fur.clone().lerp(tip, T.MathUtils.smoothstep(v + 0.044 * Math.cos(u * tau * 6), 0.747, 0.884)),
    },
  )
  return tail
}

export function outfit(seated: Parent, torso: Parent) {
  orb(torso, royal, 0, 0.042, 0.005, 0.364, 0.179, 0.246)
  tunic(torso)
  return { cape: cloak(torso), tail: makeTail(seated), feet: sides.map((s) => leg(seated, s)) }
}
