import * as T from 'three'
import { soft, mesh, orb, pivot, pi, sides, type Parent } from './model'
import type { pickup } from './entrance'
import { face, headHeight, skin } from './portrait'
import { display } from './furniture'
import { gear } from './devices'
import { outfit, blouseSleeve } from './outfit'
import { greeting } from './greeting'
import { equipment } from './arrangement'
import type { Mode } from './state'

function glints(parent: Parent) {
  const shape = new T.Shape()
  shape.moveTo(0, 1)
  for (const [x, y] of [
    [0.18, 0.21],
    [0.73, 0],
    [0.18, -0.21],
    [0, -1],
    [-0.18, -0.21],
    [-0.73, 0],
    [-0.18, 0.21],
    [0, 1],
  ])
    shape.lineTo(x, y)
  const geo = new T.ShapeGeometry(shape)
  const stars = [-1, 0, 1].map((i) =>
    mesh(
      parent,
      geo,
      new T.MeshBasicMaterial({ color: i ? '#fff8c8' : '#ffcf44', side: T.DoubleSide }),
      0,
      0,
      0,
    ),
  )
  return (t: number) => {
    stars.forEach((star, i) => {
      const u = (t - 0.47 - i * 0.064) / 0.31
      star.visible = u > 0 && u < 1
      if (!star.visible) return
      star.position.set(
        -0.7,
        0.51 + 0.38 * u + (i === 1 ? 0.17 : 0),
        1.09 + (i - 1) * (0.27 + 0.195 * u),
      )
      star.rotation.set(0, -1.53, u * 0.95 - 0.42, 'YXZ')
      star.scale.setScalar(Math.sin(pi * u) * (i === 1 ? 0.16 : 0.104))
    })
  }
}
function blossoms(head: Parent) {
  const flowers = ['#ff85a7', '#fff5bb', '#ffa38d', '#ffcf56', '#fff9eb'].map((color, i) => {
    const flower = pivot(head)
    for (let j = 0; j < 5; j++) {
      const a = (j * 2 * pi) / 5
      orb(flower, color, Math.sin(a) * 0.096, Math.cos(a) * 0.096, 0, 0.079, 0.079, 0.038)
    }
    orb(flower, i % 2 ? '#ff9573' : '#fff184', 0, 0, 0.025, 0.069, 0.069, 0.047)
    return flower
  })
  return (time: number, portrait: number) => {
    flowers.forEach((flower, i) => {
      const k = (time - 0.49 - i * 0.109) / 0.817
      flower.visible = k > 0 && k < 1
      if (!flower.visible) return
      const sign = i % 2 ? 1 : -1
      flower.position.set(
        sign * (0.996 + 0.175 * k - 0.11 * (i % 3)),
        0.05 + 0.754 * k + 0.194 * (i % 3) - (sign === 1 ? 0.34 * portrait : 0),
        0.43,
      )
      flower.rotation.z = sign * (0.79 * k + 0.35 * i)
      flower.scale.setScalar(Math.sin(k * pi) ** 0.6 * (i % 2 ? 0.84 : 1.03))
    })
  }
}

