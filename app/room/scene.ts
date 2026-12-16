import * as T from 'three'
import { entrance, ease, pickup } from './entrance'
import { greeting, greetingSeconds } from './greeting'
import { tiltReader } from './tilt'
import { screenLight } from './lighting'
import { arrangement, cameraView, cameraHeight, equipment, portraitWidth } from './arrangement'
import { coast } from './coast'
import { roomLight, type Weather } from './weather'
import { glassDrops } from './precipitation'
import { solarLight } from './solar'
import { sunDust, windowLight } from './window'
import { readingNook } from './nook'
import { bayWindow } from './drapes'
import { interior } from './interior'
import { sofa, television, display } from './furniture'
import { player } from './player'
import { batch, disposeScene } from './model'
import type { Mode } from './state'

// An orthographic camera projects a rectangle to a parallelogram. Keep the
// TV's live DOM surface in register without uploading remote images to WebGL.
function projectTV(camera: T.Camera, tv: T.Group, el: HTMLElement, w: number, h: number) {
  const point = (u: number, v: number) => {
    const p = new T.Vector3(
      (u * display.width) / 2,
      display.y + (v * display.height) / 2,
      display.z,
    )
    p.applyMatrix4(tv.matrixWorld).project(camera)
    return [((1 + p.x) * w) / 2, ((1 - p.y) * h) / 2]
  }
  const [x, y] = point(-1, 1),
    [right, top] = point(1, 1),
    [left, bottom] = point(-1, -1)
  el.style.transform = `matrix(${[(right - x) / 960, (top - y) / 960, (left - x) / 540, (bottom - y) / 540, x, y].join(',')})`
}

