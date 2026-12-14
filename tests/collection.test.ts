import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import {
  completed,
  formatFor,
  formats,
  faceSize,
  restingPose,
  thumbnail,
  type Format,
} from '../app/collection/spec.ts'
import {
  delay,
  sourceFor,
  trajectory,
  vinylDelay,
  vinylDuration,
  vinylPose,
} from '../app/collection/flight.ts'
import { advance, cutAt, filmPose, flightMs } from '../app/collection/splice.ts'
import { focalRow, scrollPose, visibleRows } from '../app/collection/timeline-motion.ts'
import { createPile } from '../app/collection/pile-world.ts'
import { sizeOf, tank, hitTest, type Piece } from '../app/collection/pile-layout.ts'
import { shell } from '../app/collection/models.ts'
import { artwork } from '../app/collection/cover-sheet.ts'
import { coverJobs, loadPileArt } from '../app/collection/pile-art.ts'
import type { Game } from '../lib/types.ts'

test('游戏盒按图片合并请求，限制同源批次，同名借图保留版本号', () => {
  const games: Game[] = Array.from({ length: 7 }, (_, i) => ({
    id: 'psn-' + i,
    platform: 'psn',
    kind: 'game',
    name: 'Title ' + i,
    cover: 'https://image.api.playstation.com/' + i,
  }))
  games.push(
    { ...games[0], id: 'psn-duplicate' },
    { ...games[0], id: 'xbox-1', platform: 'xbox', name: 'Example® II', cover: undefined },
    {
      ...games[0],
      id: 'steam-1',
      platform: 'steam',
      name: 'EXAMPLE II',
      cover: 'https://example.org/game.jpg',
    },
    { ...games[0], id: 'other', name: 'Example III', cover: undefined },
    { ...games[0], id: 'unsafe', name: 'Unsafe', cover: 'https://example.org/img?token=hidden' },
  )
  const { direct, relay } = coverJobs(games, new Set(games.keys()))
  assert.deepEqual(
    relay.map((batch) => batch.length),
    [6, 1],
  )
  assert.deepEqual(relay[0][0].indices, [0, 7])
  assert.deepEqual(
    direct.map((job) => job.indices),
    [[8, 9]],
  )
})

test('游戏盒复用当前快照的贴图，同一游戏在其他玩家页面重新取图，关闭后不绘制', async (t) => {
  const game: Game = { kind: 'game', platform: 'steam', id: 'steam-1', name: 'Example' }
  const calls: string[] = []
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url)
    return Response.json([{ games: [[game.id]], src: 'data:image/webp;base64,AA==' }])
  })
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Image')
  Object.defineProperty(globalThis, 'Image', {
    configurable: true,
    value: class {
      naturalWidth = 2048
      async decode() {}
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Image', original)
    else Reflect.deleteProperty(globalThis, 'Image')
  })
  const painted: number[] = []
  const draw = (i: number) => {
    painted.push(i)
  }
  const first = '/api/u/first/pile'
  const other = '/api/u/other/pile'
  await loadPileArt([game], controller.signal, draw, first)
  await loadPileArt([game], controller.signal, draw, first)
  await loadPileArt([{ ...game }], controller.signal, draw, other)
  const closing = loadPileArt([{ ...game }], controller.signal, draw, other)
  controller.abort()
  await closing
  assert.deepEqual(calls, [first, other, other])
  assert.deepEqual(painted, [0, 0, 0])
})

test('多人版只使用当前玩家的封面，不请求全站缩略图', async (t) => {
  const original = process.env.NEXT_PUBLIC_PLAYLOG_PORTAL
  t.after(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_PLAYLOG_PORTAL
    else process.env.NEXT_PUBLIC_PLAYLOG_PORTAL = original
  })
  process.env.NEXT_PUBLIC_PLAYLOG_PORTAL = '1'
  const network = t.mock.method(globalThis, 'fetch', async () => {
    throw Error('Unexpected request')
  })
  assert.equal(await artwork(), undefined)
  assert.equal(network.mock.callCount(), 0)
})

