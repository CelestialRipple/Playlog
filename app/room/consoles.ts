import * as T from 'three'
import {
  box,
  cyl,
  group,
  mesh,
  orb,
  painted,
  panel,
  pipe,
  pivot,
  soft,
  pi,
  sides,
  type Parent,
  type Point,
} from './model'

const black = '#111420',
  graphite = '#333743',
  silver = '#868d9e',
  shell = '#fcffff'
const light = (color: string) => new T.MeshBasicMaterial({ color })

// The shelf, screen and all four consoles share a single forward axis.
function onShelf(parent: Parent, x: number, z: number) {
  return pivot(parent, x, 1.013, z)
}

export function ps5Pro(parent: Parent, withDrive = false) {
  const unit = onShelf(parent, 2.735, -0.057)
  soft(unit, 0, 0.004, 0, 1.15, 1.32, 0.45)
  // Model in millimetres so the cover's 388 × 89 × 216 silhouette and
  // the narrow diagonal gap don't depend on the room's scale.
  const base = group(unit)
  base.scale.setScalar(1.745 / 388)
  cyl(base, '#b4bbc6', 0, 3, 0, 84, 6, 85, 64)
  cyl(base, black, 0, 6, 0, 78, 3)
  const body = group(base, 0, 7, 0)
  const halfWidth = (t: number) => 28 - 5.2 * Math.sin(pi * t) + 12.8 * t ** 3
  const center = (z: number) => 233 + 0.175 * z
  const shape = new T.Shape()
  shape.moveTo(-99, 13)
  shape.quadraticCurveTo(-99, 3, -90, 3)
  shape.lineTo(94, 3)
  shape.lineTo(94, 372)
  shape.lineTo(-74, 380)
  shape.bezierCurveTo(-91, 380, -99, 366, -99, 347)
  shape.closePath()
  const core = new T.ExtrudeGeometry(shape, {
    depth: 42,
    bevelSegments: 4,
    bevelSize: 3,
    bevelThickness: 3,
    curveSegments: 15,
  })
  core.rotateY(pi / 2)
  core.translate(-21, 0, 0)
  const v = core.getAttribute('position')
  for (let i = 0; i < v.count; i++) v.setX(i, (v.getX(i) * halfWidth(v.getY(i) / 388)) / 31)
  core.computeVertexNormals()
  const glossy = new T.MeshPhongMaterial({ color: '#1a1d29', specular: '#8a92aa', shininess: 23 })
  const chassis = mesh(body, core, glossy, 0, 0, 0)
  chassis.receiveShadow = chassis.castShadow = true
  for (const side of sides) {
    // Keep both cover edges straight in profile. The bulge is across
    // the thickness, and all three blades follow the same sloping seam.
    function plate(part: 'upper' | 'lower' | number) {
      const fin = typeof part === 'number'
      const sheet = new T.BoxGeometry(1, 1, 1, 1, fin ? 1 : 30, 28)
      const p = sheet.getAttribute('position')
      for (let i = 0; i < p.count; i++) {
        const a = fin ? p.getY(i) + 0.5 : 0.5 + 0.5 * Math.sin(pi * p.getY(i)),
          z = Math.sin(pi * p.getZ(i)),
          depth = z * (fin ? 102 : 108)
        const t = fin
          ? center(depth) + part * 10 + (a - 0.5) * 3.6
          : part === 'upper'
            ? T.MathUtils.lerp(center(depth) + 20, 385 + 3 * z, a)
            : a * (center(depth) - 20)
        const w = halfWidth(t / 388)
        const x = fin ? w - 1.1 + p.getX(i) * 9.7 : w + 1.1 + p.getX(i) * 5.3
        // Tiny radii on the four outer corners of each plate.
        const radius = fin ? 0 : 6.8
        const inset = Math.max(0, Math.abs(depth) - 108 + radius)
        const dy = radius - Math.sqrt(Math.max(0, radius ** 2 - inset ** 2))
        p.setXYZ(i, side * x, t + dy * (1 - 2 * a), depth)
      }
      // Mirror the solid, keeping the outward normals on both sides.
      if (side < 0) {
        const idx = sheet.index!
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i)
          idx.setX(i, idx.getX(i + 2))
          idx.setX(i + 2, a)
        }
      }
      sheet.computeVertexNormals()
      mesh(body, sheet, fin ? '#383b46' : shell, 0, 0, 0)
    }
    plate('lower')
    plate('upper')
    for (const offset of [-1, 0, 1]) plate(offset)
    const trim: Point[] = []
    for (let j = 0; j <= 20; j++) {
      const y = 269 + j * 4.65
      trim.push([side * (halfWidth(y / 388) - 3.6), y, 105.3])
    }
    pipe(body, light('#63bcff'), trim, 1.72)
  }
  if (withDrive) {
    // Optional disc drive on the lower right cover. The room keeps its digital unit.
    box(body, shell, 33.5, 102, 14, 39, 194, 186, 17)
    box(body, shell, 34, 101, 100, 30, 175, 19, 8)
    box(body, black, 39, 106, 110, 6, 145, 3, 1.4)
    box(body, '#6b7385', 39, 22, 109, 4, 10, 2, 1)
  }
  for (const y of [115, 141]) {
    box(body, silver, 0, y, 102.6, 7, 13, 2, 0.9)
    box(body, black, 0, y, 103.8, 4.3, 10.8, 1, 0.44)
  }
  box(body, '#646875', 0, 40, 102.6, 3.1, 18.8, 1.7, 0.8)
  orb(body, '#bfc7cc', 0, 24, 102.44, 1.93, 1.93, 0.58)
  return unit
}

