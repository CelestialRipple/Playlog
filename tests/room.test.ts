import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Euler, PerspectiveCamera, Vector3 } from 'three'
import {
  equipment,
  arrangement,
  cameraView,
  portraitWidth,
  eyeLine,
  screenGaze,
  coastalView,
  coastDepth,
  setSeaView,
} from '../app/room/arrangement.ts'
import { entrance, pickup } from '../app/room/entrance.ts'
import { daylight, roomPoster } from '../app/room/daylight.ts'
import { plankHeight } from '../app/room/curve.ts'
import { greeting, greetingSeconds } from '../app/room/greeting.ts'
import { tiltReader } from '../app/room/tilt.ts'
import { roomState, appAge, islandState } from '../app/room/state.ts'
import {
  appLifetime,
  appSnapshot,
  gameActive,
  type AppEvent,
  type Game,
  type Feed,
} from '../lib/types.ts'

const now = Date.parse('2026-12-12T08:00:00Z')
const phone: AppEvent = { device: 'iPhone', app: '音乐', at: new Date(now).toISOString() }
const saved: Game = {
  kind: 'game',
  id: 'psn-game',
  platform: 'psn',
  device: 'PS5',
  name: '海岛',
  cover: '/cover.webp',
}
const feed: Feed = {
  platform: 'psn',
  configured: true,
  failed: false,
  stale: false,
  presence: { state: 'offline' },
  history: [
    { ...saved, id: 'media', software: true },
    { ...saved, id: 'new', unplayed: true },
    { ...saved, id: 'older', device: 'PS4' },
    saved,
  ],
}
const playing: Feed = {
  ...feed,
  presence: { state: 'playing', current: { ...saved, cover: undefined } },
}
test('状态岛优先显示在线设备，区分同步失败、离开与全部离线', () => {
  const other: Feed = { ...feed, platform: 'steam', presence: { state: 'online' } }
  const away: Feed = { ...feed, platform: 'switch', presence: { state: 'away' } }
  const state = islandState([other, away, playing, feed], phone, now)
  assert.deepEqual(state.summary, [other, playing])
  assert.equal(state.app, undefined)
  assert.deepEqual(islandState([away], phone, now).summary, [])
  assert.deepEqual(islandState([away], phone, now).app, phone)
  assert.deepEqual(islandState([away], undefined, now).summary, [away])
  assert.equal(roomState([away], phone, now).mode, 'iPhone')
  assert.equal(roomState([away], undefined, now).mode, 'switch')
  const Mac = new Date(now - appLifetime + 1).toISOString()
  const reports = { app: phone, appTimes: { Mac, iPhone: phone.at } }
  assert.deepEqual(appSnapshot(reports, now, gameActive([other])), { appTimes: reports.appTimes })
  assert.deepEqual(appSnapshot(reports, now + 1, gameActive([playing])), {
    appTimes: { iPhone: phone.at },
  })
  assert.deepEqual(appSnapshot(reports, now + appLifetime), {})
  assert.equal(islandState([feed], undefined, now).offline, true)
  assert.equal(islandState([{ ...feed, failed: true }], undefined, now).offline, false)
  assert.equal(islandState([], undefined, now).offline, false)
  assert.deepEqual(islandState([{ ...playing, platform: 'epic' }], phone, now).summary, [])
})

test('状态岛只保留最近一次有效上报，过期后不把手机和电脑算作在线', () => {
  for (const device of ['Mac', 'iPhone'] as const) {
    const report = { ...phone, device }
    assert.deepEqual(islandState([feed], report, now).app, report)
    assert.equal(islandState([feed], report, now + appLifetime).app, undefined)
    assert.deepEqual(islandState([feed], report, now).summary, [])
  }
})

