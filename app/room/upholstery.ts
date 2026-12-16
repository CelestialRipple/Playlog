import * as T from 'three'
import {
  box,
  cyl,
  orb,
  painted,
  pipe,
  pivot,
  sides,
  soft,
  tau,
  walnut,
  type Parent,
  type Point,
} from './model'
import { random } from './textures'

// Yarn runs both ways. Use the cushions' local UVs so the check follows
// the rolled corners when the chair turns.
function fabric(pattern: 'gingham' | 'linen') {
  const checked = pattern === 'gingham'
  const map = painted(384, 384, (c) => {
    const rnd = random(34)
    c.fillStyle = checked ? '#8bd5b6' : '#4bb89c'
    c.fillRect(0, 0, 384, 384)
    for (const rotate of [false, true]) {
      if (rotate) {
        c.translate(0, 384)
        c.rotate(-Math.PI / 2)
      }
      if (checked) {
        for (let i = 0; i < 384; i += 64) {
          c.fillStyle = '#12786740'
          c.fillRect(i, 0, 32, 384)
          c.fillStyle = '#fffdd379'
          c.fillRect(i + 10, 0, 3, 384)
          c.fillRect(i + 19, 0, 3, 384)
        }
      }
      for (let i = 0; i < 384; i += 3) {
        c.fillStyle = rnd() < 0.55 ? '#fffad525' : '#15675c20'
        c.fillRect(i, 0, 1.3, 384)
      }
    }
  })
  return new T.MeshLambertMaterial({ map })
}

function welt(root: Parent, side: number) {
  const seam: Point[] = []
  for (let i = 0; i <= 40; i++) {
    const a = (i * tau) / 40
    const curve = (n: number) => Math.sign(n) * Math.abs(n) ** 0.52
    seam.push([
      side * 1.485,
      0.846 + 0.287 * curve(Math.cos(a)),
      -0.091 + 0.746 * curve(Math.sin(a)),
    ])
  }
  pipe(root, '#1f846f', seam, 0.022)
  pipe(
    root,
    '#99e1b7',
    seam.map(([x, y, z]) => [x + side * 0.006, y + 0.018, z]),
    0.013,
  )
}

export function sofa(parent: Parent) {
  const root = pivot(parent)
  const textile = fabric('gingham')
  const linen = fabric('linen')
  soft(root, 0, 0.038, 0, 5.3, 3.05, 0.58, '#453345')
  box(root, walnut, 0, 0.31, -0.012, 2.75, 0.207, 1.72, 0.092)
  box(root, '#e6a05d', 0, 0.399, -0.012, 2.79, 0.093, 1.76, 0.041)
  box(root, '#1f7565', 0, 0.523, 0, 2.83, 0.26, 1.832, 0.12)
  box(root, '#358b75', 0, 1.135, -0.79, 2.75, 1.49, 0.522, 0.251).rotation.x = -0.113
  for (const a of sides) {
    for (const b of sides) {
      const x = 1.155 * a,
        z = 0.648 * b
      cyl(root, walnut, x, 0.166, z, 0.117, 0.289, 0.085).rotation.z = -a * 0.105
      cyl(root, '#d58a4c', x, 0.09, z, 0.098, 0.047, 0.089)
      soft(root, x, 0.029, z, 0.63, 0.51, 0.625)
    }
    box(root, linen, a * 1.231, 0.815, -0.118, 0.514, 0.818, 1.822, 0.218).castShadow = true
    box(root, '#74cdb0', a * 1.228, 1.162, -0.113, 0.571, 0.288, 1.803, 0.144)
    welt(root, a)
    const center = a * 0.492
    const back = box(root, textile, center, 1.431, -0.497, 1.018, 1.171, 0.507, 0.237)
    back.rotation.x = -0.152
    back.castShadow = true
    for (const b of sides) {
      orb(root, '#35947a', center + b * 0.214, 1.575, -0.275, 0.061, 0.061, 0.036)
      orb(root, '#bdedc7', center + b * 0.214, 1.583, -0.246, 0.033, 0.033, 0.012)
    }
    const seat = box(root, textile, center, 0.807, 0.198, 1.014, 0.404, 1.48, 0.177)
    seat.castShadow = true
    pipe(
      root,
      '#abe5c3',
      [
        [center - 0.456, 0.814, 0.866],
        [center - 0.356, 0.814, 0.937],
        [center + 0.353, 0.814, 0.937],
        [center + 0.454, 0.814, 0.866],
      ],
      0.014,
    )
  }
  return root
}