export function xbox(parent: Parent) {
  const unit = onShelf(parent, 2.734, -0.079)
  soft(unit, 0, 0.006, 0, 1.43, 1.33)
  cyl(unit, black, 0, 0.034, 0, 0.364, 0.064)
  box(unit, '#262933', 0, 0.806, 0, 0.804, 1.527, 0.804, 0.033)
  // A concave green heat vent under a flush dark grille.
  const grille = painted(384, 384, (c) => {
    for (let x = 0; x < 10; x++)
      for (let y = 0; y < 10; y++) {
        const r = Math.hypot(x - 4.5, y - 4.5)
        const cx = 21 + x * 38,
          cy = 21 + y * 38
        c.beginPath()
        c.arc(cx, cy, 14, 0, pi * 2)
        c.fillStyle = '#090d14'
        c.fill()
        c.beginPath()
        c.arc(cx, cy - 3, 12, 0, pi * 2)
        c.fillStyle = `rgba(136,221,36,${Math.max(0.02, 1.16 - r * 0.203)})`
        c.fill()
      }
  })
  panel(unit, grille, 0, 1.571, 0, 0.753, 0.753, false).rotation.x = -pi / 2
  box(unit, '#090b10', -0.261, 0.505, 0.404, 0.022, 0.69, 0.01, 0.005)
  orb(unit, silver, -0.262, 0.114, 0.404, 0.022, 0.022, 0.007)
  box(unit, black, 0.227, 0.209, 0.405, 0.108, 0.044, 0.01)
  orb(unit, silver, 0.322, 0.211, 0.404, 0.018, 0.018, 0.007)
  orb(unit, light('#f5fdff'), -0.252, 1.409, 0.404, 0.063, 0.063, 0.008)
  for (const a of sides)
    box(unit, black, -0.252, 1.41, 0.413, 0.016, 0.117, 0.005).rotation.z = a * 0.708
  return unit
}

