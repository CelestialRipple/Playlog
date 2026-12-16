import * as T from 'three'
import { eyeLine } from './arrangement'
import {
  batch,
  group,
  mesh,
  orb,
  painted,
  pipe,
  pivot,
  pi,
  tau,
  sides,
  type Parent,
  type Point,
} from './model'
import { profile, surface } from './surface'

export const skin = '#ffd2ac'
const headHeight = 1.54
const mix = T.MathUtils.lerp
const honey = '#ffdf68'
const hairlight = new T.Color('#ffea86')
const hairshade = new T.Color('#efb646')
const cocoa = '#753e31'

function gold(y: number) {
  const top = T.MathUtils.smoothstep(y, -0.81, 0.85)
  return hairshade.clone().lerp(hairlight, Math.pow(top, 0.48))
}

// The crown wraps around the temples, then breaks into tapered points at the nape.
function bob(head: Parent) {
  surface(
    head,
    honey,
    144,
    36,
    (u, v) => {
      const a = tau * (u - 0.5)
      const side = T.MathUtils.smoothstep(Math.abs(a), 0.87, 1.14)
      const fringe = 1.23 + 0.024 * Math.sin(5 * a)
      const cut = 2.145 + 0.318 * (0.5 + 0.5 * Math.cos(16 * a)) ** 0.63
      const t = Math.min(1, v / 0.944)
      const theta = mix(0.003, mix(fringe, cut, side), t)
      const r =
        Math.sin(theta) * (1 + 0.109 * side * t ** 4) * (1 - 0.16 * Math.max(0, (v - 0.944) / 0.056))
      return [
        0.901 * r * Math.sin(a),
        0.862 * Math.cos(theta) + 0.044 * Math.max(0, v * 18 - 17),
        -0.053 + 0.904 * r * Math.cos(a),
      ]
    },
    { flip: true, wrap: true, tint: (_u, _v, p) => gold(p[1]) },
  )

  // Five distinct locks with rolled lower edges and a narrow centre wisp.
  const fringe = [
    [-0.941, -0.576, 0.065, 0.136, 0.06],
    [-0.558, -0.051, 0.156, 0.188, 0.052],
    [-0.047, 0.148, 0.22, 0.175, -0.084],
    [0.172, 0.579, 0.184, 0.151, -0.063],
    [0.594, 0.947, 0.139, 0.055, -0.035],
  ]
  for (const [index, [left, right, inner, outer, sweep]] of fringe.entries()) {
    surface(
      head,
      honey,
      18,
      24,
      (u, v) => {
        const t = Math.min((v * 24) / 22, 1)
        const edge = (Math.abs(u - 0.5) * 2) ** 10
        const wisp = index === 2
        const a = mix(left, right, u) + sweep * (1 - t) + (wisp ? 0.099 * t ** 4 * (1 - u) : 0)
        const y = mix(inner, outer, u) + (wisp ? 0.008 : 0.013) * edge
        const theta = mix(0.13, Math.acos(y / 0.865), t)
        const rounding = 0.097 * Math.max(0, v * 12 - 11) ** 1.7
        const r = Math.sin(theta) * (0.886 + (wisp ? 0.053 : 0.04) * t - 0.036 * edge * t) - rounding
        return [r * Math.sin(a), 0.866 * Math.cos(theta) + rounding * 0.26, -0.052 + r * Math.cos(a)]
      },
      {
        flip: true,
        tint: (u, v, p) => gold(p[1]).multiplyScalar(1 - 0.11 * Math.pow(Math.abs(u * 2 - 1), 8) * v),
      },
    )
  }

  // Separate swept locks curl under the jaw, framing the cheeks in profile.
  for (const side of sides) {
    for (const [i, shift] of [0, 0.158, 0.302].entries()) {
      const path = profile([
        [0.259, 0.774, 0.171],
        [0.593, 0.535, 0.368 - shift * 0.74],
        [0.727, 0.149, 0.462 - shift],
        [0.767, -0.31, 0.466 - shift],
        [0.677 + 0.016 * i, -0.648, 0.471 - shift],
        [0.46 + 0.074 * i, -0.872 + 0.028 * i, 0.557 - shift],
      ])
      surface(
        head,
        honey,
        24,
        32,
        (u, v) => {
          const a = tau * u,
            c = path(v)
          const width = 0.006 + Math.sin(pi * v) ** 0.65
          const x = (0.091 + 0.017 * i) * width * Math.sin(a)
          const z = (0.127 + 0.024 * i) * width * Math.cos(a)
          return [side * (c.x + x + 0.029 * i - 0.052 * z), c.y - 0.86 * x * v ** 3, c.z + z]
        },
        { flip: side === 1, wrap: true, tint: (_u, _v, p) => gold(p[1]).lerp(hairlight, 0.135) },
      )
    }
  }
}

