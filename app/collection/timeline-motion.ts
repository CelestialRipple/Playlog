// The rail keeps the full scroll height. Mount just the viewport plus one
// neighbour in each direction so tabbing and reverse scrolling still work.
export function visibleRows(count: number, top: number, height: number, viewport: number) {
  if (!count || height <= 0 || viewport <= 0) return { start: 0, end: 0 }
  const step = height / count
  const start = Math.max(0, Math.min(count, Math.floor(-top / step) - 1))
  const end = Math.max(start, Math.min(count, Math.ceil((viewport - top) / step) + 1))
  return { start, end }
}

// At either end, move the focal point from the centre to the end row
// over the last row of scroll. No empty spacers are needed.
export function focalRow(
  count: number,
  top: number,
  step: number,
  viewport: number,
  scroll: number,
  remaining: number,
) {
  const middle = (viewport * 0.48 - top) / step - 0.5
  const weight = (distance: number) => Math.min(1, Math.max(0, distance / step))
  const index = Math.min(count - 1, Math.max(0, middle * weight(scroll)))
  return index + (count - 1 - index) * (1 - weight(remaining))
}

// The model turns towards the reader, faces forward near the centre, then
// turns away. Clamp both ends so a fast scroll never exposes the back label.
export function scrollPose(distance: number) {
  const t = Math.max(-1, Math.min(1, distance / 1.32))
  return { turn: Math.sin((t * Math.PI) / 2), focus: (1 - t * t) ** 2 }
}

// Only mounted, decoded models need a WebGL frame when the scroll pose changes.
export const timelineDraw = new WeakMap<HTMLElement, () => void>()
