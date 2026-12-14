import * as T from 'three'
import { depthOf, type Piece } from './pile-layout'

export const cell = 96
export const perSheet = 128
type Tile = {
  sheet: HTMLCanvasElement
  x: number
  y: number
  format: Piece
  w: number
  h: number
  d: number
}
type Draw = (points: Float32Array, w: number, h: number, selected: number) => void

// Small front-facing solids. Share one annulus and one box per
// atlas page, including the title-specific UVs in the instance data.
function geometry(disc: boolean) {
  if (!disc) return new T.BoxGeometry(1, 1, 1)
  const profile = [
    [0.5, -0.5],
    [0.5, 0.5],
    [0.0625, 0.5],
    [0.0625, -0.5],
  ]
  return new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r, y)),
    28,
  ).rotateX(Math.PI / 2)
}

export function renderer(canvas: HTMLCanvasElement, tiles: Tile[]) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    premultipliedAlpha: true,
  })
  if (!gl) return flat(canvas, tiles)
  const engine = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: false })
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(0, 1, 0, -1, 1, 500)
  camera.position.z = 250
  const item = new T.Object3D()
  const sheets = new Map<HTMLCanvasElement, T.CanvasTexture>()
  const groups: { mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>; ids: number[] }[] = []
  const selectedId = { value: -1 }
  for (let start = 0; start < tiles.length; start += perSheet) {
    const page = tiles.slice(start, start + perSheet)
    const sheet = page[0].sheet
    const texture = new T.CanvasTexture(sheet)
    sheets.set(sheet, texture)
    for (const disc of [false, true]) {
      const ids = page.map((_, i) => i + start).filter((i) => (tiles[i].format === 'disc') === disc)
      if (!ids.length) continue
      const geo = geometry(disc)
      const uv = ids.flatMap((i) => {
        const { x, y } = tiles[i]
        return [(x + cell / 2) / sheet.width, 1 - (y + cell / 2) / sheet.height, depthOf(i), i]
      })
      geo.setAttribute('stamp', new T.InstancedBufferAttribute(new Float32Array(uv), 4))
      const material = new T.ShaderMaterial({
        uniforms: {
          page: { value: texture },
          selectedId,
          span: { value: new T.Vector2((cell - 4) / sheet.width, (cell - 4) / sheet.height) },
        },
        vertexShader: `
          attribute vec4 stamp;
          uniform vec2 span;
          uniform float selectedId;
          varying vec2 photo;
          varying vec3 light;
          void main() {
            photo=stamp.xy+position.xy*span;
            float top=step(abs(stamp.w-selectedId),0.25);
            vec3 n=normalize(mat3(instanceMatrix)*normal);
            float fill=(0.88+0.08*stamp.z)*(0.71+0.29*max(0.,dot(n,vec3(-0.3,0.28,0.91))));
            light=vec3(fill,top,0.09*max(0.,n.y-n.x));
            gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
          }`,
        fragmentShader: `
          uniform sampler2D page;
          varying vec2 photo;
          varying vec3 light;
          void main() {
            vec4 ink=texture2D(page,photo);
            vec3 color=mix(vec3(${disc ? '0.75,0.77,0.85' : '0.09,0.10,0.14'}),ink.rgb,ink.a);
            gl_FragColor=vec4(color*light.x+light.z+light.y*vec3(0.16,0.09,0.01),1.);
          }`,
      })
      const mesh = new T.InstancedMesh(geo, material, ids.length)
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(mesh)
      groups.push({ mesh, ids })
    }
  }

  const shadowGeo = new T.PlaneGeometry(1, 1)
  const flags = tiles.flatMap((tile, i) => [Number(tile.format === 'disc'), i])
  shadowGeo.setAttribute('flags', new T.InstancedBufferAttribute(new Float32Array(flags), 2))
  const shade = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { selectedId },
    vertexShader: `
      attribute vec2 flags;
      varying vec4 local;
      void main(){
        local=vec4(position.xy*2.,flags);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float selectedId;
      varying vec4 local;
      void main(){
        float r=mix(max(abs(local.x),abs(local.y)),length(local.xy),local.z);
        float glow=step(abs(local.w-selectedId),0.25);
        float alpha=(1.-smoothstep(0.73,1.,r))*mix(0.32,1.,glow);
        gl_FragColor=vec4(mix(vec3(0.10,0.055,0.035),vec3(1.,0.65,0.08),glow),alpha);
      }`,
  })
  const shadows = new T.InstancedMesh(shadowGeo, shade, tiles.length)
  shadows.frustumCulled = false
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(shadows)
  const draw: Draw = (points, w, h, selected) => {
    engine.setViewport(0, 0, canvas.width, canvas.height)
    if (camera.right !== w || camera.bottom !== -h) {
      camera.right = w
      camera.bottom = -h
      camera.updateProjectionMatrix()
    }
    selectedId.value = selected
    shadows.count = points.length / 3
    for (const { mesh, ids } of groups) {
      mesh.count = 0
      for (const i of ids) {
        if (i >= shadows.count) break
        const { w, h, d } = tiles[i]
        const x = points[3 * i],
          y = -points[3 * i + 1],
          roll = -points[3 * i + 2]
        const z = i === selected ? 80 : depthOf(i) * 24
        const tilt = 0.11 * Math.sin(i * 43 + roll * 1.6)
        item.position.set(x, y, z)
        item.rotation.set(0.075, tilt, roll, 'ZXY')
        item.scale.set(w, h, d)
        item.updateMatrix()
        mesh.setMatrixAt(mesh.count++, item.matrix)
        item.position.set(x + 2, y - 4, z - 12)
        item.rotation.set(0, 0, roll)
        const k = i === selected ? 1.44 : 1.22
        item.scale.set(w * k, h * k, 1)
        item.updateMatrix()
        shadows.setMatrixAt(i, item.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    shadows.instanceMatrix.needsUpdate = true
    engine.render(scene, camera)
  }
  return {
    draw,
    update(sheet: HTMLCanvasElement) {
      sheets.get(sheet)!.needsUpdate = true
    },
    dispose() {
      for (const mesh of [shadows, ...groups.map((g) => g.mesh)]) {
        mesh.geometry.dispose()
        mesh.material.dispose()
        mesh.dispose()
      }
      sheets.forEach((t) => t.dispose())
      engine.dispose()
      engine.forceContextLoss()
    },
  }
}

// Same world and hit targets on browsers that disable WebGL.
function flat(canvas: HTMLCanvasElement, tiles: Tile[]) {
  const ctx = canvas.getContext('2d')!
  const order = tiles.map((_, i) => i).sort((a, b) => depthOf(a) - depthOf(b))
  const draw: Draw = (points, w, h, selected) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const sx = canvas.width / w,
      sy = canvas.height / h
    ctx.save()
    for (const i of [...order, selected]) {
      if (i < 0 || i >= points.length / 3) continue
      const tile = tiles[i]
      const a = points[i * 3 + 2],
        cos = Math.cos(a),
        sin = Math.sin(a)
      ctx.setTransform(
        sx * cos,
        sy * sin,
        -sx * sin,
        sy * cos,
        sx * points[3 * i],
        sy * points[3 * i + 1],
      )
      if (i === selected) {
        ctx.fillStyle = '#ffba39'
        ctx.beginPath()
        ctx.roundRect(-tile.w / 2 - 4, -tile.h / 2 - 4, tile.w + 8, tile.h + 8, 7)
        ctx.fill()
      }
      ctx.drawImage(
        tile.sheet,
        tile.x + 2,
        tile.y + 2,
        cell - 4,
        cell - 4,
        -tile.w / 2,
        -tile.h / 2,
        tile.w,
        tile.h,
      )
    }
    ctx.restore()
  }
  return { draw, update() {}, dispose() {} }
}
