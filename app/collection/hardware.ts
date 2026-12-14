import * as T from 'three'
import {
  batch,
  box,
  cyl,
  disposeScene,
  group,
  mesh,
  orb,
  painted,
  panel,
  pi,
  pivot,
  rim,
  sides,
} from '../room/model'
import { ps5Pro, steamMachine, xbox } from '../room/consoles'
import type { Platform } from '../../lib/types'
import { platformMark, type Print } from './print'
import { register } from './studio'

type Mark = Print['icon']
type Unit = Platform | 'all'
const ink = '#191d28'
const cyan = '#40d0fc'
const coral = '#ff6546'

// A miniature of the sprouting gamepad on the Playlog masthead.
function sprout(root: T.Group) {
  const pad = group(root)
  const shape = new T.Shape()
  shape.moveTo(-0.68, 0.59)
  shape.bezierCurveTo(-0.6, 0.94, -0.38, 0.93, -0.18, 0.88)
  shape.quadraticCurveTo(0, 0.84, 0.18, 0.88)
  shape.bezierCurveTo(0.38, 0.93, 0.6, 0.94, 0.68, 0.59)
  shape.lineTo(0.78, 0.22)
  shape.bezierCurveTo(0.83, -0.02, 0.63, -0.12, 0.43, 0.12)
  shape.lineTo(0.31, 0.25)
  shape.lineTo(-0.31, 0.25)
  shape.lineTo(-0.43, 0.12)
  shape.bezierCurveTo(-0.63, -0.12, -0.83, -0.02, -0.78, 0.22)
  shape.closePath()
  for (const [z, color] of [
    [-0.18, '#187f6b'],
    [0, '#47c5a7'],
  ] as const) {
    mesh(
      pad,
      new T.ExtrudeGeometry(shape, {
        depth: 0.1,
        bevelThickness: 0.085,
        bevelSize: 0.063,
        bevelSegments: 5,
      }),
      color,
      0,
      0.05,
      z,
    )
  }
  box(pad, '#fff8dc', -0.37, 0.57, 0.205, 0.37, 0.123, 0.07, 0.03)
  box(pad, '#fff8dc', -0.37, 0.57, 0.205, 0.123, 0.37, 0.07, 0.03)
  for (const side of sides) {
    cyl(
      pad,
      side < 0 ? '#ffbf37' : '#fff6d9',
      0.38 + side * 0.1,
      0.57 + side * 0.1,
      0.22,
      0.106,
      0.09,
    ).rotation.x = pi / 2
    orb(
      pad,
      side < 0 ? '#aad348' : '#73ba4c',
      side * 0.154,
      1.14,
      -0.03,
      0.126,
      0.27,
      0.078,
    ).rotation.z = -side * 0.97
  }
  return pad
}

