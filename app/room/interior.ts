import { windowDepth } from './arrangement'
import { box, group, ivory, pi, panel, type Parent } from './model'
import { parquet } from './textures'

const spines = ['#de6951', '#287f74', '#f9cf69', '#97cac4', '#fff1c5', '#67909d']

export function books(parent: Parent, x: number, y: number, z: number, count: number) {
  for (let i = 0; i < count; i++) {
    const h = [0.39, 0.47, 0.42, 0.5, 0.46, 0.38][i % 6]
    const book = group(parent, x + i * 0.11, y, z)
    box(book, spines[i % 6], 0, h / 2, 0, 0.109, h, 0.29, 0.014)
    for (const s of [0.16, 0.75]) box(book, ivory, 0, h * s, 0.146, 0.075, 0.022, 0.008)
  }
}

export function interior(parent: Parent) {
  const floor = parquet()
  floor.repeat.set(8, 4)
  panel(parent, floor, 0, 0, 12 - windowDepth, 48, 24).rotation.x = -pi / 2
}
