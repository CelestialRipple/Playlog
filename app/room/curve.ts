import { seaLens } from './arrangement.ts'

// World units. Only bend the outer edges and the run up to the glass.
// The furniture, its contact shadows and the front of the TV stay on one plane.
export function plankHeight(x: number, z: number) {
  const edge = Math.max(0, Math.abs(x) - 4.4)
  const near = Math.max(0, z - 3.8)
  const back = Math.min(1, Math.max(0, (-z - 2.95) / 1.37))
  const front = Math.min(1, near / 2)
  const crossfall = 0.012 * x * x * (back * back + front * front)
  return -Math.min(1.5, crossfall + 0.044 * edge ** 2 + 0.038 * near ** 2)
}

// Distance from the glass, not from the moving eye. Keep the reflection
// pass flat and sample its unbent coordinates before rolling the coast.
export const rollOcean = `
float seaDrop(vec3 worldPoint) {
  float scale = max(.72, 1. - worldPoint.z / ${seaLens.toFixed(1)});
  float distanceFade = max(0., 1. - 1. / scale);
  float x = worldPoint.x / scale;
  return scale * min(1.6, .014 * x*x + .11 * distanceFade*distanceFade);
}
`