test('唱片从轴心逐张起飞，旋转一圈并准确落回包括屏外行在内的全部位置', () => {
  assert.equal(vinylDelay(0), 0)
  for (let i = 0; i < 24; i++) {
    const x = 930 - (i % 6) * 180,
      y = -192 - i * 145
    if (i) assert(vinylDelay(i) > vinylDelay(i - 1))
    const pose = (t: number) => vinylPose(x, y, 0.56, t, i)
    const start = pose(0),
      middle = pose(0.5),
      end = pose(1)
    assert.equal(start.x, x)
    assert.equal(start.y, y)
    assert.equal(start.scale, 0.56)
    assert(start.pitch > 45 && middle.pitch < 10)
    assert.equal(end.roll - start.roll, 360)
    assert(start.roll < middle.roll && middle.roll < end.roll)
    assert(middle.z > 100)
    assert.equal(end.scale, 1)
    for (const value of [end.x, end.y, end.z, end.pitch, end.yaw, end.roll])
      assert(Math.abs(value) < 1e-5)
  }
  assert(vinylDelay(23) + vinylDuration < 3000)
})

test('整页胶卷依次送出，每帧从卷轴侧放出发，回到正向的原位置', () => {
  for (let i = 0; i < 24; i++) {
    if (i > 0) {
      assert(cutAt(i) > cutAt(i - 1))
      assert.equal(advance(cutAt(i - 1), i), 0)
    }
    assert.equal(advance(cutAt(i), i), 1)
    const x = 280 - 120 * (i % 6)
    const y = -180 - 215 * Math.floor(i / 6)
    const start = filmPose(x, y, 0.25, 0)
    assert.equal(start.x, x)
    assert.equal(start.y, y)
    assert.equal(start.scale, 0.25)
    assert.equal(start.roll, -90)
    const air = filmPose(x, y, 0.25, 0.5)
    assert(air.z > 100 && Math.abs(air.yaw) > 0.9)
    const end = filmPose(x, y, 0.25, 1)
    assert.equal(end.scale, 1)
    for (const value of [end.x, end.y, end.z, end.pitch, end.yaw, end.roll])
      assert(Math.abs(value) < 1e-5)
  }
  assert(cutAt(23) + flightMs < 3000)
})

test('时间线连续覆盖首尾、跨年跳转和反向滚动，渲染数量只取决于视窗', () => {
  const total = 1237
  for (const [step, screen] of [
    [124.8, 844],
    [177.25, 844],
    [194, 1500],
  ]) {
    for (const index of [0, 3, 19, 24, 36, 801, 1236, 1061, 5, 0]) {
      const top = screen * 0.48 - (index + 0.5) * step
      const { start, end } = visibleRows(total, top, total * step, screen)
      assert(start >= 0 && end <= total)
      assert(start <= Math.max(0, Math.floor(-top / step)))
      assert(end >= Math.min(total, Math.ceil((screen - top) / step)))
      const first = Math.max(0, Math.floor(-top / step))
      const after = Math.min(total, Math.ceil((screen - top) / step))
      assert(first - start <= 1)
      assert(end - after <= 1)
      const focused = focalRow(total, top, step, screen, 500, 500)
      assert(Math.abs(focused - index) < 0.001)
    }
  }
})

test('时间线测量前不加载资源，首屏和远距离跳转只保留相邻一行', () => {
  assert.deepEqual(visibleRows(0, 0, 0, 844), { start: 0, end: 0 })
  assert.deepEqual(visibleRows(5000, 200, 0, 844), { start: 0, end: 0 })
  assert.deepEqual(visibleRows(5000, 200, 800000, 840), { start: 0, end: 5 })
  assert.deepEqual(visibleRows(5000, -640000, 800000, 800), { start: 3999, end: 4006 })
  assert.deepEqual(visibleRows(5000, -799200, 800000, 800), { start: 4994, end: 5000 })
})

