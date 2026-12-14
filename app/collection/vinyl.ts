import type { Print } from './print'

type Ink = CanvasRenderingContext2D
const circle = 2 * Math.PI
const paper = [
  '#77dfbf',
  '#f998b3',
  '#ffe394',
  '#fda77e',
  '#adc7ff',
  '#bbdc87',
  '#f99b92',
  '#89dcf5',
  '#e6b7ff',
]

// Give tracks on the same album distinct, stable label colours, even after sorting.
function tint(title: string) {
  let hash = 0
  for (const ch of title) hash = (Math.imul(hash, 33) + ch.codePointAt(0)!) | 0
  return paper[(hash >>> 0) % paper.length]
}

function ring(c: Ink, r: number, width: number, ink: string) {
  c.beginPath()
  c.arc(0, 0, r, 0, circle)
  c.strokeStyle = ink
  c.lineWidth = width
  c.stroke()
}

// The reflection moves across the grooves independently of the paper label.
function surface(c: Ink, yaw: number, pitch: number) {
  c.fillStyle = '#201e27'
  if (c.createConicGradient) {
    const light = c.createConicGradient(-0.88 + yaw * 0.83 - pitch * 0.57, 0, 0)
    const shades = [
      [0, '#817d85'],
      [0.036, '#4e4e59'],
      [0.13, '#25242e'],
      [0.29, '#121018'],
      [0.46, '#24232c'],
      [0.54, '#383644'],
      [0.64, '#16151d'],
      [0.8, '#201f29'],
      [0.91, '#44434e'],
      [0.97, '#656470'],
      [1, '#817d85'],
    ] as const
    for (const half of [0, 1]) {
      for (const [at, color] of shades) light.addColorStop((half + at) / 2, color)
    }
    c.fillStyle = light
  }
  c.fillRect(-93, -93, 186, 186)
  for (let r = 61; r < 89; r += 1.55) {
    ring(c, r, 0.68, '#0806119c')
    ring(c, r + 0.54, 0.4, '#c2c6e04d')
  }
  for (const r of [60, 69, 79, 89, 91.7]) ring(c, r, 1.35, '#110f1ac9')
  ring(c, 90.5, 0.55, '#fff5e475')
  ring(c, 51, 16, '#100e1c77')
  ring(c, 44, 0.55, '#fff9eb77')
}

function caption(c: Ink, text: string, accent: string) {
  c.font = 'bold 11.5px Arial, sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const radius = 51.6
  const glyphs: { ch: string; span: number }[] = []
  let angle = 0
  for (const ch of text) {
    const span = (c.measureText(ch).width + 0.7) / radius
    if (angle + span > 2.56) {
      glyphs.push({ ch: '…', span: 0.23 })
      angle += 0.23
      break
    }
    glyphs.push({ ch, span })
    angle += span
  }
  c.save()
  c.rotate(angle / 2)
  c.fillStyle = '#fff9ea'
  for (const { ch, span } of glyphs) {
    c.rotate(-span / 2)
    c.fillText(ch, 0, radius)
    c.rotate(-span / 2)
  }
  c.restore()
  for (const side of [-1, 1]) {
    c.save()
    c.rotate(side * (angle / 2 + 0.135))
    c.translate(0, radius)
    c.rotate(Math.PI / 4)
    c.fillStyle = accent
    c.fillRect(-1.8, -1.8, 3.6, 3.6)
    c.restore()
  }
}

export function printVinyl(
  c: Ink,
  p: Pick<Print, 'name' | 'artist' | 'image'>,
  back: boolean,
  yaw: number,
  pitch: number,
) {
  const accent = tint(p.name)
  c.save()
  c.beginPath()
  c.arc(0, 0, 92, 0, circle)
  c.arc(0, 0, 2.6, 0, circle, true)
  c.clip('evenodd')
  surface(c, yaw, pitch)
  caption(c, back ? p.artist || p.name : p.name, accent)
  // Crop the sleeve to a circular label. Keep the spindle open on both sides.
  c.beginPath()
  c.arc(0, 0, 41.5, 0, circle)
  c.fillStyle = accent
  c.fill()
  const img = p.image
  if (!back && img?.complete && img.naturalWidth) {
    c.save()
    c.beginPath()
    c.arc(0, 0, 37, 0, circle)
    c.clip()
    const s = Math.min(img.naturalWidth, img.naturalHeight)
    c.drawImage(
      img,
      (img.naturalWidth - s) / 2,
      (img.naturalHeight - s) / 2,
      s,
      s,
      -37,
      -37,
      74,
      74,
    )
    c.restore()
  } else {
    // An illustrated label for the reverse and for tracks with no album artwork.
    c.save()
    c.beginPath()
    c.arc(0, 0, 37, 0, circle)
    c.clip()
    c.fillStyle = '#fff0ba'
    c.beginPath()
    c.arc(13, -6, 11, 0, circle)
    c.fill()
    for (const [i, color] of ['#349b89', '#176c6a', '#19415b'].entries()) {
      c.fillStyle = color
      c.beginPath()
      for (let x = -38; x <= 38; x += 2) c.lineTo(x, 8 + i * 7 + 3 * Math.sin(x / 6 + i * 2))
      c.lineTo(38, 38)
      c.lineTo(-38, 38)
      c.fill()
    }
    c.fillStyle = '#302941'
    c.font = '900 7px Arial, sans-serif'
    c.fillText('R I P P L E', 0, -24)
    c.font = '900 14px Arial, sans-serif'
    c.fillText(back ? 'B' : 'A', -16, -5)
    c.restore()
  }
  ring(c, 37, 1.1, '#fff7df')
  ring(c, 40.2, 0.6, '#492c344d')
  ring(c, 3.3, 1.6, '#fff5dc')
  ring(c, 2.8, 0.65, '#332a38')
  c.restore()
}
