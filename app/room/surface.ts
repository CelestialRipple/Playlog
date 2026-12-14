import * as T from 'three'
import { mesh, type Parent, type Paint, type Point } from './model'

// A grid in local coordinates with continuous UVs. Use a closed first axis
// for clothes, hair and other shaped rings, or leave it open for a patch.
export function surface(
  parent: Parent,
  paint: Paint,
  columns: number,
  rows: number,
  at: (u: number, v: number) => Point,
  {
    flip = false,
    wrap = false,
    tint,
  }: {
    flip?: boolean
    wrap?: boolean
    tint?: (u: number, v: number, position: Point) => T.Color
  } = {},
) {
  const stride = columns + 1
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    rgb: number[] = []
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++) {
      const u = j / columns,
        v = i / rows
      const p = at(u, v)
      xyz.push(...p)
      uv.push(u, v)
      if (tint) rgb.push(...tint(u, v, p).toArray())
      if (!i || !j) continue
      const c = i * stride + j,
        a = c - stride - 1
      if (flip) indices.push(a, c, a + 1, a, c - 1, c)
      else indices.push(a, a + 1, c, a, c, c - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  if (tint) geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  if (wrap) {
    const vector = new T.Vector3(),
      end = new T.Vector3()
    const normals = geo.attributes.normal
    for (let i = 0; i <= rows; i++) {
      const a = i * stride,
        b = a + columns
      vector.fromBufferAttribute(normals, a).add(end.fromBufferAttribute(normals, b)).normalize()
      for (const j of [a, b]) normals.setXYZ(j, vector.x, vector.y, vector.z)
    }
  }
  const item = mesh(parent, geo, paint, 0, 0, 0)
  item.castShadow = true
  return item
}

export function profile(points: Point[]) {
  const line = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
  return (t: number) => line.getPoint(t)
}
