import { consoles } from './consoles'
import { box, orb, pivot, soft, cyl, pipe, honey, oak, walnut, sides, type Parent } from './model'
import { books } from './interior'

export function sofa(parent: Parent) {
  const root = pivot(parent)
  const teal = '#309887',
    mint = '#63c7a8',
    dark = '#226c65'
  soft(root, 0, 0.035, 0, 6.6, 3.37, 0.62)
  box(root, dark, 0, 0.402, 0, 2.75, 0.43, 1.77, 0.185)
  box(root, teal, 0, 0.565, 0, 2.8, 0.36, 1.81, 0.162)
  box(root, teal, 0, 1.11, -0.765, 2.71, 1.51, 0.492, 0.235).rotation.x = -0.088
  for (const a of sides) {
    for (const b of sides) {
      cyl(root, walnut, 1.12 * a, 0.17, b * 0.603, 0.11, 0.31, 0.085).rotation.z = -a * 0.08
      soft(root, 1.12 * a, 0.03, b * 0.603, 0.6, 0.5)
    }
    box(root, '#4ab499', a * 1.234, 0.826, -0.127, 0.48, 0.69, 1.692, 0.226)
    box(root, '#6acbb1', a * 1.232, 1.08, -0.127, 0.504, 0.317, 1.72, 0.156)
    box(root, mint, a * 0.499, 1.435, -0.5, 1.0, 1.14, 0.518, 0.247).rotation.x = -0.164
    box(root, '#6ecfb2', a * 0.5, 0.809, 0.19, 1.0, 0.394, 1.458, 0.181)
    for (const b of sides) orb(root, teal, a * 0.499 + b * 0.215, 1.72, -0.26, 0.053, 0.053, 0.026)
  }
  return root
}

const ink = '#232537'
export const display = { width: 3.8, height: 2.1375, y: 2.306, z: 0.129 }
export function television(parent: Parent) {
  const tv = pivot(parent)
  soft(tv, 0.26, 0.03, 0, 8.92, 2.39, 0.56)
  for (const x of [-2.1, 3.094]) {
    for (const a of sides) cyl(tv, walnut, x, 0.14, a * 0.382, 0.107, 0.25, 0.078)
  }
  box(tv, walnut, 0.496, 0.577, 0, 6.089, 0.69, 1.056, 0.062)
  box(tv, oak, 0.496, 0.285, 0, 6.103, 0.117, 1.082, 0.044)
  box(tv, honey, 0.496, 0.924, 0, 6.234, 0.172, 1.23, 0.063)
  box(tv, oak, 0.496, 0.867, 0.006, 6.227, 0.092, 1.226, 0.028)
  for (const x of [-1.777, 2.56]) {
    box(tv, '#ecab67', x, 0.586, 0.534, x > 0 ? 1.85 : 1.437, 0.488, 0.111, 0.045)
    box(tv, '#c88448', x, 0.586, 0.599, 0.45, 0.112, 0.08, 0.034)
    box(tv, honey, x, 0.595, 0.624, 0.409, 0.078, 0.087, 0.034)
  }
  box(tv, '#713d30', 0.29, 0.58, 0.533, 2.595, 0.48, 0.012)
  books(tv, -0.916, 0.332, 0.497, 7)
  box(tv, oak, -0.025, 0.588, 0.53, 0.077, 0.543, 0.154)
  box(tv, oak, 0.799, 0.572, 0.54, 1.568, 0.439, 0.081, 0.032)
  box(tv, honey, 0.799, 0.593, 0.599, 0.34, 0.079, 0.074, 0.03)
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
  orb(tv, '#8ce5c8', 1.74, 1.175, 0.116, 0.015)
  const devices = consoles(tv)
  return { tv, devices }
}