test('离线只展示玩过的 PS5 游戏，不误报为实时', () => {
  const state = roomState([feed], undefined, now)
  assert.equal(state.game?.id, saved.id)
  assert.equal(state.live, false)
  assert.equal(roomState([{ ...playing, failed: true }], undefined, now).live, false)
  assert.equal(roomState([], undefined, now).game, undefined)
})
test('在玩游戏优先于设备在线和快捷指令，封面从历史补全', () => {
  const other: Feed = { ...feed, platform: 'xbox', presence: { state: 'online' }, history: [] }
  const live = roomState([other, playing], phone, now)
  assert.equal(roomState([{ ...playing, stale: true }], undefined, now).live, true)
  assert.equal(live.mode, 'psn')
  assert.equal(live.game?.cover, saved.cover)
  assert.equal(live.live, true)
  assert.equal(live.app, undefined)
  assert.equal(roomState([other], phone, now).mode, 'xbox')
})
test('快捷指令按时失效，预览不会写入真实状态', () => {
  assert.deepEqual(roomState([feed], phone, now).app, phone)
  assert.equal(roomState([feed], phone, now + appLifetime).mode, 'psn')
  const preview = roomState([playing], phone, now, 'Mac')
  assert.equal(preview.mode, 'Mac')
  assert.equal(preview.game, undefined)
  assert.equal(preview.app, undefined)
  assert.equal(preview.live, false)
  assert.equal(roomState([playing], phone, now).mode, 'psn')
})

test('Steam 实况优先沿用游戏库里同一条目的中文名', () => {
  const title: Game = { ...saved, platform: 'steam', id: 'steam-1', name: '海岛' }
  const steam: Feed = {
    ...feed,
    platform: 'steam',
    history: [title],
    presence: { state: 'playing', current: { ...title, name: 'Island' } },
  }
  assert.equal(roomState([steam], undefined, now).game?.name, '海岛')
})

test('各场景的主机和手持设备分别切换，Steam 和 Xbox 共用手柄', () => {
  assert.deepEqual(equipment.steam, { console: 'steam', held: 'xbox' })
  assert.deepEqual(equipment.xbox, { console: 'xbox', held: 'xbox' })
  assert.equal(equipment.psn.held, 'dualsense')
  assert.equal(equipment.switch.held, 'joycon')
  for (const mode of ['iPhone', 'Mac'] as const) {
    assert.deepEqual(equipment[mode], { console: null, held: mode })
  }
})
test('横屏到竖屏的过渡中，沙发与电视向内斜放且彼此可见', () => {
  for (const aspect of [0.42, 0.6, 0.83, 1, 1.26, 1.53, 1.9, 2.6]) {
    const { tv, sofa, portrait } = arrangement(aspect)
    const x = sofa.x - tv.x,
      z = sofa.z - tv.z
    assert(x < 0 && z > 0)
    const projection = (yaw: number) => (x * Math.sin(yaw) + z * Math.cos(yaw)) / Math.hypot(x, z)
    assert(projection(tv.yaw) > 0.62)
    assert(projection(sofa.yaw) < -0.64)
    assert(portrait >= 0 && portrait <= 1)
  }
})

test('竖屏沙发与电视沿中心连线正对，手机恢复近景大小', () => {
  for (const aspect of [0.42, 0.56, 0.62, 0.72, 0.85, 1]) {
    const { tv, sofa } = arrangement(aspect)
    const axis = Math.atan2(sofa.x - tv.x, sofa.z - tv.z)
    assert(Math.abs(tv.yaw - axis) < 1e-6)
    assert(Math.abs(sofa.yaw - axis - Math.PI) < 1e-6)
  }
  const { portrait, tv, sofa } = arrangement(390 / 740)
  const { zoom } = cameraView(portrait, true, 0, 0)
  const width = portraitWidth / zoom
  assert(Math.abs(sofa.scale / width - 0.88 / 6.455) < 1e-6)
  assert(Math.abs(tv.scale / width - 0.839 / 6.455) < 1e-6)
})

