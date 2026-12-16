import * as T from 'three'
import type { daylight } from './daylight'
import { mesh } from './model'
import { rollOcean } from './curve'
import { seaLens } from './arrangement'

const skyShader =
  rollOcean +
  `
varying vec3 ray;
uniform vec2 sun;
uniform vec3 zenith, rim;
uniform float day, clock, lens, peak, blue;

float stars(vec2 p, float size) {
  vec2 cell = floor(p);
  vec3 h = fract(vec3(cell.xyx) * vec3(.1031,.1030,.0973));
  h += dot(h, h.yzx + 33.33);
  h = fract((h.xxy + h.yzz) * h.zyx);
  vec2 d = abs(fract(p)-.11-.78*h.xy);
  float r = length(d) / size;
  float twinkle = .75+.25*cos(6.28*h.x+clock*(1.+h.y));
  float crossLight = max(0.,1.-min(d.x,d.y)*100.) * max(0.,1.-r*9.);
  return smoothstep(.52,.85,h.z)*twinkle*(1.-smoothstep(.003,.023,r)+crossLight+ .25*exp(-13.*r));
}

void main() {
  // Project a direction on the skydome. Eye translation can't drag the sun or the stars.
  vec2 p = ray.xy * lens / -ray.z;
  float rise = max(p.y + seaDrop(vec3(p.x,0.,0.)) + .11,0.);
  vec3 color = mix(rim,zenith,1.-exp(-rise*1.29));
  float distanceToSun = length(p-sun);
  float radius = .396;
  float outside = max(0.,distanceToSun-radius);
  float corona = exp(-outside*8.4);
  float halo = exp(-outside*1.94);
  vec3 amber = mix(vec3(1.,.38,.064),vec3(1.,.81,.29),blue);
  color = mix(color,amber,day*(.225*halo+.36*corona));
  color += day*vec3(.24,.17,.075)*corona;
  float edge = max(.006,fwidth(distanceToSun));
  float disc = 1.-smoothstep(radius-edge,radius+edge,distanceToSun);
  float core = 1.-smoothstep(.08,radius,distanceToSun);
  vec3 white = mix(vec3(1.,.78,.34),vec3(1.,1.,.79),blue);
  color = mix(color,white+vec3(0.,.055,.14)*core,day*disc);
  if (day<1.) {
    float glitter = stars(p * 2.35,1.06)+stars(p * 4.2+43.,.49)*.56;
    color += (1.-day)*smoothstep(0.,.29,rise)*vec3(.85,.9,1.)*glitter;
  }
  gl_FragColor = vec4(color,1.);
  #include <colorspace_fragment>
  // Attenuate premultiplied display RGB and alpha together, after encoding.
  gl_FragColor *= 1.-peak*(.14*corona+disc*(.46+.34*core));
}`

const waterShader = `
varying vec3 world;
uniform vec2 sun;
uniform vec3 shallows, deep, glint, rim;
uniform sampler2D reflection;
uniform vec2 extent;
uniform float day, clock, lens, peak;

float hash(vec2 p){
  vec3 h = fract(p.xyx * .1031);
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

void main(){
  vec3 toEye = cameraPosition - world;
  vec2 q = world.xz;
  float proximity = lens/toEye.z;
  float sweep = sin(q.x*2.4+.8*clock)+sin(q.x*1.32+q.y+clock);
  vec2 flow = vec2(q.x*2.05, (q.y+.064*sweep)*3.36);
  float waves = noise(flow*.49+vec2(-.29,.59)*clock);
  float crests = noise(flow*1.27-vec2(.53,.72)*clock+waves);
  // Fade the small wavelets out before they get narrower than a pixel.
  float ripple = mix(waves,crests,.5*smoothstep(.17,.68,proximity));
  float foam = smoothstep(.8,.96,ripple);
  vec3 sea=mix(deep,shallows,smoothstep(.06,.83,proximity+.12*ripple));
  sea *= .91 + .19*waves;
  sea += (vec3(.09,.19,.13)*day+vec3(.01,.016,.04))*foam;
  // The reflected column stays under the sun as the eye moves. Fragment
  // positions and the ripples themselves remain attached to the water.
  float dx = abs(-toEye.x * proximity-sun.x + (waves-.5)*.6);
  float light = exp(-dx*dx/(.046+proximity*.296));
  float flakes = smoothstep(.64,.85,ripple);
  sea += glint*(light*(.095+flakes*.49)+.11*foam*foam);
  vec2 lookup = vec2(.5,0.) + vec2(-toEye.x, toEye.y)*proximity/extent;
  lookup += vec2((ripple-.5)*.15,(waves-.51)*.163 + .032*sweep)/extent;
  vec4 reflected = texture2D(reflection,lookup);
  float weight = (.56-.27*foam)*smoothstep(.0,.052,lookup.y)*(1.-smoothstep(.81,1.,lookup.y));
  sea = sea*(1.-weight*reflected.a)+weight*reflected.rgb;
  sea = mix(sea,rim,.7*(1.-smoothstep(.01,.13,proximity)));
  gl_FragColor = vec4(sea,1.);
  #include <colorspace_fragment>
  float sparkle = light*light*smoothstep(.65,.81,ripple)*(1.-weight*reflected.a);
  gl_FragColor *= 1.-peak*.42*sparkle*smoothstep(.07,.25,proximity);
}
`

