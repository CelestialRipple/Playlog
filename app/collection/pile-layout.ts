import { formats, type formatFor } from './spec.ts'

export type Piece = ReturnType<typeof formatFor>
export type PileInput =
  | { type: 'start'; pieces: Piece[]; aspect: number; still: boolean }
  | { type: 'pull'; index: number; x: number; y: number }
  | { type: 'shake'; direction: number }
  | { type: 'tick'; steps: number }

// Dimensions are in millimetres. Digital collectibles keep their label
// aspect ratio with the longer edge set to half the diameter of a disc.
export function sizeOf(kind: Piece) {
  if (kind === 'disc') return { w: 120, h: 120, d: 1.2 }
  if (kind === 'red' || kind === 'black') return { w: 21, h: 31, d: 3 }
  const { width, height } = formats[kind]
  const long = Math.max(width, height)
  return { w: (width * 60) / long, h: (height * 60) / long, d: 1 }
}

// A shallow box has two overlapping depths. A small number of pieces
// straddle both, transferring forces between the front and back rows.
export function depthOf(i: number) {
  const t = (i * 0.61803398875) % 1
  return t < 0.49 ? 0 : t < 0.59 ? 1 : 2
}

export function tank(pieces: Piece[], aspect: number, still = false) {
  const area = pieces.reduce((sum, kind) => {
    const { w, h } = sizeOf(kind)
    return sum + w * h * (kind === 'disc' ? Math.PI / 4 : 1)
  }, 0)
  const surface = Math.max(260000, area / 0.83)
  let width = Math.sqrt(surface * aspect)
  if (still) {
    const order = packed(pieces, width)
    const top = order.reduce((v, b) => Math.max(v, b.y + sizeOf(pieces[b.i]).h / 2), 0)
    // Fit all rows without autoplay, including a partial final row.
    width = Math.max(width, (top * aspect) / 0.9)
    return { width, height: width / aspect }
  }
  return { width, height: surface / width }
}

export function packed(pieces: Piece[], width: number) {
  let x = 0,
    y = 0,
    row = 0
  const order = pieces.map((_, i) => i).sort((a, b) => sizeOf(pieces[b]).h - sizeOf(pieces[a]).h)
  return order.map((i) => {
    const { w, h } = sizeOf(pieces[i])
    if (x + w > width) {
      x = 0
      y += row
      row = 0
    }
    x += w
    row = Math.max(row, h)
    return { i, x: x - w / 2, y: y + row / 2 }
  })
}

// Test the actual footprint in object space. Prefer the visible surface
// over a closer centre behind it. Give tiny cartridges a touch margin.
export function hitTest(
  pieces: Piece[],
  points: Float32Array,
  x: number,
  y: number,
  margin: number,
) {
  let selected = -1,
    best = Infinity
  for (let i = 0; i < points.length / 3; i++) {
    const dx = x - points[3 * i],
      dy = y - points[3 * i + 1]
    const { w, h } = sizeOf(pieces[i])
    if (Math.abs(dx) > w + h + margin || Math.abs(dy) > w + h + margin) continue
    const angle = points[3 * i + 2],
      c = Math.cos(angle),
      s = Math.sin(angle)
    const r = Math.hypot(dx, dy)
    if (pieces[i] === 'disc' && r < 7.5) continue
    const edge =
      pieces[i] === 'disc'
        ? r - w / 2
        : Math.max(Math.abs(c * dx + s * dy) - w / 2, Math.abs(c * dy - s * dx) - h / 2)
    if (edge > margin) continue
    const score = edge > 0 ? edge : -depthOf(i) - 1
    if (score <= best) {
      selected = i
      best = score
    }
  }
  return selected
}