test('手机默认视角降低，左右转动仍可看到电视两侧，桌面镜头保持原高度', () => {
  const { portrait, tv } = arrangement(390 / 740)
  const angle = (cameraView(portrait, true, 0, 0).pitch * 180) / Math.PI
  assert(angle > 24 && angle < 27)
  assert.equal(cameraView(0, false, 0, 0).pitch, 0.373)
  for (const x of [-1, -0.5, 0, 0.5, 1]) {
    const { yaw, zoom, pitch } = cameraView(portrait, true, x, -1)
    assert(Math.abs(yaw) >= Math.abs(x) * 0.33)
    assert(pitch > 0.35)
    for (const edge of [-1.9, 1.9]) {
      const pos =
        tv.x * Math.cos(yaw) - tv.z * Math.sin(yaw) + edge * tv.scale * Math.cos(tv.yaw - yaw)
      assert(Math.abs(pos) * zoom < portraitWidth / 2)
    }
  }
})

test('游戏时从眼睛朝向电视中心，低于眼高的屏幕不会让角色仰头', () => {
  for (const aspect of [0.42, 0.56, 0.85, 1, 1.6]) {
    const { sofa, tv, portrait } = arrangement(aspect)
    const center = new Vector3(0, 2.306, 0.129)
      .multiplyScalar(tv.scale)
      .applyEuler(new Euler(0, tv.yaw, 0))
      .add(new Vector3(tv.x, 0, tv.z))
    const head = new Vector3(sofa.x, (1.037 + 1.54) * sofa.scale, sofa.z)
    const target = center.sub(head).divideScalar(sofa.scale)
    const { pitch, yaw, glance } = screenGaze(target, portrait)
    assert(pitch > 0 && pitch < 0.16)
    if (portrait === 1) {
      assert.equal(glance, 0)
      assert(Math.abs(yaw - sofa.yaw) < 1e-6)
    }

    // Transform the target back into face space and check it against the pupils.
    const eye = new Vector3(0, eyeLine.y, eyeLine.z)
    const ray = new Vector3(Math.sin(glance), 0, Math.cos(glance))
    const inFace = target.applyEuler(new Euler(-pitch, -yaw, 0, 'XYZ')).sub(eye)
    assert(inFace.dot(ray) > 0)
    assert(inFace.cross(ray).length() < 0.02)
  }
})

test('手机和 Mac 上报各自使用对应设备，电视保留来源和相对时间', () => {
  for (const device of ['Mac', 'iPhone'] as const) {
    const event = { ...phone, device, app: device === 'Mac' ? 'Safari' : '微信' }
    const state = roomState([feed], event, now)
    assert.equal(state.mode, device)
    assert.equal(equipment[state.mode].held, device)
    assert.equal(state.game, undefined)
    assert.deepEqual(state.app, event)
    assert.equal(appAge(event.at, now - 1000), '刚刚')
    assert.equal(appAge(event.at, now + 59999), '刚刚')
    assert.equal(appAge(event.at, now + 3 * 60000), '3 分钟前')
    assert.equal(roomState([feed], event, now + appLifetime).app, undefined)
    assert.equal(roomState([feed], event, now, device === 'Mac' ? 'iPhone' : 'Mac').app, undefined)
  }
})
test('体感按初始姿态校准，忽略空值、限制视角并在关闭后复位', () => {
  const read = tiltReader()
  const start = { beta: 45, gamma: 12, alpha: null }
  assert.equal(read({ ...start, gamma: null }, 0), undefined)
  assert.equal(read({ ...start, beta: NaN }, 0), undefined)
  assert.deepEqual(read(start, 0), { x: 0, y: 0 })
  const lean = read({ ...start, gamma: 22 }, 0)!
  assert(lean.x > 0.4 && lean.x < 0.6 && Math.abs(lean.y) < 0.01)
  assert.equal(read({ ...start, gamma: -35 }, 0)?.x, -1)
  read(null, 0)
  assert.deepEqual(read({ ...start, gamma: -35 }, 0), { x: 0, y: 0 })
})
test('横屏重置基准并交换方向，接近直立时跨越北向不会跳变', () => {
  const read = tiltReader()
  const upright = { beta: 89, gamma: 0, alpha: 359 }
  read(upright, 0)
  const point = read({ ...upright, alpha: 1 }, 0)!
  assert(Math.abs(point.x) < 0.12 && Math.abs(point.y) < 0.01)
  const flat = { beta: 0, gamma: 0, alpha: null }
  for (const angle of [90, 270]) {
    assert.deepEqual(read(flat, angle), { x: 0, y: 0 })
    const side = read({ ...flat, beta: 25 }, angle)!
    assert.equal(side.x, angle === 90 ? 1 : -1)
    assert(Math.abs(side.y) < 0.01)
  }
})

