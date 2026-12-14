import { displayTitle, platforms, type Game, type Platform } from '../../lib/types'
import { printFace, platformMark, type Print } from './print'
import { completed, formatFor, formats } from './spec'
import { cell, perSheet, renderer } from './pile-render'
import { tank, sizeOf, hitTest, type PileInput } from './pile-layout'
import { loadPileArt } from './pile-art'
import { apiPath, hosted } from '../space'

function stamps(games: Game[]) {
  const marks = new Map<Platform, Print['icon']>()
  for (const id of platforms)
    marks.set(id, platformMark(document.querySelector('[data-unit="' + id + '"] svg')))
  const pages: HTMLCanvasElement[] = []
  return games.map((game, index) => {
    const page = Math.floor(index / perSheet)
    let sheet = pages[page]
    if (!sheet) {
      sheet = pages[page] = document.createElement('canvas')
      sheet.width = cell * 16
      sheet.height = cell * Math.ceil(Math.min(perSheet, games.length - page * perSheet) / 16)
    }
    const c = sheet.getContext('2d')!
    const x = (index % 16) * cell
    const y = Math.floor((index % perSheet) / 16) * cell
    const format = formatFor(game)
    const { width, height } = formats[format]
    function print(image: HTMLImageElement | null = null, tile?: number) {
      c.save()
      c.clearRect(x, y, cell, cell)
      c.translate(x + cell / 2, y + cell / 2)
      c.scale((cell - 4) / width, (cell - 4) / height)
      if (format !== 'disc') {
        c.fillStyle = format === 'red' ? '#eb241d' : '#272327'
        c.beginPath()
        c.roundRect(-width / 2, -height / 2, width, height, 12)
        c.fill()
      }
      printFace(
        c,
        {
          format,
          icon: marks.get(game.platform)!,
          name: displayTitle(game),
          device: game.device || '',
          serial: game.id.split('-').pop()!.toUpperCase(),
          gold: completed(game.progress),
          image,
          tile,
        },
        false,
        0.18,
        0,
      )
      c.restore()
    }
    return { sheet, x, y, print, format, ...sizeOf(format) } as const
  })
}

