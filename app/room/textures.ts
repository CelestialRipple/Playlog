import * as T from 'three'
import { honey, painted, tau } from './model'

export function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
type Ink = CanvasRenderingContext2D
function tile(t: T.Texture, x: number, y: number) {
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(x, y)
  return t
}
function grain(c: Ink, w: number, h: number, n: number) {
  const rnd = random(111)
  for (let i = 0; i < n; i++) {
    c.fillStyle = rnd() > 0.5 ? '#fff6c438' : '#6530131a'
    c.fillRect(rnd() * w, rnd() * h, 1.5, 1.5)
  }
}

// Fine grain along the cabinet top. Use a square cut for the little round table.
export function maple(round = false) {
  const width = round ? 256 : 896,
    height = round ? 256 : 192
  const map = painted(width, height, (c) => {
    const rnd = random(906)
    c.fillStyle = '#fffdfa'
    c.fillRect(0, 0, width, height)
    c.lineCap = 'round'
    for (let y = 2; y < height; y += 3 + 4 * rnd()) {
      const bend = 5 * Math.sin(y * 0.081)
      for (let x = -70; x < width; x += 102 + rnd() * 125) {
        const end = x + 56 + rnd() * 157
        c.lineWidth = 0.9 + rnd() * 1.7
        c.strokeStyle = rnd() > 0.35 ? '#98512223' : '#b7713320'
        c.beginPath()
        c.moveTo(x, y)
        c.bezierCurveTo(x + 28, y + bend, end - 42, y - bend, end, y)
        c.stroke()
      }
    }
    grain(c, width, height, width * 5)
  })
  return new T.MeshLambertMaterial({ color: honey, map })
}

export function parquet() {
  return tile(
    painted(1024, 1024, (c) => {
      const layout = random(734)
      c.fillStyle = '#b8784c'
      c.fillRect(0, 0, 1024, 1024)
      for (let row = 0; row < 10; row++) {
        const start = Math.floor(layout() * 512)
        // The two clipped ends belong to one plank when the texture repeats.
        const wrapped = Math.floor(layout() * 2 ** 32)
        const whole = Math.floor(layout() * 2 ** 32)
        for (let col = -1; col <= 1; col++) {
          const rnd = random(col === 0 ? whole : wrapped)
          const x = start + col * 512,
            y = row * 102.4
          c.fillStyle = ['#e7b179', '#dc9962', '#e8ab71', '#e3a776', '#efb981'][
            Math.floor(rnd() * 5)
          ]
          c.beginPath()
          c.roundRect(x + 1, y + 1, 510, 100.8, 4)
          c.fill()
          c.fillStyle = '#ffdc9c'
          c.fillRect(x + 4, y + 1, 504, 2)
          for (let j = 0; j < 32; j++) {
            const gx = x + 10 + rnd() * 350,
              gy = y + 9 + rnd() * 84
            c.lineWidth = rnd() * 2 + 1
            c.strokeStyle = rnd() > 0.42 ? '#98482318' : '#fff0c53e'
            c.beginPath()
            c.moveTo(gx, gy)
            c.bezierCurveTo(gx + 41, gy - 7, gx + 98, gy + 3, gx + 140, gy)
            c.stroke()
          }
          if (rnd() > 0.35) {
            const k = x + 42 + rnd() * 360,
              l = y + 22 + rnd() * 60
            c.fillStyle = '#b4753f38'
            c.beginPath()
            c.ellipse(k, l, 15, 4, 0, 0, tau)
            c.fill()
            c.strokeStyle = '#b4753f30'
            c.lineWidth = 2
            c.beginPath()
            c.ellipse(k, l, 33, 9, 0, 0, tau)
            c.stroke()
          }
        }
      }
      grain(c, 1024, 1024, 62000)
    }),
    4,
    3,
  )
}
