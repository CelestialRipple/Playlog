import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Color } from 'three'
import { frameColors, videoLight } from '../app/room/video-light.ts'

function frame(pixel: (x: number, y: number) => number[]) {
  const data = new Uint8ClampedArray(32 * 18 * 4)
  for (let y = 0; y < 18; y++)
    for (let x = 0; x < 32; x++) data.set([...pixel(x, y), 255], 4 * (y * 32 + x))
  return data
}

test('each side of the TV casts its own light, with the lower half reflected on the rug', () => {
  const red = [255, 0, 0],
    blue = [0, 0, 255]
  const { left, right, panel } = frameColors(frame((x) => (x < 16 ? red : blue)))
  assert.ok(left.r > left.b && right.b > right.r)
  assert.equal(panel.r, panel.b)
  const warmFloor = frameColors(frame((_, y) => (y < 9 ? blue : red)))
  assert.ok(warmFloor.floor.r > warmFloor.panel.r && warmFloor.floor.b < warmFloor.panel.b)
  const exposure = (n: number) => frameColors(frame(() => [n, n, n])).panel.r
  assert.ok(exposure(0) < 0.05 && exposure(0) < exposure(80))
  assert.ok(exposure(80) < exposure(255) && exposure(255) < 1.2)
})

test('video lighting eases between shots, skips duplicate frames and releases the old tint', () => {
  const data = frame(() => [255, 0, 0])
  let reads = 0
  const light = videoLight(
    () =>
      ({
        drawImage() {
          reads++
        },
        getImageData() {
          return { data }
        },
      }) as unknown as CanvasRenderingContext2D,
  )
  const base = new Color('#6ebaff')
  const tick = (t: number) => light.update(t, 0.03, base)
  const video = { paused: false, readyState: 4, currentTime: 0 } as HTMLVideoElement
  assert.equal(tick(0).dynamic, false)
  light.setVideo(video)
  const first = tick(0.03).panel.clone()
  assert.ok(first.r > base.r && first.r < frameColors(data).panel.r)
  video.currentTime = 0.04
  const second = tick(0.06).panel.r
  assert.ok(second > first.r)
  assert.equal(reads, 1)
  data.fill(0)
  assert.ok(tick(0.15).panel.r < second)
  tick(0.3)
  assert.equal(reads, 2)
  light.setVideo(null)
  const restored = tick(0.5)
  assert.equal(restored.dynamic, false)
  assert.ok(restored.panel.equals(base) && restored.floor.equals(base))
})

test('denied pixel access leaves the original lighting and stops further reads', () => {
  let attempts = 0
  const light = videoLight(
    () =>
      ({
        drawImage() {},
        getImageData() {
          attempts++
          throw new Error('unreadable video')
        },
      }) as unknown as CanvasRenderingContext2D,
  )
  const base = new Color('#aaeefe')
  const video = { paused: false, readyState: 4, currentTime: 0 } as HTMLVideoElement
  light.setVideo(video)
  assert.ok(light.update(0, 0.03, base).floor.equals(base))
  video.currentTime = 1
  assert.equal(light.update(1, 0.03, base).dynamic, false)
  assert.equal(attempts, 1)
})
