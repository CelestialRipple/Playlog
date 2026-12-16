import * as T from 'three'
import type { RoomLight } from './weather'
import { precipitation } from './precipitation'
import { coastalView, coastDepth, seaLens, setSeaView, windowDepth } from './arrangement'
import { batch, disposeScene, pivot } from './model'
import { cape, cloud, gull, island, palm, sailboat } from './island'
import { rollOcean, plankHeight } from './curve'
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
  const fall = precipitation(scene)
  const frost = { value: 0 }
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

  const near = place(coastDepth.palm, -4.77, -3.07, 0.25, 0.86)
  const leaves = palm(near.root)
  const wood = place(coastDepth.island, -4.73, -4.83, 0, 0.773)
  island(wood.root)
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
    const bird = place(
      29,
      -2.35 + i * 0.432,
      -1.74 + i * 0.462,
      1.465 - i * 0.117,
      0.205 - i * 0.058,
    )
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
  // Apply the same projection to the boat, moving palm, island and water.
  // The mirror sees their original geometry from underneath the waterline.
  const bent = new Set<T.MeshLambertMaterial>()
  scene.traverse((object) => {
    if (!(object instanceof T.Mesh)) return
    const mat = object.material
    if (!(mat instanceof T.MeshLambertMaterial) || bent.has(mat)) return
    bent.add(mat)
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.frost = frost
      shader.vertexShader =
        rollOcean +
        'uniform float frost;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        // A soft cap on upward-facing leaves and the grassy shore.
        #ifdef USE_COLOR
          float greenery = smoothstep(.01,.09,vColor.g-vColor.r);
          float cap = smoothstep(.08,.55,normal.y);
          vColor.rgb = mix(vColor.rgb,vec3(1.18,1.24,1.36),greenery*cap*frost);
        #endif
        if (cameraPosition.y > 0.) {
          vec3 here = (modelMatrix * vec4(transformed, 1.)).xyz;
          gl_Position.y -= projectionMatrix[1][1] * seaDrop(here);
        }`,
        )
    }
  })
  for (const object of [fill, sun, boat.root, wood.root]) {
    object.traverse((node) => node.layers.enable(1))
  }
  const size = new T.Vector2()
  const sill = new T.Vector3()
  let previous: RoomLight | undefined
  function draw(
    renderer: T.WebGLRenderer,
    room: T.OrthographicCamera,
    p: number,
    yaw: number,
    pitch: number,
    light: RoomLight,
    time: number,
    hdr: boolean,
  ) {
    const width = (room.right - room.left) / room.zoom,
      height = (room.top - room.bottom) / room.zoom
    const view = coastalView(p, yaw, pitch)
    setSeaView(eye, width, height, view)
    sea.update(light, p, time, hdr)
    fall(time, light)
    if (previous !== light) {
      const { phase, height: altitude, blue, day } = light
      const palette = (night: string, dusk: string, noon: string) =>
        new T.Color(night).lerp(new T.Color(dusk).lerp(new T.Color(noon), blue), day)
      sun.position.set(-6 + phase * 12, 4 + altitude * 5, 4)
      sun.intensity = light.sunlight * (1.39 + altitude * 0.24)
      sun.color.copy(palette('#8886ef', '#ff9853', '#fff0c3'))
      fill.color.copy(palette('#829afc', '#fba7aa', '#fffcec'))
      fill.groundColor.copy(palette('#544888', '#bd7898', '#b8dada'))
      fill.intensity = 0.229 + light.daylight * (1.36 + 0.66 * blue)
      const cover = day - light.sunlight
      fill.color.lerp(new T.Color('#ccddff'), cover)
      frost.value = light.weather === 'snow' ? 1 : 0
      // Keep a little daylight haze on the distant coast to soften its silhouette.
      haze.near = (4 + 6 * day) * light.range
      haze.far = (78 - 14 * day) * light.range
      haze.color.copy(
        light.weather === 'clear' ? palette('#273461', '#ffc8a7', '#cbf5ff') : sea.horizon,
      )
      if (light.weather !== 'clear' && light.weather !== 'fog')
        haze.color.lerp(sea.zenith, light.weather === 'rain' ? 0.37 : 0.22)
      const stretch = light.weather === 'clear' ? 1 : light.weather === 'cloudy' ? 1.48 : 1.83
      for (const layer of clouds) {
        layer.root.visible = light.weather !== 'fog'
        layer.root.scale.x = layer.root.scale.z * stretch
      }
      previous = light
    }
    for (const layer of [near, wood]) layer.position(p)
    const gust = light.wind + (light.wind - 1) * 0.43 * Math.sin(0.71 * time)
    leaves.rotation.z = 0.022 * gust * Math.sin(time * 1.51)
    leaves.rotation.y = 0.04 * gust * Math.sin(time * 0.91)
    boat.position(p, 0.289 * Math.sin(time * 0.121))
    hull.rotation.z = 0.053 * Math.sqrt(gust) * Math.sin(time * 2.16)
    hull.position.y = 0.024 + 0.021 * gust * Math.sin(time * 2.24)
    clouds.forEach((layer, i) => {
      layer.position(p, 0.52 * Math.sin(time * 0.037 * light.wind + i * 3))
    })
    for (const fly of birds) fly(p, time, light.sunlight)
    extent.x = width
    setSeaView(mirror, width, extent.y, view, true)
    renderer.setRenderTarget(reflection)
    renderer.clear()
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    // Only shade the part of the canvas visible above the floor.
    renderer.getSize(size)
    // Clip just below the lower edge of the glass, including oblique views.
    const x = width / 2
    const edge = (x + Math.abs(view.x)) / Math.cos(yaw)
    const lower = sill
      .set((yaw < 0 ? -1 : 1) * edge, plankHeight(edge, -windowDepth), -windowDepth)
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
