import { createRenderer, type Pose } from './renderer'
import { artwork } from './cover-sheet'
import { flightTurns } from './flight'
import { timelineDraw } from './timeline-motion'
import { tiltReader } from '../room/tilt'
import { platformMark, type Print } from './print'
import { restingPose, type Format } from './spec'

type Target = {
  paint: (now: number, renderer: ReturnType<typeof createRenderer>) => boolean
  fail: () => void
}
const queue = new Set<Target>()
const clients = new Set<Target>()
let shared: ReturnType<typeof createRenderer> | undefined
let frame = 0,
  retire = 0
function release() {
  cancelAnimationFrame(frame)
  frame = 0
  queue.clear()
  shared?.dispose()
  shared = undefined
}
function lost() {
  release()
  for (const target of clients) target.fail()
}
function tick(now: number) {
  frame = 0
  if (document.hidden) return
  try {
    shared ??= createRenderer(lost)
    // Prioritise first paint without making a 24-item page one long GPU task.
    const jobs = Array.from(queue).slice(0, 4)
    for (const job of jobs) {
      queue.delete(job)
      try {
        if (job.paint(now, shared)) queue.add(job)
      } catch {
        job.fail()
      }
    }
  } catch {
    lost()
    return
  }
  if (queue.size) frame = requestAnimationFrame(tick)
}
function schedule() {
  if (!frame && !document.hidden && queue.size) frame = requestAnimationFrame(tick)
}

// The console rack and all the collection views share one WebGL context.
export function register(job: Target) {
  clearTimeout(retire)
  if (!clients.size) document.addEventListener('visibilitychange', schedule)
  clients.add(job)
  return {
    request() {
      queue.add(job)
      schedule()
    },
    dispose() {
      queue.delete(job)
      clients.delete(job)
      if (!clients.size) {
        document.removeEventListener('visibilitychange', schedule)
        retire = window.setTimeout(release, 350)
      }
    },
  }
}

