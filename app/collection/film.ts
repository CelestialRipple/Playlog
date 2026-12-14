import type { Print } from './print'

type Ink = CanvasRenderingContext2D
const cream = '#fff2cf'
const brown = '#543324'

function light(c: Ink, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 4
    const d = i % 2 ? r * 0.31 : r
    c.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d)
  }
  c.closePath()
  c.fill()
}

// A small reel for pending or unavailable posters.
function reel(c: Ink, y: number) {
  c.save()
  c.translate(0, y)
  function circle(x: number, y: number, r: number, fill: string) {
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fillStyle = fill
    c.fill()
  }
  for (const x of [-1, 1]) {
    light(c, x * 37, -8 * x, 5, '#fff4a6')
    light(c, x * 28, -16 * x, 2.2, cream)
  }
  c.beginPath()
  c.moveTo(-4, 19)
  c.bezierCurveTo(24, 20, 17, 10, 37, 16)
  c.lineWidth = 6
  c.lineCap = 'round'
  c.strokeStyle = brown
  c.stroke()
  c.setLineDash([1, 3])
  c.lineWidth = 2
  c.strokeStyle = cream
  c.stroke()
  circle(0, 2, 21, '#a4623b')
  circle(0, 0, 21, '#ffdc80')
  circle(0, 0, 18.3, '#f5af4b')
  circle(0, 0, 16.5, '#ffdf91')
  for (let i = 0; i < 5; i++) {
    const x = 10.4 * Math.sin(i * Math.PI * 0.4)
    const y = -10.4 * Math.cos(i * Math.PI * 0.4)
    circle(x, y + 0.8, 4.6, '#fff4b5')
    circle(x, y, 4.4, '#75523e')
  }
  circle(0, 0, 3.1, '#9b592c')
  circle(0, 0, 1.6, cream)
  c.restore()
}

function poster(c: Ink, img: Print['image'], yaw: number, pitch: number) {
  const y = -82.5,
    height = 165
  if (!img?.naturalWidth) {
    c.fillStyle = '#218674'
    c.fillRect(-55, y, 110, height)
    reel(c, y + height / 2)
    return
  }
  const k = Math.max(110 / img.naturalWidth, height / img.naturalHeight)
  const w = 110 / k,
    h = height / k
  c.drawImage(
    img,
    (img.naturalWidth - w) / 2,
    (img.naturalHeight - h) * 0.42,
    w,
    h,
    -55,
    y,
    110,
    height,
  )
  const shift = 98 * yaw + 40 * pitch
  const g = c.createLinearGradient(-83 + shift, -65, 74 + shift, 26)
  g.addColorStop(0, '#fff3b904')
  g.addColorStop(0.27, '#fffbe833')
  g.addColorStop(0.43, '#fffbe805')
  g.addColorStop(1, '#18233721')
  c.fillStyle = g
  c.fillRect(-55, y, 110, height)
}

// Both sides and the enlarged view use exactly the same 2:3 print.
export function printFilm(c: Ink, p: Pick<Print, 'image'>, yaw: number, pitch: number) {
  c.save()
  c.beginPath()
  c.roundRect(-55, -82.5, 110, 165, 5)
  c.clip()
  poster(c, p.image, yaw, pitch)
  c.restore()
  c.beginPath()
  c.roundRect(-55, -82.5, 110, 165, 5)
  c.lineWidth = 0.8
  c.strokeStyle = '#271211b0'
  c.stroke()
}