export function seaside(scene: T.Scene, reflection: T.Texture, extent: T.Vector2) {
  const u = {
    sun: { value: new T.Vector2() },
    reflection: { value: reflection },
    extent: { value: extent },
    lens: { value: seaLens },
    clock: { value: 0 },
    day: { value: 1 },
    peak: { value: 0 },
    blue: { value: 0 },
    rim: { value: new T.Color() },
    zenith: { value: new T.Color() },
    glint: { value: new T.Color() },
    deep: { value: new T.Color() },
    shallows: { value: new T.Color() },
  }
  const dome = mesh(
    scene,
    new T.SphereGeometry(345, 32, 18),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: u,
      vertexShader: `varying vec3 ray;
    void main(){
      ray=position-cameraPosition;
      gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);
    }`,
      fragmentShader: skyShader,
    }),
    0,
    0,
    0,
  )
  dome.renderOrder = -10
  // More vertices near the glass, where breaking crests are visible in profile.
  const sea = new T.PlaneGeometry(2, 2, 90, 72)
  const pos = sea.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const z = 240 * ((1 - pos.getY(i)) * 0.5) ** 2
    pos.setXYZ(i, -pos.getX(i) * (18 + z * 2.8), 0, 1.5 - z)
  }
  mesh(
    scene,
    sea,
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader:
        rollOcean +
        `uniform float clock;
      varying vec3 world;
      void main(){
        world=position;
        world.y+=.017*sin(position.z*2.6+clock*1.4+sin(position.x*1.9))+.01*sin(position.x*3.2+position.z-clock);
        gl_Position=projectionMatrix*viewMatrix*vec4(world - vec3(0., seaDrop(world), 0.),1.);
      }`,
      fragmentShader: waterShader,
    }),
    0,
    0,
    0,
  )
  let last: ReturnType<typeof daylight> | undefined
  return (light: ReturnType<typeof daylight>, p: number, time: number, hdr: boolean) => {
    const { day, phase, height, blue } = light
    u.clock.value = time
    u.peak.value = hdr ? day * day * (0.35 + 0.65 * height) : 0
    u.sun.value.set(
      -1.54 + 0.92 * phase + p * (-0.26 + 2.93 * phase - 0.62 * height),
      0.1 + height * (1.196 + 0.578 * p),
    )
    if (light === last) return
    last = light
    u.day.value = day
    u.blue.value = blue
    const palette = (night: string, dusk: string, noon: string) =>
      new T.Color(night).lerp(new T.Color(dusk).lerp(new T.Color(noon), blue), day)
    u.rim.value.copy(palette('#515996', '#ffd294', '#fff1d9'))
    u.zenith.value.copy(palette('#111846', '#de6f92', '#38b8ed'))
    u.shallows.value.copy(palette('#10234b', '#d57981', '#65d9c6'))
    u.deep.value.copy(palette('#293a6b', '#965d98', '#57b5ce'))
    u.glint.value.copy(palette('#171d39', '#ffb542', '#fffdbc'))
  }
}