export function steamMachine(parent: Parent) {
  const unit = onShelf(parent, 2.782, -0.096)
  soft(unit, 0, 0.003, 0, 1.52, 1.52)
  for (const x of sides) for (const z of sides) cyl(unit, black, 0.32 * x, 0.021, 0.32 * z, 0.073, 0.043)
  box(unit, '#272b36', 0, 0.483, 0, 0.897, 0.889, 0.899, 0.03)
  box(unit, black, 0, 0.531, 0.446, 0.886, 0.779, 0.035, 0.013)
  box(unit, '#393f4a', 0, 0.545, 0.469, 0.88, 0.742, 0.021, 0.01)
  box(unit, light('#72dafa'), 0, 0.153, 0.464, 0.861, 0.019, 0.018, 0.007)
  for (const x of [-0.321, -0.181]) {
    box(unit, silver, x, 0.093, 0.454, 0.101, 0.044, 0.009)
    box(unit, black, x, 0.094, 0.461, 0.094, 0.038, 0.009)
    box(unit, '#748daa', x, 0.103, 0.468, 0.088, 0.011, 0.005)
  }
  box(unit, black, 0.044, 0.091, 0.453, 0.115, 0.015, 0.006)
  orb(unit, light('#aee8ff'), 0.232, 0.099, 0.455, 0.011)
  cyl(unit, silver, 0.348, 0.097, 0.451, 0.043, 0.015).rotation.x = pi / 2
  cyl(unit, graphite, 0.348, 0.097, 0.46, 0.033, 0.014).rotation.x = pi / 2
  const grille = painted(384, 384, (c) => {
    c.fillStyle = '#141820'
    for (let j = 0; j < 32; j++)
      for (let i = 0; i < 32; i++) {
        c.beginPath()
        c.arc(4 + i * 12 + (j % 2) * 5, 6 + j * 12, 4, 0, pi * 2)
        c.fill()
      }
  })
  for (const a of sides) panel(unit, grille, a * 0.45, 0.493, 0, 0.785, 0.758).rotation.y = (a * pi) / 2
  return unit
}
function switch2(parent: Parent) {
  const unit = onShelf(parent, 2.859, -0.11)
  soft(unit, 0, 0.004, 0, 1.83, 0.903)
  // Docked tablet with the Joy-Con 2 pair removed and fitted to the player's grip.
  box(unit, black, 0, 0.035, 0, 1.289, 0.071, 0.429, 0.026)
  box(unit, '#282e38', 0, 0.275, -0.144, 1.289, 0.529, 0.174, 0.068)
  box(unit, '#141823', 0, 0.414, 0, 1.421, 0.806, 0.113, 0.049)
  box(unit, '#1d2230', 0, 0.705, 0.055, 1.328, 0.135, 0.015, 0.007)
  box(unit, '#171b24', 0, 0.336, 0.142, 1.384, 0.596, 0.161, 0.072)
  box(unit, '#353b47', 0, 0.335, 0.206, 1.349, 0.568, 0.063, 0.031)
  const badge = painted(300, 140, (c) => {
    c.lineWidth = 11
    c.strokeStyle = c.fillStyle = '#d1d8da'
    c.beginPath()
    c.roundRect(17, 12, 103, 116, 32)
    c.stroke()
    c.fillRect(78, 12, 22, 116)
    c.beginPath()
    c.roundRect(88, 13, 35, 114, 19)
    c.fill()
    c.beginPath()
    c.arc(46, 49, 12, 0, pi * 2)
    c.fill()
    c.fillStyle = '#353b47'
    c.beginPath()
    c.arc(98, 85, 12, 0, pi * 2)
    c.fill()
    c.fillStyle = '#d1d8da'
    c.font = 'bold 157px sans-serif'
    c.fillText('2', 149, 126)
  })
  panel(unit, badge, 0.052, 0.345, 0.24, 0.585, 0.274)
  box(unit, light('#86db54'), -0.574, 0.555, 0.239, 0.058, 0.018, 0.008)
  for (const a of sides) {
    box(unit, a === 1 ? '#f7634a' : '#54bde5', a * 0.709, 0.656, 0, 0.013, 0.24, 0.066, 0.006)
    box(unit, silver, a * 0.458, 0.82, 0, 0.124, 0.015, 0.047, 0.006)
  }
  for (let i = -4; i <= 4; i++) box(unit, '#505764', i * 0.051, 0.818, 0, 0.022, 0.009, 0.057)
  return unit
}
export function consoles(parent: Parent) {
  return {
    psn: ps5Pro(parent),
    xbox: xbox(parent),
    steam: steamMachine(parent),
    switch: switch2(parent),
  }
}
