import { flightTurns } from './flight'
import type { filmPose } from './splice'

type Sequence = {
  selector: string
  delay: (index: number) => number
  duration: number
  origin: () => { x: number; y: number; size: number }
  pose: (
    dx: number,
    dy: number,
    scale: number,
    t: number,
    index: number,
  ) => ReturnType<typeof filmPose>
  update?: (models: HTMLElement[], ms: number, index: number) => void
  reset?: () => void
}

// Each button stays in its grid slot. Move just the model, keeping the spin
// and translation in document space even during momentum scrolling.
export function launchShelf(deck: HTMLElement, sequence: Sequence) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  if (reduce.matches) return
  const grid = deck.closest('.shelf')?.querySelector<HTMLElement>(sequence.selector)
  if (!grid) return
  const models = Array.from(grid.querySelectorAll<HTMLElement>('button .collectible'))
  if (!models.length) return
  const items = models.map((model, i) => ({
    model,
    tile: model.closest('button')!,
    canvas: model.querySelector('canvas')!,
    due: sequence.delay(i),
    dx: 0,
    dy: 0,
    scale: 1,
  }))
  function measure() {
    const { x, y, size } = sequence.origin()
    for (const item of items) {
      const target = item.tile.getBoundingClientRect()
      const h = item.model.offsetHeight
      item.dx = x - target.left - target.width / 2
      item.dy = y - target.top - h / 2
      item.scale = size / Math.max(1, h * 0.89)
    }
  }
  measure()
  if (items[0].scale <= 0) return

  const stop = new AbortController()
  const options = { signal: stop.signal, passive: true }
  const resize = new ResizeObserver(measure)
  let raf = 0,
    index = 0,
    start = 0
  let initialScroll = 0,
    previous = 0,
    lead = 0
  for (const item of items) item.tile.dataset.flight = 'queued'
  deck.dataset.running = 'true'
  resize.observe(deck)
  resize.observe(grid)
  const end = items[items.length - 1].due + sequence.duration
  let timeout = 0
  function settle(item: (typeof items)[number]) {
    if (!item.tile.dataset.flight) return
    delete item.tile.dataset.flight
    item.model.style.removeProperty('transform')
    flightTurns.get(item.canvas)?.(0)
  }
  function restore() {
    if (stop.signal.aborted) return
    stop.abort()
    resize.disconnect()
    window.clearTimeout(timeout)
    cancelAnimationFrame(raf)
    items.forEach(settle)
    sequence.reset?.()
    delete deck.dataset.running
  }

  function tick(now: number) {
    if (!deck.isConnected || !items[0].tile.isConnected) return restore()
    if (!start) {
      start = previous = now
      initialScroll = window.scrollY
    }
    // Let the same sequence catch up with a swipe, without skipping straight
    // to the final poses or reversing time on the way back up.
    const ahead = Math.min(1200, window.scrollY - initialScroll)
    lead += Math.max(0, Math.min(ahead - lead, (now - previous) * 1.3))
    previous = now
    const ms = now - start + lead
    while (index < items.length && items[index].due <= ms) index++
    sequence.update?.(models, ms, index)
    for (let i = 0; i < index; i++) {
      const item = items[i]
      if (!item.tile.dataset.flight) continue
      const t = (ms - item.due) / sequence.duration
      if (t >= 1 || item.model.dataset.dragging) {
        settle(item)
        continue
      }
      const pose = sequence.pose(item.dx, item.dy, item.scale, t, i)
      if (item.tile.dataset.flight !== 'flying') item.tile.dataset.flight = 'flying'
      flightTurns.get(item.canvas)?.(pose.yaw)
      const roll = `rotateZ(${pose.roll}deg)`
      const pitch = `rotateX(${pose.pitch}deg)`
      // A spinning record rotates about its spindle, even when it is lying flat.
      const turn = item.model.dataset.format === 'vinyl' ? pitch + ' ' + roll : roll + ' ' + pitch
      item.model.style.transform = `translate3d(${pose.x}px,${pose.y}px,0) perspective(820px) translateZ(${pose.z}px) ${turn} scale(${pose.scale})`
    }
    if (ms >= end) return restore()
    raf = requestAnimationFrame(tick)
  }
  window.addEventListener('pagehide', restore, options)
  grid.addEventListener('click', restore, { ...options, capture: true })
  grid.addEventListener('focusin', restore, options)
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') restore()
    },
    options,
  )
  reduce.addEventListener('change', restore, options)
  function begin() {
    document.addEventListener('visibilitychange', restore, options)
    timeout = window.setTimeout(restore, end + 1400)
    raf = requestAnimationFrame(tick)
  }
  // Opening a background tab must not consume the entrance animation.
  if (document.hidden) document.addEventListener('visibilitychange', begin, { ...options, once: true })
  else begin()
  return restore
}