test('滚动到中央时模型最大并朝前，两端可聚焦，反向滑动时旋转可逆', () => {
  assert.deepEqual(scrollPose(0), { focus: 1, turn: 0 })
  assert.equal(scrollPose(-0.55).turn, -scrollPose(0.55).turn)
  assert.equal(scrollPose(-0.55).focus, scrollPose(0.55).focus)
  assert(scrollPose(0.25).focus > scrollPose(0.55).focus)
  assert.deepEqual(scrollPose(100), { focus: 0, turn: 1 })
  assert.equal(focalRow(101, 180, 150, 940, 0, 15000), 0)
  assert.equal(focalRow(101, -14400, 150, 940, 14800, 0), 100)
})

test('按游戏平台和设备选择外壳，Steam 和 Xbox 保留各自版式', () => {
  assert.equal(formatFor({ platform: 'switch', device: 'Switch 2' }), 'red')
  assert.equal(formatFor({ platform: 'switch', device: 'Switch' }), 'black')
  assert.equal(formatFor({ platform: 'psn', device: 'PS4' }), 'disc')
  assert.equal(formatFor({ platform: 'psn', device: 'PS5' }), 'disc')
  assert.equal(formatFor({ platform: 'xbox', device: 'PC' }), 'xbox')
  assert.equal(formatFor({ platform: 'steam' }), 'steam')
})

test('黑胶正反面均有凸起的纸标和外缘，中心孔贯通', () => {
  const model = shell('vinyl', new T.MeshPhongMaterial())
  for (const side of [-1, 1]) {
    const ray = new T.Raycaster(new T.Vector3(0, 0, side * 300), new T.Vector3(0, 0, -side))
    ray.ray.origin.x = 2
    assert.equal(ray.intersectObject(model).length, 0)
    const height = (radius: number) => {
      ray.ray.origin.x = radius
      return ray.intersectObject(model)[0].point.z * side
    }
    assert(height(20) > height(65))
    assert(height(91) > height(65))
  }
  model.geometry.dispose()
  model.material.dispose()
})

test('每个模型只有一个批次，光盘和唱片中心空心，正反两面在列表与详情中均完整可见', () => {
  const material = new T.MeshPhongMaterial({ vertexColors: true })
  for (const format of Object.keys(formats) as Format[]) {
    const model = shell(format, material)
    const { geometry } = model
    assert.equal(model.material, material)
    assert.equal(geometry.groups.length, 0)
    assert(geometry.attributes.position.count / 3 < 4000)
    if (format === 'disc' || format === 'vinyl') {
      const ray = new T.Raycaster(new T.Vector3(0, 0, 300), new T.Vector3(0, 0, -1))
      assert.equal(ray.intersectObject(model).length, 0)
      ray.ray.origin.x = 45
      assert(ray.intersectObject(model).length > 0)
    }
    const { pitch, yaw, roll } = restingPose(format)
    for (const back of [false, true]) {
      model.rotation.set(pitch, yaw + (back ? Math.PI : 0), roll, 'ZXY')
      const { min, max } = new T.Box3().setFromObject(model, true)
      for (const [w, h] of [
        [130, 122],
        [252, 195],
        [260, 210],
      ]) {
        const k = faceSize(format, w, h)
        assert(Math.max(-min.x, max.x) * k < w / 2, format)
        assert(Math.max(-min.y - 3, max.y + 3) * k < h / 2, format)
      }
    }
    geometry.dispose()
  }
  material.dispose()
})
test('仅按实际解锁数显示全成就金边，不按显示时四舍五入的百分比', () => {
  assert(completed({ unlocked: 32, total: 32 }))
  assert(!completed({ unlocked: 0, total: 0 }))
  assert(!completed({ unlocked: 999, total: 1000, percent: 100 }))
  assert(!completed(undefined))
})
test('仅为支持缩放且无参数的商店图片请求缩略图', () => {
  for (const host of ['image.api.playstation.com', 'store-images.s-microsoft.com']) {
    const url = 'https://' + host + '/cover.png'
    assert.equal(thumbnail(url), url + '?w=384&h=384')
    assert.equal(thumbnail(url + '?t=5'), undefined)
    assert.equal(thumbnail(url.replace(host, host + '.test')), undefined)
  }
  for (const path of [
    undefined,
    '',
    '/cover.webp',
    'https://shared.akamai.steamstatic.com/header.jpg',
  ]) {
    assert.equal(thumbnail(path), undefined)
  }
})

