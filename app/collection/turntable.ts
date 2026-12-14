import * as T from 'three'
import {
  batch,
  box,
  cyl,
  disposeScene,
  ivory,
  painted,
  panel,
  pi,
  pipe,
  pivot,
  rim,
  sides,
  tau,
} from '../room/model'
import { register } from './studio'
import { printVinyl } from './vinyl'

const graphite = '#34303a'
const copper = '#ae6032'
const brass = '#ffbf58'
const aqua = '#4dbfa9'
const cherry = '#ff6551'
const left = -0.415

function cabinet(root: T.Group) {
  for (const x of sides)
    for (const z of sides) {
      cyl(root, graphite, x * 1.35, -0.407, z * 0.86, 0.156, 0.13, 0.125)
      cyl(root, copper, x * 1.35, -0.37, z * 0.86, 0.162, 0.062)
    }
  // Rounded wood plinth, lacquered body and ivory top plate.
  box(root, '#975338', 0, -0.277, 0, 3.36, 0.19, 2.26, 0.085)
  box(root, '#da874c', 0, -0.22, 0, 3.39, 0.12, 2.29, 0.055)
  box(root, '#2a897f', 0, -0.03, 0, 3.46, 0.45, 2.37, 0.125)
  box(root, aqua, 0, 0.066, 0, 3.46, 0.42, 2.37, 0.12)
  box(root, '#db9652', 0, 0.246, 0, 3.41, 0.105, 2.32, 0.052)
  box(root, ivory, 0, 0.297, 0, 3.4, 0.134, 2.33, 0.065)
  box(root, '#edc18b', 0, 0.36, 0, 3.22, 0.025, 2.15, 0.013)

  // The wide woven speaker is a single texture, with a raised brass surround.
  box(root, brass, -0.38, 0.004, 1.185, 1.85, 0.344, 0.046, 0.022)
  const weave = painted(512, 80, (c) => {
    c.fillStyle = '#503532'
    c.fillRect(0, 0, 512, 80)
    for (let y = 0; y < 80; y += 10)
      for (let x = 0; x < 512; x += 11) {
        c.fillStyle = '#a96542'
        c.fillRect(x + (y % 20 ? 5 : 0), y, 7, 7)
        c.fillStyle = '#f6be7b'
        c.fillRect(x + (y % 20 ? 5 : 0), y, 6, 3)
      }
  })
  panel(root, weave, -0.38, 0.004, 1.211, 1.77, 0.268, false)
  for (const x of [0.84, 1.24]) {
    cyl(root, '#276962', x, 0.008, 1.202, 0.153, 0.052).rotation.x = pi / 2
    cyl(root, copper, x, 0.008, 1.248, 0.131, 0.11).rotation.x = pi / 2
    cyl(root, brass, x, 0.008, 1.313, 0.12, 0.045).rotation.x = pi / 2
    box(root, ivory, x, 0.08, 1.341, 0.018, 0.073, 0.014).rotation.z = -0.3
  }
  cyl(root, '#ffef91', -1.493, 0.028, 1.183, 0.053, 0.024).rotation.x = pi / 2
}