test('初次同步前保持空手，不显示静态目录里的 PS5；手动预览可以先行', () => {
  const idle = roomState([feed], undefined, now, undefined, true)
  assert.equal(idle.mode, null)
  assert.equal(idle.game, undefined)
  assert.equal(roomState([feed], undefined, now, 'switch', true).mode, 'switch')
  assert.equal(roomState([feed], phone, now, undefined, false).mode, 'iPhone')
  assert.equal(appAge(phone.at, now + 3600000), '1 小时前')
  assert.equal(appAge(phone.at, now + appLifetime - 1), '5 小时前')
})
test('先掏口袋，再放大设备，柜上主机错峰回弹，刷新同一状态不重播', () => {
  const scene = entrance()
  assert.deepEqual(scene.advance(60), { mode: null, progress: 0 })
  scene.select('steam', false)
  const pocket = pickup(scene.advance(0.35).progress)
  assert.equal(pocket.gear, 0)
  const start = pickup(scene.advance(0.16).progress)
  assert(start.gear > 0 && start.gear < 1)
  assert.equal(start.console, 0)
  assert(pickup(0.66).gear > 1)
  assert(pickup(0.8).console > 1)
  const settled = pickup(scene.advance(1).progress)
  assert.equal(settled.gear, 1)
  assert.equal(settled.console, 1)
  scene.select('steam', false)
  assert.equal(scene.advance(0).progress, 1)
  scene.select('psn', false)
  assert.equal(scene.advance(0.12).mode, 'steam')
  scene.select('Mac', false)
  assert.equal(scene.advance(0.32).mode, 'Mac')
  scene.select('switch', true)
  assert.deepEqual(scene.advance(0), { mode: 'switch', progress: 1 })
})

test('按北京时间变化日照，静态首帧和设备预览都选用对应的日夜版本', () => {
  const sample = (hour: number) => daylight(Date.UTC(2026, 11, 13, hour - 8))
  assert.equal(sample(1).day, 0)
  assert.equal(sample(12).day, 1)
  assert.equal(sample(12).height, 1)
  assert(sample(8).height < sample(12).height)
  assert(sample(16).phase > sample(8).phase)
  assert(sample(6).day > 0 && sample(6).day < 1)
  assert(sample(23).night)
  assert.equal(roomPoster(null, false, false), '/lounge.webp')
  assert.equal(roomPoster('iPhone', true, true), '/lounge-phone-tall-night.webp')
  assert.equal(roomPoster('Mac', false, true), '/lounge-mac-night.webp')
})
test('室内中心保留平面，窗边向两端平缓下弯', () => {
  for (const x of [-4.4, -2, 0, 2, 4.4]) {
    for (const z of [-2.95, 0, 3.8]) assert(plankHeight(x, z) === 0)
    assert(plankHeight(x, -4.32) === plankHeight(-x, -4.32))
  }
  assert(plankHeight(4, -4.32) < plankHeight(2, -4.32))
  assert(plankHeight(5, 0) < plankHeight(4, 0))
  assert(plankHeight(0, 5) < plankHeight(0, 4))
})

