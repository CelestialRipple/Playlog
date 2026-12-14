import * as T from 'three'
import type { daylight } from './daylight'
import { coastalView, coastDepth, seaLens, setSeaView, windowDepth } from './arrangement'
import { batch, disposeScene, pivot } from './model'
import { cape, cloud, gull, island, palm, sailboat } from './island'
import { seaside } from './seaside'

export function coast() {
  const scene = new T.Scene()
  const eye = new T.PerspectiveCamera(60, 1, 0.2, 380)
  // The second eye sees the shore from below, looking up to the same horizon.
  // A thin render target covers just the band of sky reflected in the water.
  const mirror = new T.PerspectiveCamera(60, 1, 0.2, 100)
  mirror.layers.set(1)
  const reflection = new T.WebGLRenderTarget(480, 112)
  const extent = new T.Vector2(0, 2.32)
  const sea = seaside(scene, reflection.texture, extent)
  const haze = new T.Fog('#c8f7ee', 4, 78)
  scene.fog = haze
  const fill = new T.HemisphereLight()
  const sun = new T.DirectionalLight()
  scene.add(fill, sun)
  // Map the designer's positions at the window to physical distances beyond it.
  // Only the starting composition changes for portrait, not the parallax.
  function place(distance: number, x: number, tallX: number, y: number, size: number) {
    const ratio = 1 + distance / seaLens
    const root = pivot(scene, x * ratio, y * ratio, -distance)
    root.scale.setScalar(size * ratio)
    return {
      root,
      position(p: number, offset = 0) {
        root.position.x = (x + (tallX - x) * p + offset) * ratio
      },
    }
  }

  const near = place(coastDepth.palm, -5.05, -3.415, 0.26, 0.88)
  const leaves = palm(near.root)
  const bay = place(coastDepth.island, 4.13, 2.75, 0, 0.768)
  island(bay.root, true)
  const wood = place(22, -4.73, -4.83, 0, 0.773)
  island(wood.root, false)
  const boat = place(coastDepth.boat, -1.129, -2.01, 0, 0.692)
  const hull = sailboat(boat.root)
  for (const [d, x, s] of [
    [59, -5.92, 1.609],
    [43, -3.62, 0.936],
    [54, 5.7, 1.344],
    [41, 3.116, 0.71],
  ]) {
    cape(place(d, x, x, 0, s).root)
  }
  const clouds = [
    [23, -3.91, -3.262, 0.82, 1.041],
    [31, 0.567, 2.572, 1.36, 0.995],
    [44, 2.78, 3.71, 0.716, 0.652],
    [27, 6.006, 5.22, 1.338, 1.425],
    [48, -2.282, -1.922, 0.477, 0.522],
    [28, -2.07, -2.666, 2.41, 0.85],
    [33, 4.2, 2.97, 3.09, 0.858],
  ].map(([d, x, tallX, h, s]) => {
    const layer = place(d, x, tallX, h + 1.68 / (1 + d / seaLens), s)
    cloud(layer.root)
    layer.root.scale.y *= 0.82 + 0.24 * Math.cos(x * 2)
    return layer
  })
  const birds = [0, 1].map((i) => {
    const bird = place(29, -2.35 + i * 0.432, -1.74 + i * 0.462, 1.465 - i * 0.117, 0.205 - i * 0.058)
    const wings = gull(bird.root)
    return (p: number, time: number, day: number) => {
      bird.root.visible = day > 0.24
      bird.position(p, ((time * 0.208 + 16) % 27) - 16)
      bird.root.rotation.z = 0.193 * Math.sin(time * 1.52 + i)
      for (const [j, wing] of wings.entries())
        wing.rotation.z = (j ? 1 : -1) * (0.23 + 0.271 * Math.sin(time * 5.14 + 2 * i))
    }
  })
  batch(scene)
  for (const object of [fill, sun, boat.root, bay.root, wood.root]) {
    object.traverse((node) => node.layers.enable(1))
  }
  const size = new T.Vector2()
  const sill = new T.Vector3()
  let previous: ReturnType<typeof daylight> | undefined
  function draw(
    renderer: T.WebGLRenderer,
    room: T.OrthographicCamera,
    p: number,
    yaw: number,
    pitch: number,
    light: ReturnType<typeof daylight>,
    time: number,
    hdr: boolean,
  ) {
    const width = room.right - room.left,
      height = room.top - room.bottom
    const view = coastalView(p, yaw, pitch)
    setSeaView(eye, width, height, view)
    sea(light, p, time, hdr)
    if (previous !== light) {
      const { phase, height: altitude, blue, day } = light
      const palette = (night: string, dusk: string, noon: string) =>
        new T.Color(night).lerp(new T.Color(dusk).lerp(new T.Color(noon), blue), day)
      sun.position.set(-6 + phase * 12, 4 + altitude * 5, 4)
      sun.intensity = day * (1.39 + altitude * 0.24)
      sun.color.copy(palette('#8886ef', '#ff9853', '#fff0c3'))
      fill.color.copy(palette('#829afc', '#fba7aa', '#fffcec'))
      fill.groundColor.copy(palette('#544888', '#bd7898', '#b8dada'))
      fill.intensity = 0.229 + day * (1.36 + 0.66 * blue)
      // Keep a little daylight haze on the islands to soften their silhouettes.
      haze.near = 4 + 6 * day
      haze.far = 78 - 3 * day
      haze.color.copy(palette('#273461', '#ffc8a7', '#cbf5ff'))
      previous = light
    }
    for (const layer of [near, bay, wood]) layer.position(p)
    leaves.rotation.z = 0.022 * Math.sin(time * 1.51)
    leaves.rotation.y = 0.04 * Math.sin(time * 0.91)
    boat.position(p, 0.289 * Math.sin(time * 0.121))
    hull.rotation.z = 0.053 * Math.sin(time * 2.16)
    hull.position.y = 0.024 + 0.021 * Math.sin(time * 2.24)
    clouds.forEach((layer, i) => layer.position(p, 0.52 * Math.sin(time * 0.037 + i * 3)))
    for (const fly of birds) fly(p, time, light.day)
    extent.x = width
    setSeaView(mirror, width, extent.y, view, true)
    renderer.setRenderTarget(reflection)
    renderer.clear()
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    // Only shade the part of the canvas visible above the floor.
    renderer.getSize(size)
    // Clip just below the lower edge of the glass, including oblique views.
    const x = width / (2 * room.zoom)
    const lower = sill
      .set((Math.sign(yaw) * (x + Math.abs(view.x))) / Math.cos(yaw), 0, -windowDepth)
      .project(room).y
    const bottom = Math.max(0, Math.floor(size.y * (0.5 + 0.5 * lower)) - 3)
    renderer.setScissor(0, bottom, size.x, size.y - bottom)
    renderer.setScissorTest(true)
    renderer.render(scene, eye)
    renderer.setScissorTest(false)
  }
  return {
    draw,
    dispose() {
      reflection.dispose()
      disposeScene(scene)
    },
  }
}
