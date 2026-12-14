import * as T from 'three'
import {
  box,
  cyl,
  group,
  mesh,
  orb,
  painted,
  panel,
  pivot,
  ivory,
  pi,
  tau,
  sides,
  type Parent,
} from './model'
import { controllers } from './controllers'

const black = '#272639'

function laptop(parent: Parent, mark: T.Texture) {
  const mac = pivot(parent)
  box(mac, '#bec5cc', 0, -0.096, -0.064, 1.124, 0.052, 0.649, 0.024)
  for (let row = 0; row < 5; row++)
    for (let col = 0; col < 13; col++) {
      box(mac, '#55566a', (col - 6) * 0.074, -0.065, 0.157 - row * 0.062, 0.066, 0.012, 0.052)
    }
  box(mac, '#9fa7b6', 0, -0.069, -0.25, 0.35, 0.006, 0.151)
  const display = group(mac, 0, 0.247, 0.316)
  display.rotation.x = 0.206
  box(display, '#e0e3e5', 0, 0, 0, 1.124, 0.694, 0.061, 0.03)
  box(display, black, 0, 0, -0.031, 1.099, 0.66, 0.008)
  box(display, '#779fce', 0, 0, -0.036, 1.05, 0.61, 0.006)
  panel(display, mark, 0, 0, 0.031, 0.198, 0.222)
  return mac
}

// A phone has much rounder corners in plan than along its thin metal rail.
function slab(
  parent: Parent,
  color: string,
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevel: number,
) {
  const shape = new T.Shape()
  const a = width / 2 - radius,
    b = height / 2 - radius,
    r = radius - bevel
  shape.absarc(a, b, r, 0, pi / 2, false)
  shape.absarc(-a, b, r, pi / 2, pi, false)
  shape.absarc(-a, -b, r, pi, pi * 1.5, false)
  shape.absarc(a, -b, r, pi * 1.5, tau, false)
  shape.closePath()
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  })
  geometry.translate(0, 0, -depth / 2 + bevel)
  return mesh(parent, geometry, color, 0, 0, 0)
}

function iPhone(parent: Parent, mark: T.Texture) {
  const phone = pivot(parent)
  const body = group(phone, 0, 0.11)
  const metal = '#879eb7'
  slab(body, metal, 0.369, 0.74, 0.048, 0.063, 0.007)
  slab(body, '#cbdef0', 0.357, 0.728, 0.009, 0.058, 0.003).position.z = 0.023
  const camera = group(body, -0.065, 0.25, 0.035)
  slab(camera, '#b6cde6', 0.212, 0.212, 0.026, 0.05, 0.007)
  function disc(x: number, y: number, z: number, r: number, d: number, color: string) {
    cyl(camera, color, x, y, z, r, d).rotation.x = pi / 2
  }
  for (const [x, y] of [
    [-0.048, 0.049],
    [-0.048, -0.049],
    [0.043, 0],
  ]) {
    disc(x, y, 0.022, 0.047, 0.022, metal)
    disc(x, y, 0.034, 0.043, 0.005, '#e5edfa')
    disc(x, y, 0.037, 0.039, 0.005, '#161928')
    disc(x, y, 0.04, 0.024, 0.002, '#283858')
    disc(x, y, 0.042, 0.016, 0.002, '#0e1221')
    orb(camera, '#799bd5', x - 0.012, y + 0.013, 0.044, 0.007, 0.005, 0.002)
  }
  disc(0.044, 0.072, 0.015, 0.02, 0.006, ivory)
  disc(0.044, -0.072, 0.015, 0.019, 0.006, black)
  disc(0.078, -0.052, 0.015, 0.004, 0.006, black)
  panel(body, mark, 0, 0, 0.028, 0.094, 0.105)
  for (const side of sides) {
    for (const end of sides) box(body, '#d7e4ed', side * 0.184, end * 0.278, 0, 0.003, 0.009, 0.036)
    for (let i = 0; i < 5; i++)
      cyl(body, '#33465d', side * (0.062 + i * 0.016), -0.37, 0, 0.004, 0.003, 0.004, 8)
  }
  box(body, black, 0, -0.37, 0, 0.066, 0.003, 0.017)
  for (const [s, y, h] of [
    [-1, 0.1, 0.105],
    [1, 0.104, 0.058],
    [1, 0.026, 0.058],
    [1, 0.191, 0.032],
  ])
    box(body, '#5c738f', s * 0.185, y, 0, 0.009, h, 0.017, 0.004)
  slab(body, '#111424', 0.359, 0.731, 0.009, 0.06, 0.003).position.z = -0.023
  const screen = painted(320, 664, (c) => {
    c.beginPath()
    c.roundRect(0, 0, 320, 664, 47)
    c.clip()
    const glow = c.createLinearGradient(0, 0, 246, 664)
    glow.addColorStop(0, '#214493')
    glow.addColorStop(0.43, '#88eff5')
    glow.addColorStop(0.45, '#3269ab')
    glow.addColorStop(0.96, '#90b8fa')
    c.fillStyle = glow
    c.fillRect(0, 0, 320, 664)
    c.fillStyle = '#0c1120'
    c.beginPath()
    c.roundRect(112, 11, 96, 26, 13)
    c.fill()
    c.fillStyle = '#fff'
    c.beginPath()
    c.roundRect(106, 650, 108, 5, 3)
    c.fill()
  })
  panel(body, screen, 0, 0, -0.028, 0.34, 0.709, false).rotation.y = pi
  return phone
}

export function gear(parent: Parent) {
  const mark = painted(128, 144, (c) => {
    c.fillStyle = '#7189a6'
    c.beginPath()
    c.moveTo(64, 40)
    c.bezierCurveTo(8, 10, -9, 86, 38, 132)
    c.bezierCurveTo(48, 143, 56, 127, 69, 131)
    c.bezierCurveTo(87, 139, 96, 141, 116, 98)
    c.bezierCurveTo(91, 87, 94, 61, 113, 51)
    c.bezierCurveTo(104, 33, 86, 31, 64, 40)
    c.fill()
    c.beginPath()
    c.ellipse(76, 19, 10, 21, 0.69, 0, tau)
    c.fill()
  })
  return { ...controllers(parent), iPhone: iPhone(parent, mark), Mac: laptop(parent, mark) }
}