test('点击后挥手两次，随后手臂收回', () => {
  const peaks = [0.56, 0.8, 1.03, 1.26, 1.52].map((t) => Math.sign(greeting(t).swing))
  assert.deepEqual(peaks, [-1, 1, -1, 1, -1])
  assert.equal(greeting(1.9).wave, 0)
})

test('打招呼时双脚轻摆，结束后不改变原来的坐姿', () => {
  for (const t of [0, 0.4, 1.82, greetingSeconds]) assert.equal(Math.abs(greeting(t).footSwing), 0)
  assert(greeting(0.8).footSwing * greeting(1.1).footSwing < 0)
  for (let frame = 0; frame < greetingSeconds * 60; frame++) {
    const { footSwing, step } = greeting(frame / 60)
    assert(Math.abs(footSwing) <= 0.068 * step)
  }
})

test('转头时肩膀和髋部依次跟随，挥手结束才收腿，最后回正', () => {
  const glance = greeting(0.22)
  assert(glance.turn > glance.shoulders && glance.shoulders > glance.hips)
  assert(glance.wave === 0 && glance.step === 0)
  assert.equal(greeting(0.99).step, 1)
  assert(greeting(1.52).step > 0)
  const back = greeting(1.96)
  assert(back.turn < back.shoulders && back.shoulders < back.hips)
  for (const t of [0, greetingSeconds, greetingSeconds + 1]) {
    const { shoulders, hips, step } = greeting(t)
    assert(shoulders === 0 && hips === 0 && step === 0)
  }
})

test('打招呼先看镜头再笑，动作结束后完全回到原姿势', () => {
  for (const t of [0, greetingSeconds]) {
    const { wave, dip, swing } = greeting(t)
    assert(wave === 0 && dip === 0 && swing === 0)
  }
  assert(greeting(0.32).dip > 0.98)
  assert.equal(greeting(0.82).wave, 1)
  assert(greeting(0.82).swing * greeting(1.03).swing < 0)
  assert.equal(greeting(0).turn, 0)
  assert.equal(greeting(0.46).joy, 0)
  assert(greeting(0.46).turn > 0.99)
  assert(greeting(0.7).hop > 0.8)
  assert.equal(greeting(0.94).joy, 1)
  assert.equal(greeting(1.82).joy, 0)
  assert.equal(greeting(greetingSeconds).turn, 0)
  assert(Math.abs(greeting(greetingSeconds).hop) < 1e-8)
})

test('转动时窗外近景比远岛移动得多，天际线稳定，倒影对齐船身', () => {
  for (const [p, width, height] of [
    [0, 10.51, 6.57],
    [1, portraitWidth, portraitWidth * (1620 / 720)],
  ]) {
    const project = (direction: number) => {
      const { yaw, pitch } = cameraView(p, true, direction, direction)
      const view = coastalView(p, yaw, pitch)
      const eye = new PerspectiveCamera(),
        mirror = new PerspectiveCamera()
      setSeaView(eye, width, height, view)
      setSeaView(mirror, width, 2.32, view, true)
      eye.updateMatrixWorld()
      mirror.updateMatrixWorld()
      const point = (depth: number) => new Vector3(0, 0, -depth).project(eye)
      const boat = point(coastDepth.boat)
      const reflection = new Vector3(0, 0, -coastDepth.boat).project(mirror)
      assert(Math.abs(boat.x - reflection.x) < 1e-6)
      assert(
        Math.abs(view.horizon - (boat.y * height) / 2 - ((1 + reflection.y) * 2.32) / 2) < 1e-6,
      )
      return {
        palm: point(coastDepth.palm),
        boat,
        island: point(coastDepth.island),
        horizon: point(1e9),
      }
    }
    const left = project(-1),
      right = project(1)
    for (const axis of ['x', 'y'] as const) {
      const span = (key: keyof typeof left) => right[key][axis] - left[key][axis]
      assert(span('palm') > span('boat') && span('boat') > span('island'))
      assert(span('island') > 0)
      assert(Math.abs(span('horizon')) < 1e-7)
    }
  }
})
