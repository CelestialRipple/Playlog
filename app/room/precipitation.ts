import * as T from 'three'
import { seaLens, windowDepth } from './arrangement'
import { rollOcean } from './curve'
import type { RoomLight } from './weather'

// Each quad has a stable seed. Both passes use the room clock, so pause,
// offscreen throttling and reduced motion apply to every drop and flake.
const vertex = `
uniform float clock, daylight;
uniform bool snow;
varying vec2 local;
varying float opacity;
vec4 random4(float id) {
  vec4 p = fract(vec4(id) * vec4(.1031, .1030, .0973, .1099));
  p += dot(p, p.wzxy + 33.33);
  return fract((p.xxyz + p.yzzw) * p.zywx);
}
void main() {
  vec4 seed = random4(float(gl_InstanceID) + 1.);
  local = position.xy;
`

function particles(scene: T.Scene, vs: string, fs: string) {
  const geometry = new T.InstancedBufferGeometry()
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  )
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  const uniforms = { clock: { value: 0 }, daylight: { value: 0 }, snow: { value: false } }
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: rollOcean + vertex + vs + '\n}',
    fragmentShader: `
    varying vec2 local;
    varying float opacity;
    uniform bool snow;
    void main() {
      ${fs}
      #include <colorspace_fragment>
    }`,
  })
  const layer = new T.Mesh(geometry, material)
  layer.frustumCulled = false
  scene.add(layer)
  return (time: number, light: RoomLight, count: number) => {
    layer.visible = count > 0
    geometry.instanceCount = count
    uniforms.clock.value = time
    uniforms.daylight.value = light.day
    uniforms.snow.value = light.weather === 'snow'
  }
}

// A volume of falling particles behind the glass. The coast camera supplies
// parallax and depth occlusion; the mirror camera never draws this layer.
export function precipitation(scene: T.Scene) {
  const draw = particles(
    scene,
    `
    float z = -.16 - 19. * seed.z * seed.z;
    float scale = 1. - z / ${seaLens.toFixed(1)};
    float speed = (snow ? .082 : .99) * (.7 + seed.w*.63) / sqrt(scale);
    float fall = fract(seed.y + clock*speed);
    float phase = 6.28 * seed.x + clock * (1.05 + seed.w);
    float drift = snow ? .36*sin(phase)+.21*cos(2.2*phase) : .06*sin(phase);
    float x = 22.*(seed.x-.5) + (fall-.5)*(snow ? 2.1 : 1.61) + drift;
    vec3 p = vec3(x*scale, 1.68 + (5.-7.*fall)*scale, z);
    p.y -= seaDrop(p);
    float size = (.59+.68*seed.w) * sqrt(scale);
    vec2 offset = local * (snow ? vec2(.042) : vec2(.012,.151));
    if (!snow) offset.x -= offset.y*.23;
    p.xy += size*offset;
    opacity = (snow ? .93 : .47) * (.74 + .26*daylight) * (1.-.57*seed.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
  `,
    `
    if (snow) {
      float r = length(local);
      float petal = .68+.075*cos(6.*atan(local.y,local.x));
      float edge = 1.-smoothstep(petal-.25,petal+.18,r);
      gl_FragColor = vec4(.93,.98,1.,opacity*(edge+.15*(1.-smoothstep(0.,1.,r))));
    } else {
      float fade = (1.-smoothstep(.32,1.,abs(local.x))) * (1.-smoothstep(.3,1.,abs(local.y)));
      gl_FragColor = vec4(.72,.89,1.,opacity*fade*(.87-.32*local.y));
    }
  `,
  )
  return (t: number, light: RoomLight) =>
    draw(t, light, light.weather === 'rain' ? 2200 : light.weather === 'snow' ? 1140 : 0)
}

// These beads belong to the window plane in the indoor camera. The wooden
// frames, curtains and furniture occlude them even at the ends of a tilt.
export function glassDrops(scene: T.Scene) {
  const draw = particles(
    scene,
    `
    float phase = fract(seed.w + clock*(.06 + .14*seed.y));
    float run = smoothstep(.43,.86,phase);
    float radius = .013 + .033*seed.z*seed.z;
    vec3 p = vec3((seed.x-.5)*22., .48 + seed.y*5.7, -${(windowDepth + 0.16).toFixed(2)});
    p.y -= run*(.13 + .85*seed.z);
    p.x += .016*sin(9.*run+seed.w*6.);
    local.y = local.y*2.3+1.3;
    p.xy += local*vec2(radius,1.19*radius);
    opacity = (.46+.32*daylight)*smoothstep(0.,.18,phase)*(1.-smoothstep(.82,1.,phase));
    gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
  `,
    `
    float radius = length(local*vec2(1.+.16*local.y,1.));
    float edge = 1.-smoothstep(.76,1.,radius);
    float spark = 1.-smoothstep(.12,.45,length(local-vec2(-.27,.38)));
    float foot = smoothstep(.28,.80,-local.y);
    float trace = (1.-smoothstep(.04,.3,abs(local.x)))*smoothstep(.6,1.,local.y)*(1.-smoothstep(1.,3.6,local.y));
    vec3 tint = mix(vec3(.036,.13,.22),vec3(1.),max(spark,foot));
    gl_FragColor = vec4(tint, opacity*(edge*(.30+.70*max(spark,foot))+.22*trace));
  `,
  )
  return (t: number, light: RoomLight) => draw(t, light, light.weather === 'rain' ? 420 : 0)
}