function ear(head: Parent, side: number) {
  const base = pivot(head, 0.505 * side, 0.419, 0.052, side * 0.23)
  const shell = new T.Color('#efa547'),
    rim = new T.Color('#a06236')
  const peach = new T.Color('#ffd1aa'),
    cream = new T.Color('#fff0d4')
  const contour = profile([
    [0, 0.29, 0.26],
    [0.25, 0.27, 0.213],
    [0.6, 0.186, 0.138],
    [0.9, 0.082, 0.068],
    [0.976, 0.045, 0.033],
    [1, 0.001, 0.001],
  ])
  // Fold the forward face inwards; the rim and the inner ear share the same edge.
  surface(
    base,
    honey,
    56,
    28,
    (u, v) => {
      const a = tau * (u - 0.5),
        { x: t, y: w, z: d } = contour(v)
      const inset = Math.max(0, Math.cos(a) - 0.52)
      const lip = 1 - T.MathUtils.smoothstep(t, 0.783, 0.85674)
      return [
        side * 0.151 * t + w * Math.sin(a),
        0.785 * t,
        0.038 * t + d * (Math.cos(a) - 1.34 * inset * lip),
      ]
    },
    {
      wrap: true,
      tint: (u, v) => {
        const a = Math.abs(u - 0.5) * tau
        const inner = 1 - T.MathUtils.smoothstep(a, 0.731, 0.9)
        const velvet = peach.clone().lerp(cream, Math.pow(1 - v, 0.6))
        return shell
          .clone()
          .lerp(rim, 0.69 * (1 - T.MathUtils.smoothstep(a, 1.05, 1.38)) + 0.18 * v)
          .lerp(velvet, inner * (1 - T.MathUtils.smoothstep(v, 0.82, 0.9)))
      },
    },
  )
  return base
}

function radius(y: number) {
  const f = (y + 0.065) / 0.748
  return Math.pow(Math.max(0, 1 - f * f), f < 0 ? 0.33 : 0.47)
}
function front(x: number, y: number) {
  const r = radius(y)
  const q = (x / (0.788 * r)) ** 2
  return 0.038 + 0.787 * r * Math.sqrt(Math.max(0, 1 - q)) * (1 + 0.176 * q)
}

function drawEye(c: CanvasRenderingContext2D, glance = eyeLine.yaw) {
  const side = glance / eyeLine.yaw
  c.clearRect(0, 0, 288, 292)
  const outline = new Path2D()
  outline.moveTo(28, 260)
  outline.bezierCurveTo(3, 111, 56, 19, 148, 19)
  outline.bezierCurveTo(251, 19, 282, 117, 261, 251)
  outline.quadraticCurveTo(152, 269, 28, 260)
  outline.closePath()
  c.fillStyle = '#fffdfa'
  c.fill(outline)
  c.save()
  c.clip(outline)
  const blue = c.createLinearGradient(118, 20, 220, 256)
  blue.addColorStop(0, '#4b69e6')
  blue.addColorStop(1, '#739ef5')
  c.fillStyle = blue
  c.beginPath()
  c.ellipse(144 + 38 * side, 154, 89, 123, -0.08, 0, tau)
  c.fill()
  c.fillStyle = '#3055bf'
  c.beginPath()
  c.ellipse(144 + 49 * side, 152, 30, 43, -0.04, 0, tau)
  c.fill()
  c.restore()
  c.strokeStyle = '#664437'
  c.lineJoin = 'round'
  c.lineWidth = 16
  c.stroke(outline)
}