function handheld(root: T.Group, mark: Mark) {
  const pad = group(root)
  box(pad, ink, 0, 0.55, 0, 1.92, 1.1, 0.14, 0.065)
  box(pad, '#0a0d15', 0, 0.55, 0.07, 1.87, 1.055, 0.022, 0.01)
  const screen = painted(768, 432, (c) => {
    const bg = c.createLinearGradient(0, 0, 768, 432)
    bg.addColorStop(0, '#067fab')
    bg.addColorStop(0.38, '#153052')
    bg.addColorStop(0.63, '#211d3b')
    bg.addColorStop(1, '#e85338')
    c.fillStyle = bg
    c.fillRect(0, 0, 768, 432)
    c.fillStyle = '#ffffff18'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(323, 0)
    c.lineTo(76, 432)
    c.lineTo(0, 432)
    c.fill()
    mark(c, 303, 216, 186, '#ffffff')
    c.fillStyle = 'white'
    c.font = '900 244px Arial'
    c.fillText('2', 414, 302)
  })
  panel(pad, screen, 0, 0.55, 0.083, 1.73, 0.966, false)
  for (const side of sides) {
    const accent = side < 0 ? cyan : coral
    const grip = pivot(pad, side * 0.963)
    grip.scale.x = side
    const shape = new T.Shape()
    shape.moveTo(0.025, 0.03)
    shape.lineTo(0.107, 0.03)
    shape.quadraticCurveTo(0.38, 0.035, 0.38, 0.335)
    shape.lineTo(0.38, 0.75)
    shape.quadraticCurveTo(0.38, 1.07, 0.102, 1.07)
    shape.lineTo(0.025, 1.07)
    shape.closePath()
    mesh(
      grip,
      new T.ExtrudeGeometry(shape, {
        depth: 0.126,
        bevelSize: 0.025,
        bevelThickness: 0.035,
        bevelSegments: 4,
      }),
      '#373c4c',
      0,
      0,
      -0.07,
    )
    box(grip, accent, 0.014, 0.55, 0.085, 0.035, 0.99, 0.017, 0.008)
    box(grip, ink, 0.16, 1.064, -0.016, 0.275, 0.106, 0.156, 0.052)
    box(grip, '#bcc5d3', 0.093, 0.968, 0.1, 0.089, 0.026, 0.02, 0.008)
    if (side > 0) box(grip, '#bcc5d3', 0.093, 0.968, 0.1, 0.026, 0.09, 0.02, 0.008)
    const stick = group(grip, 0.199, side < 0 ? 0.745 : 0.409, 0.11)
    stick.rotation.x = pi / 2
    cyl(stick, ink, 0, 0, 0, 0.149, 0.034)
    rim(stick, accent, 0, 0.021, 0, 0.121, 0.022)
    cyl(stick, '#151721', 0, 0.058, 0, 0.104, 0.065, 0.089)
    rim(stick, '#454855', 0, 0.09, 0, 0.091, 0.01)
    for (let i = 0; i < 4; i++) {
      const a = (i * pi) / 2
      cyl(
        grip,
        '#10121a',
        0.197 + Math.cos(a) * 0.1,
        (side < 0 ? 0.4 : 0.756) + Math.sin(a) * 0.1,
        0.11,
        0.05,
        0.046,
      ).rotation.x = pi / 2
    }
    box(grip, '#11121a', 0.12, 0.195, 0.11, 0.09, 0.09, 0.035, 0.014)
    if (side > 0) box(grip, '#0e1018', 0.12, 0.087, 0.11, 0.134, 0.059, 0.035, 0.016)
  }
  for (let i = -3; i <= 3; i++) box(pad, '#0b1017', 0.065 * i, 1.102, 0, 0.031, 0.012, 0.074)
  box(pad, '#484d5b', 0.66, 1.105, 0, 0.32, 0.026, 0.113, 0.012)
  box(pad, '#090c13', 0.66, 1.12, 0, 0.255, 0.01, 0.047)
  box(pad, '#696d78', -0.61, 1.103, 0, 0.23, 0.028, 0.077, 0.012)
  return pad
}

function monitor(root: T.Group, mark: Mark) {
  const pc = group(root)
  box(pc, '#373344', 0, 0.05, 0, 0.83, 0.1, 0.53, 0.043)
  box(pc, '#555266', 0, 0.25, -0.09, 0.21, 0.5, 0.14, 0.046)
  box(pc, '#35354b', 0, 0.885, 0, 1.94, 1.16, 0.184, 0.078)
  box(pc, '#151521', 0, 0.895, 0.085, 1.88, 1.08, 0.039, 0.018)
  const screen = painted(768, 432, (c) => {
    const bg = c.createLinearGradient(0, 0, 160, 432)
    bg.addColorStop(0, '#41387c')
    bg.addColorStop(1, '#eb8dc8')
    c.fillStyle = bg
    c.fillRect(0, 0, 768, 432)
    for (const x of [75, 193, 639, 695]) {
      c.fillStyle = '#fff7d7'
      const y = ((x * 3) % 170) + 46
      c.fillRect(x, y, 7, 31)
      c.fillRect(x - 12, y + 12, 31, 7)
    }
    for (let i = 0; i < 24; i++) {
      c.fillStyle = '#463577'
      c.fillRect(i * 32, 312 + Math.sin(i) * 47, 33, 200)
    }
    mark(c, 384, 203, 345, '#fff')
  })
  panel(pc, screen, 0, 0.9, 0.109, 1.79, 0.997, false)
  box(pc, '#81efed', 0.78, 0.356, 0.097, 0.06, 0.02, 0.013)
  return pc
}

