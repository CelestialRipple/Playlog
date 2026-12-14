import * as T from 'three'
import { box, panel, painted, rim, mesh, cyl, orb, pivot, pipe, pi, sides, type Parent } from './model'

const shell = '#2c303a',
  black = '#10121a',
  graphite = '#464955',
  white = '#f2f4ff'
const cyan = '#32d8fc',
  coral = '#fa573b'

// Local +Z points away from the player. In their view the left stick
// therefore sits on +X. Top surfaces are sculpted in the XZ plane.
function casing(
  node: Parent,
  shape: T.Shape,
  color: string,
  height: number,
  thickness: number,
  round: number,
) {
  const shell = new T.ExtrudeGeometry(shape, {
    depth: thickness,
    steps: 1,
    bevelSegments: 5,
    bevelSize: round,
    bevelThickness: round,
    curveSegments: 16,
  })
  shell.rotateX(-pi / 2)
  return mesh(node, shell, color, 0, height, 0)
}
function thumbstick(node: Parent, x: number, z: number, y: number, accent: string) {
  cyl(node, black, x, y, z, 0.072, 0.02)
  rim(node, accent, x, y + 0.009, z, 0.063, 0.008)
  cyl(node, graphite, x, y + 0.032, z, 0.033, 0.049, 0.042)
  cyl(node, black, x, y + 0.064, z, 0.06, 0.022, 0.056)
  rim(node, graphite, x, y + 0.075, z, 0.052, 0.006)
  cyl(node, shell, x, y + 0.075, z, 0.043, 0.004)
}
function dpad(node: Parent, x: number, z: number, y: number, color: string) {
  for (const s of sides) {
    box(node, color, x + s * 0.049, y, z, 0.062, 0.022, 0.057, 0.01)
    box(node, color, x, y, z + s * 0.049, 0.057, 0.022, 0.062, 0.01)
  }
}
function faceButtons(node: Parent, x: number, z: number, y: number, kind: 'psn' | 'xbox' | 'switch') {
  const xbox = kind === 'xbox',
    ps = kind === 'psn'
  const labels = ps ? '□△○×' : xbox ? 'XYBA' : x < 0 ? 'YXAB' : '◀▲▶▼'
  const ink = painted(256, 256, (c) => {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = ps ? 'bold 53px sans-serif' : xbox ? 'bold 50px sans-serif' : 'bold 32px sans-serif'
    for (let i = 0; i < 4; i++) {
      const a = (i * pi) / 2
      c.fillStyle = ps ? '#58617e' : xbox ? ['#4cbaff', '#ffcf2f', '#ff6453', '#83ea67'][i] : '#f7f7f7'
      c.fillText(labels[i], 128 - 80 * Math.cos(a), 130 - 80 * Math.sin(a))
    }
  })
  panel(node, ink, x, y + 0.024, z, 0.2176, 0.2176, false).rotation.set(-pi / 2, pi, 0, 'YXZ')
  for (let i = 0; i < 4; i++) {
    const a = (i * pi) / 2,
      px = x + 0.068 * Math.cos(a),
      pz = z + 0.068 * Math.sin(a)
    cyl(node, black, px, y, pz, 0.033, 0.012, 0.035, 14)
    cyl(node, kind === 'psn' ? '#d5dbe9' : shell, px, y + 0.012, pz, 0.029, 0.02, 0.029, 14)
  }
}
function shoulders(node: Parent) {
  for (const a of sides) {
    box(node, black, a * 0.278, 0.035, 0.245, 0.172, 0.07, 0.071, 0.031)
    box(node, shell, a * 0.278, -0.041, 0.25, 0.15, 0.105, 0.088, 0.034).rotation.x = -0.22
  }
}
function dualSense(parent: Parent) {
  const pad = pivot(parent)
  const center = new T.Shape()
  center.moveTo(-0.267, -0.19)
  center.lineTo(0.267, -0.19)
  center.bezierCurveTo(0.39, -0.06, 0.328, 0.174, 0.171, 0.174)
  center.bezierCurveTo(0.04, 0.107, -0.04, 0.107, -0.171, 0.174)
  center.bezierCurveTo(-0.328, 0.174, -0.39, -0.06, -0.267, -0.19)
  casing(pad, center, black, -0.069, 0.118, 0.024)
  for (const a of sides) {
    const wing = new T.Shape()
    wing.moveTo(a * 0.177, -0.198)
    wing.bezierCurveTo(a * 0.256, -0.246, a * 0.359, -0.209, a * 0.395, -0.114)
    wing.bezierCurveTo(a * 0.454, 0.026, a * 0.513, 0.313, a * 0.406, 0.304)
    wing.bezierCurveTo(a * 0.357, 0.295, a * 0.314, 0.13, a * 0.216, 0.083)
    wing.bezierCurveTo(a * 0.145, 0.045, a * 0.148, -0.147, a * 0.177, -0.198)
    casing(pad, wing, white, -0.037, 0.083, 0.048)
    orb(pad, white, a * 0.384, -0.059, -0.116, 0.08, 0.09, 0.196).rotation.y = -a * 0.22
    pipe(
      pad,
      new T.MeshBasicMaterial({ color: '#53beff' }),
      [
        [0.174 * a, 0.096, 0.196],
        [0.158 * a, 0.096, 0.089],
        [0.139 * a, 0.094, 0.026],
      ],
      0.007,
    )
    thumbstick(pad, a * 0.133, -0.079, 0.079, graphite)
    box(pad, graphite, a * 0.202, 0.101, 0.161, 0.019, 0.014, 0.051, 0.006)
  }
  box(pad, '#e7ecf7', 0, 0.082, 0.123, 0.295, 0.039, 0.204, 0.019)
  box(pad, '#303643', 0, 0.102, 0.22, 0.175, 0.009, 0.009)
  for (let i = -2; i <= 2; i++) cyl(pad, graphite, i * 0.019, 0.079, 0.007, 0.005, 0.005, 0.005, 7)
  cyl(pad, graphite, 0, 0.074, -0.054, 0.023, 0.01)
  dpad(pad, 0.294, 0.044, 0.103, '#9eaabc')
  faceButtons(pad, -0.294, 0.044, 0.094, 'psn')
  shoulders(pad)
  return pad
}
function xboxPad(parent: Parent) {
  const pad = pivot(parent)
  const shape = new T.Shape()
  shape.moveTo(0, -0.199)
  shape.bezierCurveTo(0.184, -0.199, 0.327, -0.284, 0.389, -0.12)
  shape.bezierCurveTo(0.451, 0.055, 0.485, 0.301, 0.397, 0.302)
  shape.bezierCurveTo(0.335, 0.301, 0.287, 0.102, 0.207, 0.102)
  shape.bezierCurveTo(0.048, 0.072, -0.048, 0.072, -0.207, 0.102)
  shape.bezierCurveTo(-0.287, 0.102, -0.335, 0.301, -0.397, 0.302)
  shape.bezierCurveTo(-0.485, 0.301, -0.451, 0.055, -0.389, -0.12)
  shape.bezierCurveTo(-0.327, -0.284, -0.184, -0.199, 0, -0.199)
  casing(pad, shape, black, -0.058, 0.043, 0.046)
  casing(pad, shape, '#353845', 0.011, 0.05, 0.041)
  shoulders(pad)
  for (const a of sides) {
    orb(pad, shell, 0.375 * a, -0.05, -0.132, 0.085, 0.079, 0.182).rotation.y = -0.291 * a
    cyl(pad, black, a * 0.084, 0.107, 0.062, 0.022, 0.014)
    box(pad, '#a2a9b0', a * 0.084, 0.116, 0.062, 0.024, 0.003, 0.006)
  }
  thumbstick(pad, 0.276, 0.077, 0.104, graphite)
  thumbstick(pad, -0.132, -0.048, 0.104, graphite)
  cyl(pad, black, 0.126, 0.106, -0.055, 0.089, 0.013, 0.089, 16)
  cyl(pad, graphite, 0.126, 0.116, -0.055, 0.078, 0.018, 0.079, 8)
  dpad(pad, 0.126, -0.055, 0.128, '#606673')
  faceButtons(pad, -0.285, 0.067, 0.109, 'xbox')
  box(pad, black, 0, 0.108, -0.017, 0.065, 0.012, 0.029, 0.011)
  cyl(pad, black, 0, 0.106, 0.158, 0.052, 0.02)
  cyl(pad, white, 0, 0.119, 0.158, 0.039, 0.01)
  for (const s of sides) box(pad, black, 0, 0.126, 0.158, 0.074, 0.006, 0.009).rotation.y = (s * pi) / 4
  return pad
}
function joyConGrip(parent: Parent) {
  const pad = pivot(parent)
  box(pad, shell, 0, 0, 0, 0.343, 0.128, 0.443, 0.041)
  for (const a of sides) {
    const x = 0.25 * a
    orb(pad, black, a * 0.308, -0.073, -0.067, 0.107, 0.112, 0.369).rotation.y = -a * 0.307
    box(pad, graphite, x, 0.026, 0, 0.219, 0.146, 0.576, 0.1)
    box(pad, a === 1 ? cyan : coral, a * 0.156, 0.036, 0, 0.01, 0.128, 0.455, 0.007)
    box(pad, black, x, 0.007, 0.271, 0.177, 0.092, 0.052, 0.022)
    thumbstick(pad, x, 0.095 * a, 0.103, a === 1 ? cyan : coral)
    box(pad, black, 0.2 * a, 0.106, 0.212, 0.041, 0.013, 0.012)
    if (a < 0) box(pad, black, 0.2 * a, 0.107, 0.212, 0.012, 0.013, 0.041)
    for (let i = 0; i < 4; i++)
      cyl(pad, i === 0 ? '#83eb76' : black, 0.123 * a, 0.066, 0.055 - i * 0.034, 0.009, 0.007, 0.009, 8)
  }
  faceButtons(pad, -0.255, 0.089, 0.102, 'switch')
  faceButtons(pad, 0.255, -0.084, 0.102, 'switch')
  box(pad, black, 0.203, 0.107, -0.2, 0.048, 0.014, 0.048, 0.006)
  rim(pad, '#adb2ba', -0.2, 0.112, -0.177, 0.022, 0.004)
  cyl(pad, black, -0.2, 0.106, -0.177, 0.019, 0.017)
  box(pad, black, -0.2, 0.109, -0.236, 0.053, 0.015, 0.037, 0.008)
  return pad
}
export function controllers(parent: Parent) {
  return { dualsense: dualSense(parent), xbox: xboxPad(parent), joycon: joyConGrip(parent) }
}
