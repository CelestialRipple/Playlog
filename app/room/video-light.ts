import { Color } from 'three'

const width = 32,
  height = 18
const linear = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2)

// Average light energy, so that bright patches carry more of the tint.
// A soft shoulder preserves dark scenes without blowing out a white cut.
function region(pixels: Uint8ClampedArray, x: number, y: number, w: number, h: number) {
  let r = 0,
    g = 0,
    b = 0
  for (let row = y; row < y + h; row++) {
    let i = 4 * (row * width + x)
    for (let col = 0; col < w; col++, i += 4) {
      r += linear[pixels[i]]
      g += linear[pixels[i + 1]]
      b += linear[pixels[i + 2]]
    }
  }
  const count = w * h
  const gain = 1.4 / (0.23 + Math.sqrt(Math.max(r, g, b) / count))
  return new Color(r / count, g / count, b / count).multiplyScalar(gain).addScalar(0.028)
}

export function frameColors(pixels: Uint8ClampedArray) {
  const left = region(pixels, 0, 0, width / 2, height)
  const right = region(pixels, width / 2, 0, width / 2, height)
  const panel = left.clone().lerp(right, 0.5)
  const floor = region(pixels, 0, height / 2, width, height / 2).lerp(panel, 0.38)
  return { left, right, panel, floor }
}

function sampler() {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas.getContext('2d', { willReadFrequently: true, alpha: false })
}

export function videoLight(createSampler = sampler) {
  let source: HTMLVideoElement | null = null
  let ctx: CanvasRenderingContext2D | null = null
  let target: ReturnType<typeof frameColors> | undefined
  let next = 0,
    previous = -1
  const colors = {
    dynamic: false,
    left: new Color(),
    right: new Color(),
    panel: new Color(),
    floor: new Color(),
  }

  function setVideo(video: HTMLVideoElement | null) {
    source = video
    next = 0
    previous = -1
    target = undefined
  }

  // Share the room's frame clock. Never read from the full-size WebGL canvas.
  function update(time: number, delta: number, base: Color) {
    if (source && time >= next && source.readyState >= 2 && !source.paused) {
      next = time + 0.09
      if (source.currentTime !== previous) {
        previous = source.currentTime
        try {
          ctx ??= createSampler()
          if (!ctx) setVideo(null)
          else {
            ctx.drawImage(source, 0, 0, width, height)
            target = frameColors(ctx.getImageData(0, 0, width, height).data)
          }
        } catch {
          // A browser may permit playback but deny access to the decoded pixels.
          ctx = null
          setVideo(null)
        }
      }
    }
    colors.dynamic = !!target
    const amount = target ? 1 - Math.exp(-delta / 0.13) : 1
    for (const zone of ['left', 'right', 'panel', 'floor'] as const) {
      if (target) colors[zone].lerp(target[zone], amount)
      else colors[zone].copy(base)
    }
    return colors
  }
  return { setVideo, update }
}
