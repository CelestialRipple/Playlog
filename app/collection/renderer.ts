import * as T from 'three'
import { shell } from './models'
import { faceSize, formats, type Format } from './spec'
import { printFace, type Print } from './print'

export interface Pose {
  airborne?: boolean
  yaw: number
  pitch: number
  roll: number
  lift: number
}

// The renderer stays offscreen. Each visible tile keeps the last frame on a
// small 2D surface. Only models changing pose need another WebGL draw.
export function createRenderer(onLoss: () => void) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setSize(584, 584, false)
  renderer.setClearColor(0, 0)
  canvas.addEventListener('webglcontextlost', onLoss)
  const scene = new T.Scene()
  const lens = new T.OrthographicCamera(-130, 130, 130, -130, 1, 900)
  lens.position.z = 400
  const ambient = new T.HemisphereLight('#fffaf3', '#b7c8ed', 1.72)
  const sun = new T.DirectionalLight('#fff6e9', 2.25)
  sun.position.set(-4, 6, 5)
  const rim = new T.DirectionalLight('#a4cfff', 1.46)
  rim.position.set(3, 3, -4)
  scene.add(ambient, sun, rim)
  const plastic = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x494448, shininess: 38 })
  const shapes = new Map<Format, T.Mesh>()

  function draw(c: CanvasRenderingContext2D, p: Print, pose: Pose) {
    const { yaw, pitch, roll, lift } = pose
    const { width: w, height: h } = c.canvas
    const { width, height, depth } = formats[p.format]
    const k = faceSize(p.format, w, h) * (1 + lift * 0.044)
    const film = p.format === 'film'
    const y = h / 2 - k * ((film ? 0 : 3) + lift * 3)
    let item = shapes.get(p.format)
    if (!item) {
      item = shell(p.format, plastic)
      shapes.set(p.format, item)
    }
    item.rotation.set(pitch, yaw, roll, 'ZXY')
    scene.add(item)
    renderer.render(scene, lens)
    scene.remove(item)
    const e = item.matrix.elements
    c.clearRect(0, 0, w, h)
    c.save()
    // A ground shadow would otherwise spin around with the airborne model.
    if (pose.airborne) c.globalAlpha = 0
    c.translate(w / 2, film ? y + k * (height / 2 + lift * 3) : h * 0.921)
    c.scale(k * width * (0.54 + 0.09 * lift) * (0.36 + 0.64 * Math.abs(e[0])), k * (8 + lift * 2))
    const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    shadow.addColorStop(0, '#57301b59')
    shadow.addColorStop(1, '#57301b00')
    c.fillStyle = shadow
    c.fillRect(-1, -1, 2, 2)
    c.restore()
    c.drawImage(canvas, w / 2 - 130 * k, y - 130 * k, 260 * k, 260 * k)
    // Under orthographic projection a planar print is affine. Project it
    // from the shell's own transform, keeping external art out of GPU textures.
    const back = e[10] < 0
    if (Math.abs(e[10]) > 0.006) {
      const side = back ? -1 : 1
      const z = !back && (p.format === 'red' || p.format === 'black') ? 6.9 : (side * depth) / 2
      c.save()
      c.setTransform(
        k * e[0] * side,
        -k * e[1] * side,
        -k * e[4],
        k * e[5],
        w / 2 + k * e[8] * z,
        y - k * e[9] * z,
      )
      printFace(c, p, back, Math.atan2(e[8] * side, Math.abs(e[10])), pitch)
      c.restore()
    }
    c.canvas.dataset.face = back ? 'back' : 'front'
  }
  return {
    draw,
    // Keep the offscreen buffer square. The rack uses its own orthographic
    // camera and crops the central band without resizing the WebGL buffer.
    preview(ctx: CanvasRenderingContext2D, model: T.Group, camera: T.Camera) {
      const { width, height } = ctx.canvas
      const band = (canvas.width * height) / width
      scene.add(model)
      renderer.render(scene, camera)
      scene.remove(model)
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(canvas, 0, (canvas.height - band) / 2, canvas.width, band, 0, 0, width, height)
    },
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLoss)
      for (const m of shapes.values()) m.geometry.dispose()
      plastic.dispose()
      renderer.dispose()
      if (!context.isContextLost()) renderer.forceContextLoss()
    },
  }
}
