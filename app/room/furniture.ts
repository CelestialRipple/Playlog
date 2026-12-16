import { consoles } from './consoles'
import {
  box,
  orb,
  pivot,
  soft,
  cyl,
  pipe,
  honey,
  oak,
  walnut,
  sides,
  painted,
  panel,
  type Parent,
} from './model'
export { sofa } from './upholstery'
import { books } from './interior'
import { maple } from './textures'

function cane() {
  return painted(512, 128, (c) => {
    c.fillStyle = '#ad5d33'
    c.fillRect(0, 0, 512, 128)
    for (let j = 0; j < 8; j++) {
      for (let i = 0; i < 32; i++) {
        const x = i * 16,
          y = j * 16
        c.fillStyle = i % 2 ? '#80432b' : '#9b5933'
        c.fillRect(x + 3, y + 3, 9, 9)
        c.strokeStyle = '#ffcf7f'
        c.lineWidth = 3.5
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + 16, y + 16)
        c.moveTo(x + 16, y)
        c.lineTo(x, y + 16)
        c.stroke()
        c.fillStyle = '#db9252'
        c.fillRect(x, y, 3, 16)
        c.fillRect(x, y, 16, 3)
      }
    }
  })
}

const ink = '#232537'
export const display = { width: 3.8, height: 2.1375, y: 2.306, z: 0.129 }
export function television(parent: Parent) {
  const tv = pivot(parent)
  soft(tv, 0.26, 0.03, 0, 8.92, 2.39, 0.43, '#49373a')
  for (const x of [-2.1, 3.094]) {
    for (const a of sides) {
      const z = a * 0.388
      cyl(tv, walnut, x, 0.144, z, 0.117, 0.273, 0.084)
      cyl(tv, '#e9aa61', x, 0.068, z, 0.092, 0.059, 0.085)
      soft(tv, x, 0.028, z, 0.55, 0.49, 0.55)
    }
  }
  box(tv, '#aa6036', 0.496, 0.581, 0, 6.072, 0.669, 1.063, 0.114)
  box(tv, oak, 0.496, 0.279, 0, 6.123, 0.141, 1.111, 0.065)
  box(tv, oak, 0.496, 0.867, 0, 6.194, 0.112, 1.197, 0.043)
  box(tv, maple(), 0.496, 0.926, 0, 6.254, 0.17, 1.25, 0.078).castShadow = true
  box(tv, '#ffcf8b', 0.496, 0.973, 0.585, 6.161, 0.036, 0.05, 0.017)
  soft(tv, 0, 1.015, 0, 4.94, 0.98, 0.23, '#68422d')
  for (const a of sides)
    for (const b of sides) soft(tv, a * 1.68, 1.018, b * 0.36, 0.35, 0.32, 0.38, '#51302c')
  const weave = cane()
  for (const [x, w] of [
    [-1.783, 1.414],
    [2.557, 1.817],
  ]) {
    box(tv, '#f5bb72', x, 0.578, 0.514, w, 0.475, 0.131, 0.061)
    panel(tv, weave, x, 0.573, 0.581, w - 0.111, 0.348)
    const edge = x + (x < 0 ? 1 : -1) * (w / 2 - 0.177)
    orb(tv, '#8a492b', edge, 0.574, 0.583, 0.081, 0.081, 0.023)
    orb(tv, '#ffd381', edge, 0.582, 0.611, 0.057, 0.057, 0.044)
  }
  box(tv, '#683626', 0.29, 0.576, 0.529, 2.585, 0.481, 0.016)
  books(tv, -0.931, 0.336, 0.491, 7)
  box(tv, honey, -0.034, 0.578, 0.533, 0.075, 0.518, 0.109, 0.03)
  for (const [x, color] of [
    [0.405, '#ffdda1'],
    [1.2, '#fff1c9'],
  ] as const) {
    box(tv, color, x, 0.57, 0.542, 0.768, 0.428, 0.12, 0.052)
    box(tv, '#a76940', x, 0.584, 0.608, 0.233, 0.075, 0.044, 0.021)
    box(tv, '#ffbf66', x, 0.605, 0.642, 0.24, 0.061, 0.055, 0.026)
  }
  for (const a of sides) {
    for (const b of sides)
      pipe(
        tv,
        ink,
        [
          [a * 1.56, 1.282, 0],
          [a * 1.68, 1.03, b * 0.36],
        ],
        0.039,
      )
  }
  box(tv, '#282438', 0, display.y, 0, 4.016, 2.354, 0.232, 0.111)
  box(tv, '#101222', 0, display.y, 0.11, 3.907, 2.243, 0.034, 0.016)
  box(tv, '#626173', 0, 1.18, 0.129, 0.343, 0.028, 0.023, 0.009)
  orb(tv, '#8ce5c8', 1.74, 1.175, 0.116, 0.015)
  const devices = consoles(tv)
  return { tv, devices }
}