function build(id: Unit, mark: Mark) {
  const model = new T.Group()
  const builders = {
    all: () => sprout(model),
    switch: () => handheld(model, mark),
    psn: () => ps5Pro(model, true),
    xbox: () => xbox(model),
    steam: () => steamMachine(model),
    epic: () => monitor(model, mark),
  }
  const unit = builders[id]()
  unit.position.set(0, 0, 0)
  if (id === 'steam') {
    const badge = painted(256, 256, (c) => mark(c, 128, 128, 240, '#e4f6ff'))
    panel(unit, badge, 0, 0.545, 0.486, 0.447, 0.447, false)
  }
  batch(model)
  // Lens width, turn, elevation and the launch port in the unit's local space.
  const poses = {
    all: [2.92, 0.22, 0.16, 0, 0.63, 0.25],
    steam: [2.72, -0.54, 0.36, 0, 0.153, 0.48],
    switch: [3.09, 0.22, 0.23, 0.66, 1.12, 0],
    psn: [3.68, -0.55, 0.18, 0.175, 0.508, 0.495],
    xbox: [3.68, -0.53, 0.37, -0.252, 1.409, 0.417],
    epic: [3.38, -0.35, 0.21, 0, 0.9, 0.11],
  }
  const [width, yaw, pitch, x, y, z] = poses[id]
  const half = width / 2
  const camera = new T.OrthographicCamera(-half, half, half, -half, 0.1, 40)
  camera.position.set(0, width * 0.22, 10)
  return { model, camera, yaw, pitch, port: new T.Vector3(x, y, z) }
}

function connect(link: HTMLAnchorElement) {
  const canvas = link.querySelector('canvas')!
  const ctx = canvas.getContext('2d')!
  const id = link.dataset.unit as Unit
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const { model, camera, yaw, pitch, port } = build(id, platformMark(link.querySelector('svg')))
  let angle = yaw
  let goal = yaw
  let failed = false
  const client = register({
    paint(_, renderer) {
      if (failed) return false
      angle += (goal - angle) * 0.26
      const moving = Math.abs(goal - angle) > 0.005
      if (!moving) angle = goal
      model.rotation.set(pitch, angle, 0, 'XYZ')
      renderer.preview(ctx, model, camera)
      const pt = port.clone().applyMatrix4(model.matrixWorld).project(camera)
      canvas.dataset.x = String(0.5 + pt.x / 2)
      canvas.dataset.y = String(0.5 - (pt.y * canvas.width) / (2 * canvas.height))
      link.dataset.ready = 'true'
      return moving
    },
    fail() {
      failed = true
      link.dataset.fallback = 'true'
      delete link.dataset.ready
      ctx?.clearRect(0, 0, canvas.width, canvas.height)
    },
  })
  function turn(e: PointerEvent) {
    if (failed || reduce.matches || e.pointerType === 'touch') return
    const bounds = link.getBoundingClientRect()
    goal =
      e.type === 'pointerleave'
        ? yaw
        : yaw * 0.6 + ((e.clientX - bounds.left) / bounds.width - 0.5) * 0.85
    client.request()
  }
  client.request()
  link.addEventListener('pointermove', turn)
  link.addEventListener('pointerleave', turn)
  return () => {
    link.removeEventListener('pointermove', turn)
    link.removeEventListener('pointerleave', turn)
    client.dispose()
    disposeScene(model)
  }
}

export function mount(rack: HTMLElement) {
  const cleanups = Array.from(rack.querySelectorAll<HTMLAnchorElement>('[data-unit]'), connect)
  return () => cleanups.forEach((cleanup) => cleanup())
}
