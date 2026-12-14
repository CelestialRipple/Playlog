import { printFilm } from './film'
import { launchShelf } from './release'
import { advance, cutAt, filmPose, flightMs } from './splice'

type Ink = CanvasRenderingContext2D

// Draw the strip one frame at a time in film coordinates. Adjacent edges use
// the same end heights, so the feed can sag without opening gaps in the acetate.
function frame(
  c: Ink,
  x: number,
  y: number,
  slope: number,
  size: number,
  image: HTMLImageElement | null,
) {
  c.save()
  c.translate(x, y)
  c.transform(1, slope, 0, 1, 0, 0)
  c.scale(size / 176, size / 176)
  c.translate(88, 0)
  c.rotate(-Math.PI / 2)
  const edge = c.createLinearGradient(-69, 0, 69, 0)
  edge.addColorStop(0, '#b77046')
  edge.addColorStop(0.07, '#522f24')
  edge.addColorStop(0.84, '#60382b')
  edge.addColorStop(1, '#996347')
  c.fillStyle = '#45251e'
  c.fillRect(-73, -89, 5, 178)
  c.fillStyle = edge
  c.beginPath()
  c.rect(-69, -89, 138, 178)
  for (let row = 0; row < 12; row++) {
    for (const side of [-1, 1]) c.roundRect(62 * side - 4, (row * 176) / 12 - 85, 8, 8, 1.8)
  }
  c.fill('evenodd')
  printFilm(c, { image }, slope, 0)
  c.restore()
}

function strip(c: Ink, items: HTMLElement[], w: number, size: number, ms: number, index: number) {
  c.clearRect(0, 0, w, 140)
  if (index === items.length) return
  const phase = advance(ms, index)
  const pad = 6
  const off = Math.max(0, 1 - ms / 330) ** 2 * w
  const start = pad + (1 - phase) * size + off
  const bend = (x: number) =>
    70 +
    Math.sin((Math.PI * Math.max(0, x - pad - size)) / (w - size)) *
      Math.min(size * 0.18, (w - size) * 0.055)
  for (let i = index; i < items.length; i++) {
    const x = start + (i - index) * size
    if (x > w) break
    const y = bend(x)
    frame(c, x, y, (bend(x + size) - y) / size, size, items[i].querySelector('img'))
  }
}

export function cutFilm(deck: HTMLElement) {
  const canvas = deck.querySelector('canvas')!
  const ctx = canvas.getContext('2d')
  const wheel = deck.querySelector<HTMLElement>('.reel-wheel')!
  if (!ctx) return
  let w = 0,
    size = 0
  return launchShelf(deck, {
    selector: '.grid.movies',
    delay: cutAt,
    duration: flightMs,
    pose: filmPose,
    origin() {
      const track = canvas.getBoundingClientRect()
      w = track.width
      const ratio = Math.min(2, devicePixelRatio)
      canvas.width = Math.ceil(w * ratio)
      canvas.height = Math.ceil(140 * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      size = Math.min(80, (w - 6) / 2.32)
      return { x: track.left + 6 + size / 2, y: track.top + 70, size }
    },
    update(models, ms, index) {
      strip(ctx, models, w, size, ms, index)
      if (index < models.length)
        wheel.style.transform = 'rotate(' + -36 * (index + advance(ms, index)) + 'deg)'
    },
    reset() {
      canvas.width = canvas.height = 1
      wheel.style.removeProperty('transform')
    },
  })
}
