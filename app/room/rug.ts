import * as T from 'three'
import { mesh, painted, pi, tau, pivot, type Parent } from './model'
import { random } from './textures'

// The binding, embroidery and loops are painted in the same UV space.
// The actual profile has thickness, so the edge catches low evening light.
function matFace() {
  return painted(1024, 1024, (c) => {
    const rnd = random(64)
    c.translate(512, 512)
    const ring = (r: number, width: number, color: string) => {
      c.strokeStyle = color
      c.lineWidth = width
      c.beginPath()
      c.arc(0, 0, r, 0, tau)
      c.stroke()
    }
    c.fillStyle = '#4ba799'
    c.fillRect(-512, -512, 1024, 1024)
    ring(471, 58, '#fff0c1')
    ring(444, 5, '#e5be7f')
    ring(493, 5, '#e4b479')
    ring(421, 25, '#358883')
    ring(362, 104, '#66bda9')
    ring(314, 6, '#ffefbd')
    ring(300, 7, '#308a80')
    ring(176, 220, '#83cbb3')
    ring(70, 146, '#83cbb3')
    for (let i = 0; i < 36; i++) {
      c.rotate(tau / 36)
      c.fillStyle = i % 2 ? '#fff0bc' : '#fffbde'
      c.beginPath()
      c.moveTo(0, -398)
      for (const s of [1, -1]) {
        const y = s === 1 ? -398 : -330
        c.quadraticCurveTo(s * 5, y + s * 29, s * 26, -364)
        c.quadraticCurveTo(s * 5, y + s * 39, 0, y + s * 68)
      }
      c.fill()
      c.beginPath()
      c.arc(0, -364, 6.5, 0, tau)
      c.fillStyle = i % 2 ? '#ffad57' : '#e98958'
      c.fill()
      c.beginPath()
      c.arc(32, -364, 4, 0, tau)
      c.fillStyle = '#e3f6c6'
      c.fill()
      c.strokeStyle = '#d8985e'
      c.lineWidth = 6
      c.beginPath()
      c.arc(0, -506, 54, 0.77, pi - 0.77)
      c.stroke()
    }
    c.setLineDash([9, 7])
    ring(421, 4, '#9ee6cb')
    ring(286, 4, '#e5f5cf')
    c.setLineDash([])
    for (let i = 7; i < 505; i += 5) {
      ring(i, 2, '#64493612')
      ring(i + 2, 1.5, '#fffad929')
    }
    for (let i = 0; i < 44000; i++) {
      c.fillStyle = rnd() < 0.5 ? '#37261919' : '#fffcee39'
      c.fillRect(rnd() * 1024 - 512, rnd() * 1024 - 512, 2.5, 1.5)
    }
  })
}

export function wovenRug(parent: Parent) {
  const mat = pivot(parent)
  // A single piece with a rolled lip and planar UV coordinates across the top.
  const paths = [
    [0.975, 0.018],
    [0.992, 0.014],
    [1, 0.003],
    [0.997, -0.003],
  ]
  const positions = [0, 0.018, 0],
    uv = [0.5, 0.5],
    faces = []
  for (const [k, [r, y]] of paths.entries()) {
    for (let i = 0; i <= 96; i++) {
      const a = (i * tau) / 96
      const x = r * Math.cos(a),
        z = r * Math.sin(a)
      positions.push(x, y, z)
      uv.push(0.5 + x / 2, 0.5 - z / 2)
      const j = 1 + i + k * 97
      if (!i) continue
      if (!k) faces.push(0, j, j - 1)
      else faces.push(j - 98, j - 97, j, j - 98, j, j - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const rug = mesh(mat, geo, new T.MeshLambertMaterial({ map: matFace() }), 0, 0, 0)
  rug.castShadow = true
  return (p: number) => {
    mat.scale.set(3.93 - 1.11 * p, 1, 3.01 + 0.42 * p)
    mat.position.set(-0.38 + 0.26 * p, 0, 0.44 - 0.33 * p)
  }
}
