import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { formats, type Format } from './spec.ts'

// One batched shell per format. The front and back artwork are printed onto
// the two parallel faces separately so CDN images need no WebGL upload.
export function shell(format: Format, plastic: T.Material) {
  const { width: w, height: h, depth: d } = formats[format]
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, hex: string, x = 0, y = 0, z = 0) {
    const geo = g.index ? g.toNonIndexed() : g
    if (geo !== g) g.dispose()
    geo.deleteAttribute('uv')
    geo.translate(x, y, z)
    const color = new T.Color(hex)
    const colors = new Float32Array(geo.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i)
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    parts.push(geo)
  }
  function box(
    color: string,
    width: number,
    height: number,
    depth: number,
    radius: number,
    x = 0,
    y = 0,
    z = 0,
  ) {
    add(
      radius
        ? new RoundedBoxGeometry(width, height, depth, 1, radius)
        : new T.BoxGeometry(width, height, depth),
      color,
      x,
      y,
      z,
    )
  }
  if (format === 'film') {
    // A continuous strip of acetate. The wallpaper is visible through both
    // rows of rounded perforations, including when viewed from the back.
    function outline<P extends T.Path>(
      p: P,
      x: number,
      y: number,
      w: number,
      h: number,
      r: number,
    ) {
      p.moveTo(x + r, y)
      p.lineTo(x + w - r, y)
      p.quadraticCurveTo(x + w, y, x + w, y + r)
      p.lineTo(x + w, y + h - r)
      p.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
      p.lineTo(x + r, y + h)
      p.quadraticCurveTo(x, y + h, x, y + h - r)
      p.lineTo(x, y + r)
      p.quadraticCurveTo(x, y, x + r, y)
      return p
    }
    const half = h / 2 - 1
    const film = outline(new T.Shape(), -68, -half, 136, half * 2, 6)
    for (const side of [-1, 1]) {
      for (let y = 10 - half; y <= half - 10; y += 14) {
        film.holes.push(outline(new T.Path(), side * 61 - 4.1, y - 3.25, 8.2, 6.5, 1.55))
      }
    }
    const edge = 0.58
    add(
      new T.ExtrudeGeometry(film, {
        depth: d - 2 * edge,
        bevelSize: edge,
        bevelThickness: edge,
        bevelSegments: 1,
        curveSegments: 2,
      }),
      '#513831',
      0,
      0,
      edge - d / 2,
    )
  } else if (format === 'vinyl') {
    // Mirror the cross section to form the spindle hole, raised label,
    // recessed playing surface and rounded outer lip on both sides.
    const face = [
      [2.5, 1.9],
      [3, d / 2],
      [41.5, d / 2],
      [43, 1.6],
      [89, 1.6],
      [90.5, 2.1],
      [92, 2.1],
      [w / 2, 1],
    ]
    const profile = [
      ...face.map(([r, z]) => new T.Vector2(r, -z)),
      ...face.map(([r, z]) => new T.Vector2(r, z)).reverse(),
    ]
    profile.push(profile[0])
    add(new T.LatheGeometry(profile, 112).rotateX(Math.PI / 2), '#24222d')
  } else if (format === 'disc') {
    // Closed annulus with a clear central opening and two bevelled rims.
    const profile = [
      [11.8, -1.5],
      [12.4, -2],
      [92, -2],
      [93, -1],
      [93, 1],
      [92, 2],
      [12.4, 2],
      [11.8, 1.5],
      [11.8, -1.5],
    ]
    add(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        96,
      ).rotateX(Math.PI / 2),
      '#cbd2e6',
    )
  } else if (format === 'red' || format === 'black') {
    const red = format === 'red'
    const body = red ? '#f23623' : '#343332'
    const seam = red ? '#ad241a' : '#161615'
    // Both halves have four rounded corners. The little step above the
    // sticker and the insertion mark are recessed into the front moulding.
    function outline() {
      const s = new T.Shape()
      s.moveTo(-50, 88.8)
      s.lineTo(50, 88.8)
      s.quadraticCurveTo(62.8, 88.8, 62.8, 76)
      s.lineTo(62.8, -76)
      s.quadraticCurveTo(62.8, -88.8, 50, -88.8)
      s.lineTo(-50, -88.8)
      s.quadraticCurveTo(-62.8, -88.8, -62.8, -76)
      s.lineTo(-62.8, 76)
      s.quadraticCurveTo(-62.8, 88.8, -50, 88.8)
      return s
    }
    const front = outline()
    const label = new T.Path()
    label.moveTo(-48, 76.5)
    label.lineTo(-20, 76.5)
    label.lineTo(-18, 80)
    label.lineTo(18, 80)
    label.lineTo(20, 76.5)
    label.lineTo(48, 76.5)
    label.quadraticCurveTo(55.5, 76.5, 55.5, 69)
    label.lineTo(55.5, -58)
    label.quadraticCurveTo(55.5, -65.5, 48, -65.5)
    label.lineTo(-48, -65.5)
    label.quadraticCurveTo(-55.5, -65.5, -55.5, -58)
    label.lineTo(-55.5, 69)
    label.quadraticCurveTo(-55.5, 76.5, -48, 76.5)
    const mark = new T.Path()
    mark.moveTo(-9.7, -72)
    mark.lineTo(9.7, -72)
    mark.lineTo(0, -80.3)
    mark.closePath()
    front.holes.push(label, mark)
    const back = outline()
    const slot = new T.Path()
    slot.moveTo(-55, -9)
    slot.lineTo(55, -9)
    slot.lineTo(55, -82)
    slot.lineTo(-55, -82)
    slot.closePath()
    back.holes.push(slot)
    const bevel = { bevelSegments: 2, bevelThickness: 1.2, bevelSize: 1.2, curveSegments: 5 }
    add(new T.ExtrudeGeometry(front, { ...bevel, depth: 4.9 }), body, 0, 0, 1.9)
    add(new T.ExtrudeGeometry(back, { ...bevel, depth: 4.9 }), body, 0, 0, -6.8)
    add(
      new T.ExtrudeGeometry(outline(), { depth: 1.6, bevelEnabled: false, curveSegments: 5 }),
      seam,
      0,
      0,
      -0.8,
    )
    box(seam, 113, 149, 1.2, 0, 0, 7, 6.2)
    box(red ? '#c32a19' : '#121210', 23, 11, 1, 0, 0, -76, 5.9)
    box('#241c1a', 112, 76, 1, 0, 0, -45, -5)
    for (let i = 0; i < 16; i++) {
      const x = (i - 7.5) * 6.8
      const length = i % 4 === 0 ? 55 : 49
      box('#dca74a', 5.1, length, 0.5, 0, x, -17 - length / 2, -5.7)
      box('#ffdf86', 4.9, 5, 0.3, 0, x, -24, -5.9)
      if (i) box(body, 1.55, 74, 2.5, 0, x - 3.4, -45, -6.7)
    }
  } else {
    const xbox = format === 'xbox'
    const epic = format === 'epic'
    box(epic ? '#17171e' : xbox ? '#065232' : '#172a45', w, h, d, 3)
    box(epic ? '#c3c5d7' : xbox ? '#77d953' : '#82c0e4', w + 0.1, h + 0.1, 1.7, 0.8)
    for (const side of [-1, 1]) {
      box(epic ? '#414251' : xbox ? '#22ad4c' : '#315476', w - 2, h - 2, 1.6, 0.8, 0, 0, side * 3.2)
    }
  }
  const geometry = mergeGeometries(parts)
  parts.forEach((part) => part.dispose())
  return new T.Mesh(geometry, plastic)
}