test('向下兼容按游戏版本选择卡带，明确的二代版本优先于初代 Title ID', () => {
  const game = {
    platform: 'switch' as const,
    device: 'Switch 2',
    facts: { 'Title ID': '01006a800016e000' },
  }
  assert.equal(formatFor(game), 'black')
  assert.equal(formatFor({ ...game, name: 'Brotato - Nintendo Switch 2 Edition' }), 'red')
  assert.equal(formatFor({ ...game, facts: { 'Title ID': '0400c3f00006e000' } }), 'red')
  assert.equal(
    formatFor({ ...game, facts: undefined, id: 'switch-Switch-01006a800016e000' }),
    'black',
  )
  assert.equal(formatFor({ platform: 'epic' }), 'epic')
})

test('两代卡带保留完整侧边与四个圆角，标签槽、槽顶和插入标记都有真实深度', () => {
  const material = new T.MeshBasicMaterial()
  for (const format of ['red', 'black'] as const) {
    const mesh = shell(format, material)
    const z = (x: number, y: number) =>
      new T.Raycaster(new T.Vector3(x, y, 200), new T.Vector3(0, 0, -1)).intersectObject(mesh)[0]
        ?.point.z
    for (const x of [-1, 1]) {
      assert.equal(z(x * 61, 45), 8)
      for (const y of [-1, 1]) {
        assert.equal(z(x * 62, y * 88), undefined)
        assert.equal(z(x * 59, y * 80), 8)
      }
    }
    assert(z(0, 65) < z(60, 65))
    assert(z(0, 78) < z(40, 78))
    assert(z(0, -76) < z(17, -76))
    mesh.geometry.dispose()
  }
  material.dispose()
})

test('胶片两侧齿孔通透，正中实心，封面和详情均无顶部卷轴', () => {
  const material = new T.MeshBasicMaterial()
  const model = shell('film', material)
  const bounds = new T.Box3().setFromObject(model, true)
  const { height, depth } = formats.film
  assert(bounds.max.y <= height / 2)
  assert(Math.abs(bounds.max.z - depth / 2) < 0.001)
  for (const side of [-1, 1]) {
    const ray = new T.Raycaster(new T.Vector3(0, 0, side * 300), new T.Vector3(0, 0, -side))
    assert(ray.intersectObject(model).length > 0)
    for (const x of [-61, 61]) {
      ray.ray.origin.x = x
      for (let y = 11 - height / 2; y < height / 2; y += 14) {
        ray.ray.origin.y = y
        assert.equal(ray.intersectObject(model).length, 0)
        ray.ray.origin.y += 7
        assert(ray.intersectObject(model).length > 0)
      }
    }
  }
  model.geometry.dispose()
  material.dispose()
})

test('混合收藏按实体类型从对应设备出发，两代卡带共用掌机卡槽', () => {
  for (const platform of ['steam', 'switch', 'psn', 'xbox', 'epic'] as const) {
    const format = formatFor({ platform })
    assert.equal(sourceFor(format), platform)
  }
  assert.equal(sourceFor('red'), 'switch')
  assert.equal(sourceFor('film'), undefined)
})

test('弹出方向与实体一致，逐项错峰，最终落点与网格重合', () => {
  const port = { x: 295, y: 210 }
  const cell = { x: 65, y: 600 }
  for (const platform of ['switch', 'psn', 'steam', 'xbox', 'epic'] as const) {
    const path = (t: number) => trajectory(platform, port, cell, 0, t)
    assert.equal(path(0).x, port.x)
    assert.equal(path(0).y, port.y)
    assert.equal(path(1).x, cell.x)
    assert.equal(path(1).y, cell.y)
    assert(Math.abs(path(1).scale - 1) < 0.001)
    assert(Math.abs(path(1).yaw) < 0.001)
    assert(Math.abs(path(1).roll) < 0.001)
  }
  const chip = trajectory('switch', port, cell, 0, 0.1)
  assert(chip.y < port.y && Math.abs(chip.x - port.x) < 1)
  const disc = trajectory('psn', port, cell, 0, 0.1)
  assert(disc.x < port.x && Math.abs(disc.yaw) > 1)
  assert.equal(delay(0), 0)
  for (let i = 1; i < 24; i++) assert(delay(i) > delay(i - 1))
  assert(delay(23) < 1500)
})