export function face(parent: Parent) {
  const head = pivot(parent, 0, headHeight, 0.073)
  const blush = new T.Color('#ff8d79'),
    peach = new T.Color(skin)
  surface(
    head,
    skin,
    80,
    52,
    (u, v) => {
      const a = tau * (u - 0.5)
      const y = -0.065 + 0.74799 * Math.sin((v - 0.5) * pi)
      const r = radius(y)
      return [
        0.788 * r * Math.sin(a),
        y,
        0.038 + 0.787 * r * Math.cos(a) * (1 + 0.176 * Math.sin(a) ** 2),
      ]
    },
    {
      wrap: true,
      tint: (_u, _v, [x, y, z]) => {
        const d = ((Math.abs(x) - 0.502) / 0.147) ** 2 + ((y + 0.445) / 0.146) ** 2
        return peach.clone().lerp(blush, z > 0 ? 0.58 * Math.exp(-d) : 0)
      },
    },
  )
  // Share one soft highlight across all the locks as the head turns towards the window.
  const hair = group(head)
  bob(hair)
  batch(hair, new T.MeshPhongMaterial({ vertexColors: true, specular: '#604a31', shininess: 11 }))
  const ears = sides.map((side) => ear(head, side))
  const eyes = pivot(head, 0, eyeLine.y, 0)
  const map = painted(288, 292, drawEye)
  const paint = new T.MeshLambertMaterial({ map, alphaTest: 0.35 })
  let lastGlance = eyeLine.yaw
  for (const side of sides) {
    const eye = surface(eyes, paint, 14, 10, (u, v) => {
      const x = side * 0.363 + (u - 0.5) * 0.354,
        y = (v - 0.5) * 0.361
      return [x, y, front(x, y + eyeLine.y) + 0.012]
    })
    eye.castShadow = false
  }
  const nose = new T.ConeGeometry(0.081, 0.228, 3)
  nose.rotateY(pi)
  mesh(head, nose, '#ff7955', 0, -0.182, 0.823)
  const relaxed = pivot(head),
    happy = pivot(head)
  const smile: Point[] = []
  for (let i = 0; i <= 8; i++) {
    const a = (i * pi) / 8,
      x = -0.151 * Math.cos(a),
      y = -0.395 - 0.09 * Math.sin(a)
    smile.push([x, y, front(x, y) + 0.007])
  }
  pipe(relaxed, cocoa, smile, 0.016)
  for (const p of [smile[0], smile[8]]) orb(relaxed, cocoa, ...p, 0.016)
  for (const side of sides) {
    const lid: Point[] = []
    for (let i = 0; i <= 12; i++) {
      const a = (i * pi) / 12,
        x = 0.36 * side - 0.131 * Math.cos(a),
        y = -0.124 + 0.077 * Math.sin(a)
      lid.push([x, y, front(x, y) + 0.014])
    }
    pipe(happy, cocoa, lid, 0.023)
    for (const point of [lid[0], lid[12]]) orb(happy, cocoa, ...point, 0.023)
  }
  surface(
    happy,
    cocoa,
    24,
    12,
    (u, v) => {
      const x = (u - 0.5) * 0.351
      const width = Math.sin(pi * u) ** 0.68
      const y = -0.37 + (0.022 * v - 0.163 * (1 - v)) * width
      return [x, y, front(x, y) + 0.012]
    },
    {
      tint: (u, v) => {
        const pink = T.MathUtils.smoothstep(0.39 - (u - 0.5) ** 2 * 2 - v, 0, 0.085)
        return new T.Color('#743339').lerp(new T.Color('#ff8684'), pink)
      },
    },
  )
  // Keep the eyelids on the curved cheek as the eye closes.
  const blink = (openness: number) => {
    eyes.scale.y = openness
    eyes.position.z = 0.023 * (1 - openness ** 2)
  }
  function expression(joy: number, glance = eyeLine.yaw) {
    // Both eyes share this canvas. Redraw only if the layout changes.
    if (lastGlance !== glance) {
      drawEye(map.image.getContext('2d'), glance)
      map.needsUpdate = true
      lastGlance = glance
    }
    happy.visible = joy > 0.37
    eyes.visible = relaxed.visible = !happy.visible
  }
  expression(0)
  return { head, blink, ears, expression }
}
