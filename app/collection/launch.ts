import type { Platform } from '../../lib/types'
import { delay, flightTurns, sourceFor, trajectory, type Point } from './flight'

type Ink = CanvasRenderingContext2D
const colors = {
  switch: '#ff9748',
  psn: '#478bff',
  steam: '#149dd2',
  xbox: '#29ba66',
  epic: '#9964e3',
}
const duration = 860

function sparkle(c: Ink, x: number, y: number, r: number) {
  c.beginPath()
  c.moveTo(x, y - r)
  for (const [dx, dy] of [
    [0.2, -0.2],
    [0.8, 0],
    [0.2, 0.2],
    [0, 1],
    [-0.2, 0.2],
    [-0.8, 0],
    [-0.2, -0.2],
  ]) {
    c.lineTo(x + dx * r, y + dy * r)
  }
  c.closePath()
  c.fill()
}

// The strings are decorative, independent of any account or game identifiers.
function decode(c: Ink, t: number, w: number, h: number, color: string, index: number) {
  const cut = (Math.min(1, Math.max(0, (t - 0.22) / 0.41)) - 0.5) * h
  c.save()
  c.globalAlpha *= Math.min(1, (0.64 - t) * 14)
  c.font = 'bold 10px monospace'
  c.textAlign = 'center'
  c.fillStyle = color
  c.lineJoin = 'round'
  c.strokeStyle = '#fffbea'
  c.lineWidth = 2.2
  const cols = Math.min(4, Math.max(1, Math.floor(w / 21)))
  for (let col = -cols; col <= cols; col++) {
    const seed = 17 * col + index * 29
    const x = (col * w) / (cols * 2 + 1)
    const y = cut + ((seed * seed + t * 88) % 27) - 8
    const run = (seed + Math.floor(t * 36)) & 1 ? '01' : '10'
    for (let row = 0; row < 3; row++) {
      const dy = y + row * 10
      if (dy > h * 0.57) break
      const digit = run[row % 2]
      c.strokeText(digit, x, dy)
      c.fillText(digit, x, dy)
    }
  }
  c.shadowColor = color
  c.shadowBlur = 6
  c.fillStyle = '#fff'
  c.fillRect(-w / 2, cut - 1, w, 2)
  c.restore()
  c.beginPath()
  c.rect(-w / 2, -h / 2, w, h / 2 + cut)
  c.clip()
}

function fly(
  c: Ink,
  id: Platform,
  index: number,
  t: number,
  port: Point,
  box: DOMRect,
  canvas: HTMLCanvasElement,
) {
  const target = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const at = (u: number) => trajectory(id, port, target, index, Math.max(0, u))
  const p = at(t)
  const color = colors[id]
  const digital = id !== 'psn' && id !== 'switch'
  const w = box.width * p.scale
  const h = box.height * p.scale
  flightTurns.get(canvas)?.(p.yaw)
  c.save()
  c.globalAlpha = Math.min(1, t * 18, (1 - t) * 5)
  c.lineCap = 'round'
  for (let n = 2; n <= 8; n += 2) {
    const tail = at(t - n * 0.021)
    c.fillStyle = n % 4 ? '#fffde4' : color
    c.beginPath()
    c.arc(tail.x + 8 * Math.sin(n + index), tail.y + 9 * Math.cos(n), 3.3 - n / 4, 0, Math.PI * 2)
    c.fill()
  }
  const tail = at(t - 0.175)
  const mid = at(t - 0.09)
  const ribbon = c.createLinearGradient(tail.x, tail.y, p.x, p.y)
  ribbon.addColorStop(0, color + '00')
  ribbon.addColorStop(1, color + 'cb')
  c.beginPath()
  c.moveTo(tail.x, tail.y)
  c.quadraticCurveTo(2 * mid.x - (p.x + tail.x) / 2, 2 * mid.y - (p.y + tail.y) / 2, p.x, p.y)
  c.strokeStyle = ribbon
  c.lineWidth = 5
  c.stroke()
  c.strokeStyle = '#fffbe7b0'
  c.lineWidth = 1.4
  c.stroke()
  if (t < 0.26) {
    c.fillStyle = '#fffce3'
    c.shadowColor = color
    c.shadowBlur = 8
    sparkle(c, port.x, port.y, 13 * Math.sin(t * 12))
  }
  c.restore()

  c.save()
  c.globalAlpha = Math.min(1, 17 * t)
  if (t < 0.18 && !digital) {
    c.beginPath()
    // Occlude the unexposed part of the cartridge or disc at its slot.
    if (id === 'switch') c.rect(0, 0, innerWidth, port.y)
    else c.rect(0, 0, port.x, innerHeight)
    c.clip()
  }
  c.translate(p.x, p.y)
  c.rotate(p.roll)
  if (digital && t < 0.64) decode(c, t, w, h, color, index)
  if (canvas.width > 1) c.drawImage(canvas, -w / 2, -h / 2, w, h)
  c.restore()
  if (t > 0.79) {
    c.fillStyle = '#ffbd32'
    const r = Math.sin(((t - 0.79) / 0.21) * Math.PI)
    sparkle(c, p.x + w * 0.35, p.y - h * 0.34, 11 * r)
    sparkle(c, p.x - w * 0.35, p.y + h * 0.28, 6 * r)
  }
}