export function play(
  canvas: HTMLCanvasElement,
  games: Game[],
  select: (g?: Game) => void,
  fail: () => void,
) {
  const controller = new AbortController()
  const { signal } = controller
  const tiles = stamps(games)
  const pieces = tiles.map((t) => t.format)
  const view = renderer(canvas, tiles)
  let worker: Worker
  try {
    worker = new Worker(new URL('./pile.worker.ts', import.meta.url), { type: 'module' })
  } catch (error) {
    view.dispose()
    throw error
  }
  let points: Float32Array = new Float32Array(0)
  let w = 0,
    h = 0
  let raf = 0,
    stampFrame = 0,
    drawFrame = 0,
    selected = -1,
    sign = 1,
    last = 0
  let idle = false,
    waiting = false,
    generation = 0,
    wake = false
  let held = -1,
    dragging = false,
    downX = 0,
    downY = 0
  // Reduce only the moving pass on slower devices. Always resolve the
  // resting collection at full resolution.
  let pixelWidth = 0,
    pixelHeight = 0,
    quality = 1,
    slow = 0,
    previous = 0
  function draw(now: number) {
    drawFrame = 0
    if (!w || !h) return
    if (previous && now - previous > 36 && now - previous < 200) slow++
    else slow = Math.max(0, slow - 1)
    if (slow >= 8 && quality > 0.65) {
      quality *= 0.8
      slow = 0
    }
    previous = idle ? 0 : now
    const resolution = idle ? 1 : quality
    const width = Math.round(pixelWidth * resolution),
      height = Math.round(pixelHeight * resolution)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    view.draw(points, w, h, selected)
  }
  function requestDraw() {
    if (!drawFrame && !signal.aborted) drawFrame = requestAnimationFrame(draw)
  }
  // Draw placeholders during the fall. Covers that arrive early replace a
  // pending placeholder instead of getting painted over on the next frame.
  const pending = new Map<number, Pick<Print, 'image' | 'tile'>>()
  tiles.forEach((_, i) => pending.set(i, { image: null }))
  const dirty = new Set<HTMLCanvasElement>()
  let art = 0
  let lastUpload = 0
  function batch(now: number) {
    stampFrame = 0
    let budget = 32
    for (const [i, { image, tile }] of pending) {
      pending.delete(i)
      tiles[i].print(image, tile)
      if (image) art++
      dirty.add(tiles[i].sheet)
      if (--budget === 0) break
    }
    // Each update uploads a whole 128-piece texture, even when only one
    // cover changed. Coalesce updates and redraw even after physics sleeps.
    if (!lastUpload || now - lastUpload >= 100) {
      dirty.forEach(view.update)
      dirty.clear()
      lastUpload = now
      canvas.dataset.art = String(art)
      requestDraw()
    }
    if (pending.size || dirty.size) stampFrame = requestAnimationFrame(batch)
  }
  stampFrame = requestAnimationFrame(batch)
  void loadPileArt(
    games,
    signal,
    (i, cover) => {
      pending.set(i, cover)
      if (!stampFrame) stampFrame = requestAnimationFrame(batch)
    },
    hosted ? apiPath('pile') : undefined,
  ).catch(() => {})
  function send(msg: PileInput) {
    worker.postMessage({ ...msg, generation })
  }
  function schedule() {
    if (raf || waiting || idle || document.hidden || signal.aborted) return
    raf = requestAnimationFrame((now) => {
      raf = 0
      const steps = last ? Math.min(3, Math.floor((now - last) / (1000 / 60))) : 1
      if (steps < 1) {
        schedule()
        return
      }
      last = last ? Math.max(now - 45, last + steps * (1000 / 60)) : now
      waiting = true
      send({ type: 'tick', steps })
    })
  }
  function reset(still = false) {
    const width = canvas.clientWidth,
      height = canvas.clientHeight
    if (!width || !height) return
    generation++
    const aspect = width / height
    const bounds = tank(pieces, aspect, still)
    w = bounds.width
    h = bounds.height
    const ratio = Math.min(2, devicePixelRatio, Math.sqrt(3200000 / (width * height)))
    pixelWidth = Math.round(width * ratio)
    pixelHeight = Math.round(height * ratio)
    points = new Float32Array(0)
    idle = false
    held = selected = -1
    wake = dragging = false
    select()
    last = 0
    waiting = true
    send({ type: 'start', pieces, aspect, still })
  }
  worker.onmessage = ({ data }) => {
    if (data.generation !== generation) return
    waiting = false
    points = data.points
    idle = data.idle && !wake
    wake = false
    canvas.dataset.count = String(points.length / 3)
    canvas.dataset.idle = String(idle)
    schedule()
    requestDraw()
  }
  worker.onerror = () => {
    worker.terminate()
    fail()
  }
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const observer = new ResizeObserver(() => {
    if (!w || Math.abs(canvas.clientWidth / canvas.clientHeight - w / h) > 0.015)
      reset(reduce.matches)
  })
  observer.observe(canvas)
  reduce.addEventListener(
    'change',
    () => {
      if (reduce.matches) reset(true)
    },
    { signal },
  )
  document.addEventListener(
    'visibilitychange',
    () => {
      last = 0
      schedule()
    },
    { signal },
  )
  function act(msg: PileInput) {
    if (idle) last = 0
    idle = false
    wake = waiting
    send(msg)
    schedule()
  }
  function pos(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) * w) / rect.width,
      y: ((e.clientY - rect.top) * h) / rect.height,
    }
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      const { x, y } = pos(e)
      selected = hitTest(pieces, points, x, y, (w * 6) / canvas.clientWidth)
      downX = e.clientX
      downY = e.clientY
      select(games[selected])
      requestDraw()
      if (selected < 0) return
      canvas.setPointerCapture(e.pointerId)
      held = selected
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (held < 0 || !canvas.hasPointerCapture(e.pointerId)) return
      if (!dragging && Math.hypot(e.clientX - downX, e.clientY - downY) < 3) return
      dragging = true
      act({ type: 'pull', index: held, ...pos(e) })
    },
    { signal },
  )
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      held = -1
      if (dragging) act({ type: 'pull', index: -1, x: 0, y: 0 })
      dragging = false
    },
    { signal },
  )
  return {
    shake() {
      sign *= -1
      act({ type: 'shake', direction: sign })
    },
    reset() {
      reset()
    },
    dispose() {
      controller.abort()
      observer.disconnect()
      worker.terminate()
      view.dispose()
      cancelAnimationFrame(raf)
      cancelAnimationFrame(stampFrame)
      cancelAnimationFrame(drawFrame)
    },
  }
}