export function connect(root: HTMLElement, format: Format, inspect: boolean) {
  const canvas = root.querySelector('canvas')!
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const target: HTMLElement = root.closest('.tile.game,.card-game,.film-open,.game-open,.track') ?? root
  const turn = root.querySelector<HTMLButtonElement>('.turn-model')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const moment = root.closest<HTMLElement>('.moment')
  const home = { ...restingPose(format), lift: 0 }
  if (moment) home.yaw *= 0.4
  const pose: Pose = { ...home }
  if (inspect && !reduce.matches) pose.yaw -= 1.04
  const goal: Pose = { ...home }
  const label: Print = {
    format,
    icon: platformMark(root.querySelector('.print-mark svg')),
    name: root.dataset.title!,
    artist: root.dataset.artist,
    serial: root.dataset.serial!,
    device: root.dataset.device!,
    image: null,
    gold: false,
  }
  let active = true,
    failed = false,
    last = 0,
    side = 0
  let drag: { id: number; x: number; y: number; start: number; active: boolean } | undefined
  let suppress = false
  let flightYaw = 0
  let airborne = false
  let preview: Pick<Print, 'image' | 'tile'> | undefined
  const job: Target = {
    paint(now, renderer) {
      if (!active || failed || !canvas.width || !canvas.height) return false
      const dt = last ? Math.min(60, now - last) : 16
      last = now
      const follow = reduce.matches || drag?.active ? 1 : 1 - Math.exp(-0.015 * dt)
      let moving = false
      for (const key of ['yaw', 'pitch', 'roll', 'lift'] as const) {
        const delta = goal[key] - pose[key]
        if (Math.abs(delta) < 0.001 || follow === 1) pose[key] = goal[key]
        else {
          pose[key] += delta * follow
          moving = true
        }
      }

      label.gold = root.hasAttribute('data-gold')
      const print = preview && !label.image ? { ...label, ...preview } : label
      const turn = moment && !reduce.matches ? Number(moment.style.getPropertyValue('--turn')) : 0
      renderer.draw(ctx, print, {
        ...pose,
        airborne,
        yaw: pose.yaw + flightYaw + turn * 0.64,
        pitch: pose.pitch + turn * 0.17,
        roll: pose.roll + turn * (format === 'disc' ? 0.43 : 0.095),
      })
      root.dataset.rendered = 'true'
      return moving
    },
    fail() {
      failed = true
      disposeBitmap()
    },
  }
  const client = register(job)
  function request() {
    if (active && !failed) client.request()
  }
  if (moment) timelineDraw.set(moment, request)
  flightTurns.set(canvas, (yaw) => {
    const next = Math.round(yaw * 9) / 9
    const flying = target.dataset.flight === 'flying'
    if (next === flightYaw && flying === airborne) return
    airborne = flying
    flightYaw = next
    request()
  })
  const id = root.dataset.gameId
  // The timeline needs individual covers only. Don't fetch the full game-box atlas.
  if (id && !inspect && root.closest('.game-shelf .grid.games')) {
    artwork()
      .then((sheet) => {
        if (!sheet) return
        const { image, indices } = sheet
        const tile = indices[id]
        if (!active || tile == null || label.image) return
        preview = { image, tile }
        request()
      })
      .catch(() => {})
  }
  let pending: HTMLImageElement | null = null
  function syncArt() {
    const img = root.querySelector('img')
    if (!active || !img?.complete || !img.naturalWidth) {
      pending = label.image = null
      request()
      return
    }
    if (pending === img || label.image === img) {
      request()
      return
    }
    // WebKit can fire load before the asynchronous decode is ready to draw.
    pending = img
    const current = img.currentSrc
    img
      .decode()
      .catch(() => {})
      .then(() => {
        if (!active || pending !== img || img.currentSrc !== current) return
        pending = null
        label.image = img
        request()
      })
  }
  function resize() {
    if (!active) return
    const w = root.clientWidth,
      h = root.clientHeight
    if (!w || !h) return
    const dpr = Math.min(
      Math.max(window.devicePixelRatio || 1, format === 'film' || format === 'vinyl' || moment ? 1.8 : 1),
      2.25,
      (inspect ? 760 : 560) / Math.max(w, h),
    )
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr)
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    request()
  }
  function rest() {
    Object.assign(goal, home)
    goal.yaw += side * Math.PI
    if (side % 2) goal.roll *= -1
    request()
  }
  function flip() {
    side += side % 2 ? (side > 0 ? -1 : 1) : 1
    rest()
  }
  function down(e: PointerEvent) {
    if ((e.target as Element).closest('.turn-model,.tilt-control')) return
    if (!e.isPrimary || e.button !== 0 || failed || !active) return
    suppress = false
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: pose.yaw, active: false }
  }
  function move(e: PointerEvent) {
    if (!active || failed) return
    const bounds = root.getBoundingClientRect()
    if (!bounds.width) return
    if (drag?.id === e.pointerId) {
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (!drag.active) {
        if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy)) return
        drag.active = true
        target.setPointerCapture(e.pointerId)
        root.dataset.dragging = 'true'
      }
      goal.yaw = drag.start + (dx / bounds.width) * 4.7
      goal.pitch = Math.max(-0.55, Math.min(0.55, home.pitch + dy / bounds.height))
      goal.lift = 1
      request()
    } else if (!drag && e.pointerType !== 'touch' && !reduce.matches) {
      const x = Math.min(1, Math.max(-1, (2 * (e.clientX - bounds.left)) / bounds.width - 1))
      const y = Math.min(1, Math.max(-1, (2 * (e.clientY - bounds.top)) / bounds.height - 1))
      goal.yaw = side * Math.PI + home.yaw * 0.43 + x * 0.51
      goal.pitch = home.pitch * 0.46 + y * 0.4
      goal.roll = home.roll * 0.6 - x * 0.065
      goal.lift = 1
      request()
    }
  }
  function up(e: PointerEvent) {
    // A touch starts with implicit capture on the inner button. Moving it
    // to the tile also bubbles a loss event from that previous owner.
    if (e.type === 'lostpointercapture' && e.target !== target) return
    if (!drag || drag.id !== e.pointerId) return
    if (drag.active) {
      side = Math.round((goal.yaw - home.yaw) / Math.PI)
      suppress = e.type === 'pointerup'
      delete root.dataset.dragging
      rest()
    }
    drag = undefined
  }
  function leave() {
    if (!drag?.active) {
      drag = undefined
      rest()
    }
  }
  function click(e: MouseEvent) {
    if (suppress && e.detail !== 0) {
      e.preventDefault()
      e.stopPropagation()
    }
    suppress = false
  }
  function disposeBitmap() {
    if (moment) timelineDraw.delete(moment)
    flightTurns.delete(canvas)
    active = false
    pending = label.image = null
    queue.delete(job)
    delete root.dataset.rendered
    canvas.width = canvas.height = 1
  }
  const size = new ResizeObserver(resize)
  const changes = new MutationObserver(syncArt)
  changes.observe(root, {
    attributes: true,
    attributeFilter: ['data-gold', 'src'],
    subtree: true,
    childList: true,
  })
  root.addEventListener('load', syncArt, true)
  root.addEventListener('error', syncArt, true)
  syncArt()
  resize()
  size.observe(root)
  target.addEventListener('pointerdown', down)
  target.addEventListener('pointermove', move)
  target.addEventListener('pointerup', up)
  target.addEventListener('pointercancel', up)
  target.addEventListener('lostpointercapture', up)
  target.addEventListener('pointerleave', leave)
  target.addEventListener('click', click, true)
  turn?.addEventListener('click', flip)
  const readTilt = inspect ? tiltReader() : null
  function tilt(event: DeviceOrientationEvent | null) {
    if (!active || failed || !readTilt) return false
    const pos = readTilt(event, window.screen.orientation?.angle ?? window.orientation ?? 0)
    if (!event) rest()
    if (!pos || drag) return false
    goal.yaw = side * Math.PI + home.yaw + pos.x * 0.46
    goal.pitch = home.pitch + pos.y * 0.32
    request()
    return true
  }
  function dispose() {
    size.disconnect()
    changes.disconnect()
    root.removeEventListener('load', syncArt, true)
    root.removeEventListener('error', syncArt, true)
    target.removeEventListener('pointerdown', down)
    target.removeEventListener('pointermove', move)
    target.removeEventListener('pointerup', up)
    target.removeEventListener('pointercancel', up)
    target.removeEventListener('lostpointercapture', up)
    target.removeEventListener('pointerleave', leave)
    target.removeEventListener('click', click, true)
    turn?.removeEventListener('click', flip)
    disposeBitmap()
    client.dispose()
  }
  return { tilt, dispose }
}