function hardware(root: T.Group) {
  // A ring of strobe marks sits below the record.
  cyl(root, '#5b3929', left, 0.39, 0, 1.066, 0.077, 1.086, 80)
  cyl(root, graphite, left, 0.442, 0, 1.047, 0.066, 1.06, 80)
  rim(root, brass, left, 0.449, 0, 1.043, 0.018)
  const disc = pivot(root, left, 0.49, 0)
  cyl(disc, '#171421', 0, 0, 0, 1.004, 0.051, 1.004, 88)
  const grooves = painted(512, 512, (c) => {
    c.translate(256, 256)
    c.scale(2.75, 2.75)
    printVinyl(c, { name: 'PLAYLOG', image: null }, false, -0.2, -0.12)
    c.fillStyle = cherry
    c.beginPath()
    c.arc(0, 0, 35, 0, tau)
    c.fill()
    c.fillStyle = '#fff6ce'
    c.beginPath()
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 13 : 28
      c.lineTo(Math.sin((i * pi) / 5) * r, -Math.cos((i * pi) / 5) * r)
    }
    c.fill()
  })
  panel(disc, grooves, 0, 0.027, 0, 2, 2, false).rotation.x = -pi / 2
  cyl(root, brass, left, 0.559, 0, 0.048, 0.096)

  const base = 1.125
  cyl(root, '#74402b', base, 0.433, -0.671, 0.263, 0.126, 0.286)
  cyl(root, brass, base, 0.512, -0.671, 0.237, 0.104)
  cyl(root, graphite, base, 0.58, -0.671, 0.17, 0.083)
  cyl(root, ivory, base, 0.682, -0.671, 0.102, 0.17)
  const arm = pivot(root, base, 0.654, -0.671)
  pipe(
    arm,
    '#a45a32',
    [
      [0, 0, -0.172],
      [0, 0, 0.37],
      [-0.036, 0, 0.78],
      [-0.268, 0, 1.114],
      [-0.426, 0, 1.224],
    ],
    0.056,
  )
  pipe(
    arm,
    ivory,
    [
      [0, 0.027, -0.172],
      [0, 0.027, 0.37],
      [-0.036, 0.027, 0.78],
      [-0.268, 0.027, 1.114],
      [-0.426, 0.027, 1.224],
    ],
    0.045,
  )
  cyl(arm, graphite, 0, 0, -0.248, 0.135, 0.218).rotation.x = pi / 2
  cyl(arm, brass, 0, 0, -0.348, 0.115, 0.057).rotation.x = pi / 2
  box(arm, cherry, -0.444, -0.015, 1.244, 0.212, 0.136, 0.335, 0.05).rotation.y = -0.89
  box(arm, graphite, -0.485, -0.098, 1.281, 0.155, 0.078, 0.22, 0.026).rotation.y = -0.89
  box(arm, ivory, -0.443, 0.058, 1.24, 0.13, 0.019, 0.05).rotation.y = -0.89
  for (const i of [0, 1]) {
    const x = 1.1 + 0.27 * i
    box(root, '#885030', x, 0.407, 0.853, 0.213, 0.116, 0.25, 0.036)
    box(root, i ? cherry : ivory, x, 0.47, 0.853, 0.205, 0.08, 0.237, 0.034)
  }
  box(root, copper, 1.43, 0.383, 0.005, 0.062, 0.038, 0.754)
  box(root, ivory, 1.43, 0.442, 0.042, 0.186, 0.084, 0.118, 0.028)
  return { disc, arm }
}

export function mountPlayer(button: HTMLButtonElement) {
  const canvas = button.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const model = new T.Group()
  cabinet(model)
  const { disc, arm } = hardware(model)
  batch(model)
  const half = 2.21
  const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 30)
  camera.position.set(0, 0.035, 10)
  const spindle = new T.Vector3(left, 0.518, 0)
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let visible = true,
    speed = 0,
    last = 0,
    hovered = false,
    failed = false
  const client = register({
    paint(now, renderer) {
      if (failed || !visible) return false
      const running = !reduce.matches && (!!button.dataset.running || hovered)
      const dt = last ? Math.min(60, now - last) : 16
      if (running && last && dt < 32) return true
      last = now
      speed += ((running ? 1 : 0) - speed) * (1 - Math.exp(-dt / 83))
      if (speed < 0.01 && !running) speed = 0
      disc.rotation.y -= dt * 0.0035 * speed
      // Cue up: lift the stylus clear and swing it out before releasing a record.
      arm.rotation.y = -0.29 + 0.39 * speed
      arm.rotation.x = -0.075 * speed
      model.rotation.set(0.63, -0.32, 0.0, 'XYZ')
      renderer.preview(ctx, model, camera)
      const point = spindle.clone().applyMatrix4(model.matrixWorld).project(camera)
      canvas.dataset.x = String(0.5 + point.x / 2)
      canvas.dataset.y = String(0.5 - (point.y * canvas.width) / (2 * canvas.height))
      button.dataset.ready = 'true'
      return running || speed > 0
    },
    fail() {
      failed = true
      delete button.dataset.ready
    },
  })
  const queue = () => client.request()
  const motion = new MutationObserver(queue)
  motion.observe(button, { attributeFilter: ['data-running'] })
  const proximity = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible) queue()
  })
  proximity.observe(button)
  function hover(e: PointerEvent) {
    hovered = e.type === 'pointerenter' && e.pointerType === 'mouse'
    queue()
  }
  reduce.addEventListener('change', queue)
  button.addEventListener('pointerenter', hover)
  button.addEventListener('pointerleave', hover)
  queue()
  return () => {
    motion.disconnect()
    proximity.disconnect()
    reduce.removeEventListener('change', queue)
    button.removeEventListener('pointerenter', hover)
    button.removeEventListener('pointerleave', hover)
    client.dispose()
    disposeScene(model)
  }
}