export function player(parent: Parent) {
  const seated = pivot(parent, 0, 1.037, 0.29)
  soft(seated, 0, -0.024, 0.003, 1.65, 1.05, 0.54, '#133c48')
  soft(seated, 0, -0.022, 0.296, 1.32, 0.72, 0.45, '#203842')
  const torso = pivot(seated)
  const { feet, tail, cape } = outfit(seated, torso)
  const { head, blink, ears, expression } = face(torso)
  const flourish = blossoms(head)
  const hands = pivot(torso, 0, 0.27, 0.723)
  const devices = gear(hands)
  const shine = glints(torso)
  const arms = sides.map((s) => {
    const hand = pivot(torso)
    orb(hand, skin, 0, 0, 0, 0.146)
    const sleeve = pivot(torso, 0.272 * s, 0.556, 0.012)
    blouseSleeve(sleeve)
    return { hand, sleeve, s }
  })
  const vec = new T.Vector3()
  const reach = () => {
    for (const { sleeve, hand } of arms) {
      vec.copy(hand.position).sub(sleeve.position)
      sleeve.rotation.set(
        -Math.atan2(vec.y, Math.hypot(vec.x, vec.z)),
        Math.atan2(vec.x, vec.z),
        0,
        'YXZ',
      )
      sleeve.scale.z = vec.length() / 0.89
    }
  }
  const tvCenter = new T.Vector3()
  const lap = new T.Vector3()
  const wavePalm = new T.Vector3()
  const pocket = new T.Vector3(-0.466, 0.183, 0.205)
  const mix = T.MathUtils.lerp
  return (
    t: number,
    mode: Mode | null,
    tv: Parent,
    portrait: number,
    progress: number,
    motion: ReturnType<typeof pickup>,
    hello = greeting(0),
    yaw = 0,
    viewPitch = 0,
  ) => {
    // Sit closer to the cushion edge so the armrest clears the knees in portrait.
    seated.position.set(-0.1 * portrait, 1.037, 0.29 + 0.278 * portrait)
    tvCenter.set(portrait * 0.91, display.y, display.z)
    parent.worldToLocal(tv.localToWorld(tvCenter)).sub(seated.position)
    const pitch = Math.atan2(headHeight - tvCenter.y, Math.hypot(tvCenter.x, tvCenter.z))
    const towards = Math.atan2(tvCenter.x, tvCenter.z)
    const held = mode && equipment[mode].held
    const mobile = held === 'iPhone',
      laptop = held === 'Mac'
    const handheld = mobile || laptop
    const { gear, look, lift, reach: grab } = motion
    const arc = Math.sin(lift * pi)
    const resting = towards - 0.36 - 0.397 * portrait
    const play = handheld ? -0.129 - 0.364 * portrait : resting
    seated.rotation.y = mix(resting, play, lift) - 0.28 * look
    const { turn, shoulders, hips, step, joy, hop, wave, swing, dip } = hello
    const turnToViewer = yaw - parent.rotation.y - seated.rotation.y
    const hipTurn = turnToViewer * 0.236 * hips
    seated.rotation.y += hipTurn
    torso.rotation.order = 'YXZ'
    torso.rotation.y = turnToViewer * 0.407 * shoulders
    for (const [name, device] of Object.entries(devices)) {
      device.visible = name === held && gear > 0
      if (device.visible) device.scale.setScalar(gear)
    }
    const pulse = Math.pow(Math.max(0, Math.sin(t * 0.99)), 8) * lift * (1 - turn)
    const tilt = Math.sin(3.1 * t)
    torso.position.y =
      0.019 * Math.sin(t * 2.8) +
      0.035 * pulse -
      0.047 * look +
      0.081 * arc +
      0.076 * hop -
      0.071 * dip
    torso.rotation.x =
      mix(-0.012, handheld ? 0.103 : -0.042, lift) +
      0.044 * Math.sin(t * 1.71) * (1 - turn) +
      0.105 * look +
      0.097 * dip -
      0.048 * step
    torso.rotation.z =
      (laptop ? 0.016 : 0.045) * Math.sin(t * 2.18) * (1 - turn) +
      0.135 * look -
      0.065 * arc +
      0.032 * swing
    head.rotation.set(
      mix(pitch, mobile ? 0.408 : laptop ? 0.327 : pitch, lift) -
        torso.rotation.x +
        0.036 * Math.sin(t * 2.8) +
        0.39 * look,
      mix(-0.15 + 0.262 * portrait, mobile ? -0.182 : -0.108, lift) +
        0.03 * Math.cos(t * 1.7) -
        0.41 * look,
      -0.069 * tilt + 0.08 * look,
      'YXZ',
    )
    // The head leads, then the shoulders and hips catch up. Compensate
    // for both so the face keeps looking at the viewer during the wave.
    head.rotation.y = mix(head.rotation.y, turnToViewer, turn) - hipTurn - torso.rotation.y
    head.rotation.x = mix(
      head.rotation.x,
      -viewPitch - torso.rotation.x + 0.039 * joy - 0.056 * hop,
      turn,
    )
    head.rotation.z += joy * 0.113 - 0.037 * swing
    expression(joy)
    flourish(hello.time, portrait)
    cape.rotation.x = 0.049 * Math.sin(2.8 * t) - 0.138 * arc - 0.115 * hop - 0.104 * shoulders
    // Keep the tail on the armrest even when the body turns towards the pocket.
    tail.rotation.x = 0.13 * Math.sin(t * 2.9) + 0.128 * look + 0.2 * joy
    tail.rotation.y = -seated.rotation.y + 0.088 * Math.sin(t * 2.5)
    ears.forEach((ear, i) => {
      const twitch = Math.max(0, Math.cos(1.51 * t + i * 0.4)) ** 19
      ear.rotation.z =
        (i ? 1 : -1) *
        (0.11 * look + 0.201 * hop + 0.122 * step + 0.108 * twitch * Math.sin(t * 19))
    })
    const openness = T.MathUtils.clamp(Math.abs(Math.sin(t * 1.23 + 0.8)) * 10, 0.053, 1)
    blink(mix(openness, 1, turn) * (1 - 0.91 * dip ** 4))
    for (let i = 0; i < 2; i++)
      feet[i].rotation.x =
        -0.152 -
        0.1 * portrait +
        (laptop ? 0.024 : 0.116) * Math.sin(t * 3.6 + i * 2.64) * (1 - turn) -
        (handheld ? 0 : 0.174 * pulse) -
        (laptop ? 0.125 : 0.31) * arc +
        hello.footSwing * sides[i] -
        0.098 * step -
        0.049 * hop
    // Swing the small item forward around the knee. Only the item scales,
    // never the two hands. The opposite palm meets its grip at the crest.
    hands.position.set(
      mix(pocket.x, laptop ? 0 : 0.035 * tilt, lift) - 0.174 * arc,
      mix(
        pocket.y,
        laptop
          ? 0.4 + 0.692 * torso.rotation.x - torso.position.y
          : (mobile ? 0.48 : 0.362) + 0.026 * tilt + (mobile ? 0 : 0.073 * pulse),
        lift,
      ) +
        0.264 * arc,
      mix(pocket.z, laptop ? 0.822 : mobile ? 1.042 : 1.012 + 0.08 * portrait, lift) + 0.271 * arc,
    )
    if (!laptop) {
      hands.position.y -= 0.024 * shoulders
      hands.position.x += (mobile ? 0.124 : 0.149) * wave
      hands.position.z -= 0.076 * wave
    }
    hands.rotation.set(
      mobile ? 0.277 : laptop ? -torso.rotation.x * lift : -0.345 + 0.05 * tilt,
      (mobile ? -0.381 - 0.143 * portrait : 0) + (laptop ? 0 : -0.062 * tilt) + 0.39 * arc,
      laptop ? -0.19 * arc : 0.087 * Math.sin(t * 3.72) * (1 - turn) - 0.47 * arc - 0.133 * wave,
    )
    hands.updateMatrix()
    for (const { hand, s } of arms) {
      lap.set(s * 0.287, 0.243 + 0.018 * tilt, 0.525)
      hand.position
        .set(
          s * (mobile ? 0.214 : laptop ? 0.242 : held === 'joycon' ? 0.377 : 0.436),
          laptop ? 0.076 + 0.018 * Math.sin(t * 14 + s * 1.47) : -0.015,
          laptop ? -0.037 : mobile ? -0.044 : -0.089,
        )
        .multiplyScalar(gear)
        .applyMatrix4(hands.matrix)
      const grip = s < 0 ? grab : motion.catch
      hand.position.lerp(lap, 1 - grip)
      hand.position.y += 0.115 * Math.sin(pi * grip)
      if (s < 0 && wave > 0) {
        // Arc around the device before raising the palm beside the cheek.
        wavePalm.set(-1.153 + 0.082 * swing, 1.017 + 0.181 * swing, 0.12 + 0.023 * swing)
        hand.position.lerp(wavePalm, wave)
        hand.position.x -= 0.162 * Math.sin(pi * wave)
      }
    }
    shine(progress)
    reach()
    return head
  }
}