// One short-lived, transparent pass over the viewport. The grid never leaves
// the document flow and remains the keyboard and pointer target throughout.
export function launch(rack: HTMLElement, id: Platform | 'all') {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  if (
    reduce.matches ||
    document.hidden ||
    rack.dataset.fallback ||
    rack.querySelector('[data-fallback]')
  )
    return
  const grid = rack.parentElement?.querySelector<HTMLElement>('.grid.games')
  if (!grid) return
  const units = new Map<Platform, HTMLCanvasElement>()
  const items = Array.from(grid.querySelectorAll<HTMLCanvasElement>('.collectible canvas')).flatMap(
    (canvas) => {
      const box = canvas.getBoundingClientRect()
      const source = id === 'all' ? sourceFor(canvas.parentElement?.dataset.format) : id
      if (!source) return []
      const tile = canvas.closest<HTMLElement>('.game-open, .tile')
      const unit =
        units.get(source) ??
        rack.querySelector<HTMLCanvasElement>('[data-unit="' + source + '"] canvas')
      if (!tile || !unit) return []
      units.set(source, unit)
      return [{ canvas, tile, box, source, due: 0, began: 0 }]
    },
  )
  if (!items.length) return

  const layer = document.createElement('canvas')
  const ctx = layer.getContext('2d')
  if (!ctx) return
  let width = 0,
    height = 0
  function resize(c: Ink) {
    width = innerWidth
    height = innerHeight
    const ratio = Math.min(1.75, devicePixelRatio, Math.sqrt(3200000 / (width * height)))
    layer.width = Math.ceil(width * ratio)
    layer.height = Math.ceil(height * ratio)
    c.scale(ratio, ratio)
  }
  layer.className = 'launch-layer'
  layer.setAttribute('aria-hidden', 'true')
  resize(ctx)
  document.body.appendChild(layer)
  for (const { tile } of items) tile.dataset.flying = 'true'

  let frame = 0
  // On a cold link the renderer and the console rack are separate lazy
  // imports. Wait for the first actual model and every required slot.
  grid.setAttribute('aria-busy', 'true')
  const ready = new MutationObserver(begin)
  const timeout = window.setTimeout(restore, 8000)
  let start = 0
  const controller = new AbortController()
  const options = { signal: controller.signal, passive: true }
  function stopWaiting() {
    clearTimeout(timeout)
    ready.disconnect()
    grid?.removeAttribute('aria-busy')
  }
  function restore() {
    if (controller.signal.aborted) return
    cancelAnimationFrame(frame)
    controller.abort()
    stopWaiting()
    layer.remove()
    layer.width = layer.height = 1
    for (const { tile, canvas } of items) {
      delete tile.dataset.flying
      flightTurns.get(canvas)?.(0)
    }
    items.length = 0
  }
  // A touch can mean a scroll. Only a confirmed action interrupts a release.
  window.addEventListener('click', restore, { ...options, capture: true })
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') restore()
    },
    options,
  )
  window.addEventListener('pagehide', restore, options)
  document.addEventListener('visibilitychange', restore, options)
  reduce.addEventListener('change', restore, options)

  // One pass per page. A model that lands below the fold is already in
  // its final slot when the reader scrolls down, just like a visible one.
  const ports = new Map<Platform, Point>()
  const tick = (now: number) => {
    frame = 0
    if (!grid.isConnected || rack.dataset.fallback || rack.querySelector('[data-fallback]')) {
      restore()
      return
    }
    if (width !== innerWidth || height !== innerHeight) resize(ctx)
    if (!start) {
      start = now
      items.forEach((item, i) => (item.due = start + delay(i)))
    }
    for (const [key, unit] of units) {
      const rect = unit.getBoundingClientRect()
      ports.set(key, {
        x: rect.left + rect.width * Number(unit.dataset.x),
        y: rect.top + rect.height * Number(unit.dataset.y),
      })
    }
    // Both ends track scroll and browser toolbar resizes in viewport coordinates.
    const active = items.filter((item) => item.tile.dataset.flying === 'true')
    for (const item of active) item.box = item.canvas.getBoundingClientRect()
    ctx.clearRect(0, 0, width, height)
    for (const item of active) {
      const { tile, canvas, source, box } = item
      if (!tile.isConnected) {
        delete tile.dataset.flying
        continue
      }
      if (now < item.due) continue
      const root = canvas.parentElement
      if (!item.began) {
        if (!root?.dataset.rendered) {
          if (now - item.due > 1500) delete tile.dataset.flying
          continue
        }
        item.began = now
      }
      const t = (now - item.began) / duration
      if (t >= 1 || root?.dataset.dragging) {
        flightTurns.get(canvas)?.(0)
        delete tile.dataset.flying
      } else {
        fly(ctx, source, items.indexOf(item), t, ports.get(source)!, box, canvas)
      }
    }
    if (items.some((item) => item.tile.dataset.flying === 'true')) {
      frame = requestAnimationFrame(tick)
    } else restore()
  }
  function begin() {
    if (controller.signal.aborted || frame) return
    if (!grid?.isConnected || rack.dataset.fallback || rack.querySelector('[data-fallback]')) {
      restore()
      return
    }
    if (!items[0].canvas.parentElement?.dataset.rendered) return
    for (const unit of units.values()) if (!unit.dataset.x) return
    stopWaiting()
    frame = requestAnimationFrame(tick)
  }
  ready.observe(rack, { subtree: true, attributeFilter: ['data-ready', 'data-fallback'] })
  ready.observe(items[0].canvas.parentElement!, { attributeFilter: ['data-rendered'] })
  begin()
  return restore
}
