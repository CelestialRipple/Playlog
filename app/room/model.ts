import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Paint = string | T.Material
export type Parent = T.Object3D
export type Point = [number, number, number]
export const pi = Math.PI
export const tau = pi * 2
export const sides = [-1, 1]
export const ivory = '#fff4d8'
export const walnut = '#8d5035'
export const oak = '#cf8450'
export const honey = '#eeb369'

export function group(parent: Parent, x = 0, y = 0, z = 0, angle = 0) {
  const node = new T.Group()
  parent.add(node)
  node.position.set(x, y, z)
  node.rotation.y = angle
  return node
}

// Moving parts keep a local pivot. All the solid pieces between pivots are
// batched once so hundreds of little details cost only a few draw calls.
export function pivot(...args: Parameters<typeof group>) {
  const node = group(...args)
  node.userData.pivot = true
  return node
}

export function batch(
  root: Parent,
  material: T.Material = new T.MeshLambertMaterial({ vertexColors: true }),
) {
  root.updateMatrixWorld(true)
  const batches = new Map<Parent, T.BufferGeometry[]>()
  const solids: T.Mesh[] = []
  root.traverse((node) => {
    if (node instanceof T.Mesh && node.userData.paint) solids.push(node)
  })
  for (const mesh of solids) {
    let parent = mesh.parent!
    while (parent !== root && !parent.userData.pivot) parent = parent.parent!
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry
    geo.deleteAttribute('uv')
    geo.applyMatrix4(new T.Matrix4().copy(parent.matrixWorld).invert().multiply(mesh.matrixWorld))
    if (!geo.hasAttribute('color')) {
      const colors = new Float32Array(geo.attributes.position.count * 3)
      const color = new T.Color(mesh.userData.paint)
      for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
      geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    }
    if (!batches.has(parent)) batches.set(parent, [])
    batches.get(parent)!.push(geo)
    mesh.removeFromParent()
    if (mesh.geometry !== geo) mesh.geometry.dispose()
    if (!Array.isArray(mesh.material)) mesh.material.dispose()
  }
  for (const [parent, parts] of batches) {
    const merged = new T.Mesh(mergeGeometries(parts), material)
    parts.forEach((p) => p.dispose())
    merged.castShadow = merged.receiveShadow = true
    parent.add(merged)
  }
}

export function mesh(
  parent: Parent,
  geo: T.BufferGeometry,
  paint: Paint,
  x: number,
  y: number,
  z: number,
) {
  const solid = typeof paint === 'string'
  const node = new T.Mesh(geo, solid ? new T.MeshLambertMaterial() : paint)
  node.position.set(x, y, z)
  if (solid) node.userData.paint = paint
  node.receiveShadow = solid || paint instanceof T.MeshLambertMaterial
  parent.add(node)
  return node
}

export function box(
  parent: Parent,
  c: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, r > 0.09 ? 2 : 1, r) : new T.BoxGeometry(w, h, d)
  return mesh(parent, geo, c, x, y, z)
}

export function orb(parent: Parent, c: Paint, x: number, y: number, z: number, w: number, h = w, d = w) {
  const seg = Math.max(w, h, d) > 0.34 ? 24 : 14
  const node = mesh(parent, new T.SphereGeometry(1, seg, seg / 2), c, x, y, z)
  node.scale.set(w, h, d)
  return node
}

export function cyl(
  parent: Parent,
  c: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  base = r,
  n = 24,
) {
  return mesh(parent, new T.CylinderGeometry(r, base, h, n), c, x, y, z)
}

export function rim(
  parent: Parent,
  c: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  thick: number,
) {
  const node = mesh(parent, new T.TorusGeometry(r, thick, 8, r > 0.3 ? 48 : 24), c, x, y, z)
  node.rotation.x = pi / 2
  return node
}

export function pipe(parent: Parent, c: Paint, path: Point[], r: number) {
  const line = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)))
  return mesh(parent, new T.TubeGeometry(line, Math.max(6, path.length * 3), r, 7, false), c, 0, 0, 0)
}

export function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function panel(
  parent: Parent,
  map: T.Texture,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  lit = true,
) {
  const material = lit
    ? new T.MeshLambertMaterial({ map, alphaTest: 0.35 })
    : new T.MeshBasicMaterial({ map, alphaTest: 0.35 })
  return mesh(parent, new T.PlaneGeometry(w, h), material, x, y, z)
}

export function soft(
  parent: Parent,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  opacity = 0.42,
  color = '#65341e',
) {
  let map: T.Texture | undefined
  const root = routeRoot(parent)
  if (root.userData.softTexture) map = root.userData.softTexture
  else {
    map = painted(96, 96, (c) => {
      const g = c.createRadialGradient(48, 48, 0, 48, 48, 48)
      g.addColorStop(0, '#fff')
      g.addColorStop(0.5, 'rgba(255,255,255,.55)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, 96, 96)
    })
    root.userData.softTexture = map
  }
  const mat = new T.MeshBasicMaterial({ map, color, opacity, transparent: true, depthWrite: false })
  const o = new T.Mesh(new T.PlaneGeometry(w, d), mat)
  o.position.set(x, y, z)
  parent.add(o)
  o.rotation.x = -pi / 2
  return o
}
function routeRoot(node: Parent): Parent {
  while (node.parent) node = node.parent
  return node
}

export function disposeScene(root: Parent) {
  const textures = new Set<T.Texture>()
  const materials = new Set<T.Material>()
  root.traverse((node) => {
    if (node instanceof T.Mesh || node instanceof T.Points) {
      node.geometry.dispose()
      materials.add(node.material)
      if (node.material.map) textures.add(node.material.map)
    }
    if (node instanceof T.DirectionalLight) node.shadow.dispose()
  })
  textures.forEach((t) => t.dispose())
  materials.forEach((m) => m.dispose())
}