export function mountRoom(
  canvas: HTMLCanvasElement,
  screen: HTMLElement,
  failed: () => void,
  onTuned: () => void = () => {},
  greetButton?: HTMLButtonElement | null,
) {
  const context = canvas.getContext('webgl2', {
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  })
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  // The reflection pass needs transparent black.
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-6, 6, 3, -3, 0.1, 50)
  const lightRoom = windowLight(scene)
  const outside = coast()
  renderer.autoClear = false
  let minute = -1
  let lightHour: number | undefined
  let weather: Weather = 'clear'
  let light = roomLight(Date.now())
  const drops = glassDrops(scene)
  const windows = bayWindow(scene)
  const rug = interior(scene)
  const nook = readingNook(scene)
  const dust = sunDust(scene)
  const couch = sofa(scene)
  const actor = player(couch)
  const set = television(scene)
  const illuminate = screenLight(set.tv, couch)
  batch(scene)
  const action = entrance()
  const units = Object.entries(set.devices)
  let tuned = false
  let w = 0,
    h = 0,
    p = 0,
    x = 0,
    y = 0,
    ax = 0,
    ay = 0
  let elapsed = 0,
    last = 0,
    shadowTime = -1,
    id = 0,
    paused = false,
    visible = true,
    disposed = false
  const headCenter = new T.Vector3()
  let reacting = false,
    reactionTime = 0,
    resetTimer = 0
  function greet() {
    if (reacting || disposed) return
    reacting = true
    reactionTime = paused ? 0.94 : 0
    if (paused) {
      // Keep reduced motion and a manual pause intact. Show a still smile.
      render()
      resetTimer = window.setTimeout(() => {
        reacting = false
        render()
      }, 1450)
    } else schedule()
  }
  const handheld = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches
  let tilting = false
  let framed = false
  // Start at the exact poster projection and ease into the viewport framing.
  // The camera and HTML screen share the same interpolated transform.
  function frame() {
    const aspect = w / h
    const seed = aspect < 1 ? 720 / 1620 : 1440 / 900
    const enter = paused ? 1 : ease(elapsed, 0, 0.64)
    const layout = arrangement(T.MathUtils.lerp(seed, aspect, enter))
    p = layout.portrait
    const initial = (aspect < 1 ? portraitWidth : 10.51) * Math.min(1, aspect / seed)
    const final = Math.max(T.MathUtils.lerp(10.51, portraitWidth, p), aspect * (6.47 + 2.53 * p))
    const width = T.MathUtils.lerp(initial, final, enter)
    camera.left = -width / 2
    camera.right = width / 2
    camera.top = width / aspect / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    windows.layout(width, p)
    nook.layout(width, p)
    rug(p)
    const { tv, sofa } = layout
    couch.position.set(sofa.x, 0, sofa.z)
    couch.rotation.y = sofa.yaw
    couch.scale.setScalar(sofa.scale)
    set.tv.position.set(tv.x, 0, tv.z)
    set.tv.rotation.y = tv.yaw
    set.tv.scale.setScalar(tv.scale)
    illuminate.aim()
    renderer.shadowMap.needsUpdate = true
    framed = enter === 1
  }
  function render(delta = 0) {
    if (!w || !h) return
    if (!framed) frame()
    const { mode, progress } = action.advance(delta)
    const motion = pickup(progress)
    for (const [name, unit] of units) {
      unit.visible = !!mode && equipment[mode].console === name && motion.console > 0
      if (unit.visible) unit.scale.setScalar(motion.console)
    }
    const v = paused ? 0 : 0.009 * Math.sin(elapsed * 0.39)
    const touch = handheld || tilting
    const view = cameraView(p, touch, ax, ay)
    const yaw = view.yaw + v,
      pitch = view.pitch
    if (camera.zoom !== view.zoom) {
      camera.zoom = view.zoom
      camera.updateProjectionMatrix()
    }
    const target = cameraHeight(p)
    camera.position.set(
      18 * Math.cos(pitch) * Math.sin(yaw),
      target + 18 * Math.sin(pitch),
      18 * Math.cos(pitch) * Math.cos(yaw),
    )
    camera.lookAt(0, target, 0)
    camera.updateMatrixWorld()
    if (reacting) {
      reactionTime += delta
      if (reactionTime >= greetingSeconds) reacting = false
    }
    const hello = greeting(reacting ? reactionTime : 0)
    const head = actor(elapsed, mode, set.tv, p, progress, motion, hello, yaw, pitch)
    if (greetButton) {
      head.getWorldPosition(headCenter).project(camera)
      const r = (couch.scale.x * w * camera.zoom) / (camera.right - camera.left)
      greetButton.style.width = 2 * r + 'px'
      greetButton.style.height = 3.31 * r + 'px'
      greetButton.style.transform =
        'translate3d(' +
        (((1 + headCenter.x) * w) / 2 - r) +
        'px,' +
        (((1 - headCenter.y) * h) / 2 - 1.19 * r) +
        'px,0)'
    }
    const now = Date.now()
    if (minute !== Math.floor(now / 60000)) {
      minute = Math.floor(now / 60000)
      light = roomLight(now, lightHour, weather)
      lightRoom(light)
    }
    windows.flutter(elapsed)
    nook.tick(elapsed)
    drops(elapsed, light)
    dust(elapsed, light.sunlight)
    const night = 1 - light.daylight
    illuminate.update(elapsed, delta, mode, motion.lift, night, hello.turn)
    if (!tuned && mode && progress >= 0.62) {
      tuned = true
      onTuned()
    }
    // The sun is the sole shadow caster. Reuse its last map after dark.
    if (
      light.day > 0 &&
      (reacting || paused || (progress > 0 && progress < 1) || elapsed - shadowTime > 0.098)
    ) {
      renderer.shadowMap.needsUpdate = true
      shadowTime = elapsed
    }
    // Keep every pixel opaque except for the sky and water highlights.
    renderer.setClearAlpha(1)
    renderer.clear()
    renderer.setClearAlpha(0)
    outside.draw(
      renderer,
      camera,
      p,
      yaw,
      pitch,
      light,
      elapsed,
      solar.active(light.weather === 'clear' ? light.day : 0),
    )
    renderer.clearDepth()
    renderer.render(scene, camera)
    projectTV(camera, set.tv, screen, w, h)
  }
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!h || !w) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2380000 / (w * h))))
    renderer.setSize(w, h, false)
    framed = false
    render()
  }
  function animate(now: number) {
    id = 0
    if (paused || !visible || document.hidden || disposed) return
    if (now - last >= 31) {
      const delta = Math.min((now - last) / 1000, 0.09)
      last = now
      elapsed += delta
      ax += (x - ax) * (1 - Math.exp(-delta * 4))
      ay += (y - ay) * (1 - Math.exp(-delta * 4))
      render(delta)
    }
    id = requestAnimationFrame(animate)
  }
  function schedule() {
    if (!id && !paused && visible && !document.hidden && !disposed)
      id = requestAnimationFrame(animate)
  }
  const surface = canvas.parentElement ?? canvas
  const readTilt = tiltReader()
  function move(e: PointerEvent) {
    if (tilting || paused) return
    const rect = canvas.getBoundingClientRect()
    x = ((e.clientX - rect.left) / w) * 2 - 1
    y = ((e.clientY - rect.top) / h) * 2 - 1
  }
  function leave() {
    if (!tilting) x = y = 0
  }
  function clockTick() {
    if (!document.hidden && visible && paused) {
      renderer.shadowMap.needsUpdate = true
      render()
    }
  }
  const solar = solarLight(canvas, clockTick)
  const clock = window.setInterval(clockTick, 60000)
  document.addEventListener('visibilitychange', clockTick)
  greetButton?.addEventListener('click', greet)
  const size = new ResizeObserver(resize)
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    clockTick()
    schedule()
  })
  resize()
  size.observe(canvas)
  observer.observe(canvas)
  document.addEventListener('visibilitychange', schedule)
  surface.addEventListener('pointermove', move)
  surface.addEventListener('pointerleave', leave)
  canvas.addEventListener('webglcontextlost', failed)
  schedule()
  return {
    setVideo: illuminate.setVideo,
    tilt(event: DeviceOrientationEvent | null) {
      const position = readTilt(event, window.screen.orientation?.angle ?? window.orientation ?? 0)
      if (!event) {
        tilting = false
        leave()
      }
      if (!position) return false
      tilting = true
      x = position.x
      y = position.y
      return true
    },
    update(next: Mode | null, stop: boolean, hour?: number, sky: Weather = 'clear') {
      if (hour !== lightHour || sky !== weather) {
        weather = sky
        lightHour = hour
        minute = -1
      }
      if (paused !== stop || !next) {
        reacting = false
        window.clearTimeout(resetTimer)
      }
      paused = stop
      action.select(next, stop)
      renderer.shadowMap.needsUpdate = true
      render()
      schedule()
    },
    destroy() {
      disposed = true
      illuminate.setVideo(null)
      window.clearInterval(clock)
      window.clearTimeout(resetTimer)
      greetButton?.removeEventListener('click', greet)
      document.removeEventListener('visibilitychange', clockTick)
      cancelAnimationFrame(id)
      size.disconnect()
      observer.disconnect()
      document.removeEventListener('visibilitychange', schedule)
      surface.removeEventListener('pointermove', move)
      surface.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('webglcontextlost', failed)
      solar.dispose()
      outside.dispose()
      disposeScene(scene)
      renderer.dispose()
    },
  }
}