test('游戏盒按实物比例建模，数字卡的长边为光盘直径的一半', () => {
  assert.deepEqual(sizeOf('disc'), { w: 120, h: 120, d: 1.2 })
  for (const type of ['black', 'red'] as const)
    assert.deepEqual(sizeOf(type), { w: 21, h: 31, d: 3 })
  for (const type of ['steam', 'epic', 'xbox'] as const) {
    const { w, h } = sizeOf(type)
    assert.equal(Math.max(w, h), 60)
  }
})

test('游戏盒点选优先触及前层，光盘中心孔透出后面的游戏', () => {
  const pile: Piece[] = ['red', 'disc']
  const points = new Float32Array([100, 100, 0, 100, 100, 0])
  assert.equal(hitTest(pile, points, 109, 100, 0), 1)
  assert.equal(hitTest(pile, points, 100, 100, 0), 0)
  assert.equal(hitTest(pile, points, 140, 140, 0), 1)
  assert.equal(hitTest(pile, points, 155, 155, 0), -1)
})

test('减少动态效果时整库可见并休眠，手动摇晃后重新运动', () => {
  const pieces: Piece[] = [
    ...Array(203).fill('disc'),
    ...Array(118).fill('red'),
    ...Array(197).fill('steam'),
    ...Array(160).fill('xbox'),
    ...Array(9).fill('epic'),
  ]
  for (const aspect of [0.54, 1.8]) {
    const { width, height } = tank(pieces, aspect, true)
    const pile = createPile(pieces, aspect, true)
    const points = pile.positions()
    assert.equal(points.length, 687 * 3)
    assert(pile.idle())
    for (let i = 0; i < pieces.length; i++) {
      const { w, h } = sizeOf(pieces[i])
      assert(points[3 * i] >= w / 2 - 0.001 && points[3 * i] <= width - w / 2 + 0.001)
      assert(points[3 * i + 1] >= h / 2 - 0.001 && points[3 * i + 1] <= height - h / 2 + 0.001)
    }
    pile.input({ type: 'shake', direction: 1 })
    pile.input({ type: 'tick', steps: 4 })
    assert(!pile.idle())
    assert.notDeepEqual(pile.positions(), points)
  }
})

test('整批落下、拖动、松手后保留每个物件，静止时停止计算', () => {
  const pieces: Piece[] = Array.from(
    { length: 90 },
    (_, i) => (['red', 'black', 'steam', 'disc', 'xbox', 'epic'] as const)[i % 6],
  )
  const pile = createPile(pieces, 0.66)
  const { width, height } = tank(pieces, 0.66)
  pile.input({ type: 'tick', steps: 12 })
  assert(pile.positions().length > 0 && pile.positions().length < pieces.length * 3)
  pile.input({ type: 'tick', steps: 600 })
  assert(pile.idle())
  const points = pile.positions()
  assert.equal(points.length, pieces.length * 3)
  for (let i = 0; i < pieces.length; i++) {
    assert(points[i * 3] > 0 && points[i * 3] < width)
    assert(points[i * 3 + 1] > 0 && points[i * 3 + 1] < height)
    assert(Number.isFinite(points[i * 3 + 2]))
  }
  pile.input({ type: 'pull', index: 0, x: width / 2, y: height / 3 })
  pile.input({ type: 'tick', steps: 16 })
  assert(!pile.idle())
  pile.input({ type: 'pull', index: -1, x: 0, y: 0 })
  pile.input({ type: 'tick', steps: 400 })
  assert(pile.idle())
  assert.equal(pile.positions().length, points.length)
})
