import { browserText } from '../../lib/i18n.ts'
import type { PlayerLibrary, LibraryGame } from '../../lib/designer'
import { artwork } from '../collection/cover-sheet'
import { labels, platforms, type Platform } from '../../lib/types'

export const themes = [
  {
    name: '薄荷海岸',
    ink: '#106b60',
    color: '#35ad93',
    light: '#b7efdd',
    sky: '#dff7cf',
    warm: '#ff9a60',
  },
  {
    name: '蜜桃汽水',
    ink: '#a84943',
    color: '#ef8071',
    light: '#ffc8aa',
    sky: '#fff3d7',
    warm: '#ec765f',
  },
  {
    name: '晴空蓝',
    ink: '#285881',
    color: '#559fd5',
    light: '#b9e4f5',
    sky: '#ebf8ff',
    warm: '#ffab47',
  },
  {
    name: '紫藤花园',
    ink: '#67458e',
    color: '#9e7ccc',
    light: '#d8caf8',
    sky: '#ffebf6',
    warm: '#ee8cb4',
  },
  {
    name: '柠檬布丁',
    ink: '#86501b',
    color: '#e5a337',
    light: '#ffe199',
    sky: '#fffae1',
    warm: '#f18f43',
  },
]
export const sizes = [
  { name: '横版', width: 1200, height: 675 },
  { name: '分享图', width: 1200, height: 630 },
  { name: '高清横版', width: 1920, height: 1080 },
  { name: '方形', width: 1080, height: 1080 },
  { name: '竖版', width: 1080, height: 1440 },
  { name: '手机壁纸', width: 1080, height: 1920 },
]
export type Design = {
  name: string
  tagline: string
  bio: string
  avatar: string
  theme: number
  ids: Record<Platform, string>
  names: Record<Platform, string>
  platformHeading: string
  gamesHeading: string
  footer: string
  games: string[]
  captions: string[]
}

export function defaults(player?: PlayerLibrary, tr = browserText()): Design {
  return {
    name: player?.name ?? '',
    tagline: player?.uid ? '@' + player.uid : '',
    bio: player?.bio ?? '',
    avatar: player?.uid ? '/api/u/' + player.uid + '/avatar' : '',
    theme: 0,
    ids: player?.ids ?? { steam: '', psn: '', switch: '', xbox: '', epic: '' },
    names: { ...labels },
    platformHeading: tr('平台好友 ID'),
    gamesHeading: tr('喜欢的游戏'),
    footer: 'PLAYLOG   /   PLAYER CARD',
    games: [0, 1, 2].map((i) => player?.picks[i] ?? ''),
    captions: ['', '', ''],
  }
}

export const formats = ['PNG', 'JPG', 'WebP']
export function supportedFormats() {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 1
  return cv.toDataURL('image/webp').startsWith('data:image/webp') ? formats : formats.slice(0, 2)
}
export async function saveImage(cv: HTMLCanvasElement, format: string, name: string) {
  const tr = browserText()

  const type = 'image/' + (format === 'JPG' ? 'jpeg' : format.toLowerCase())
  const blob = await new Promise<Blob | null>((resolve) => cv.toBlob(resolve, type, 0.95))
  if (!blob) throw Error()
  const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png'
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name + '-' + cv.width + 'x' + cv.height + '.' + ext
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  return blob.type === type
    ? tr('已生成 ') + cv.width + ' × ' + cv.height + tr(' 的 ') + format + tr(' 图片。')
    : tr('此浏览器不支持所选格式，已改用 PNG 导出。')
}
export function layout(height: number) {
  const wide = height < 1000
  const top = wide ? 250 : height * 0.32
  const end = height - (wide ? 94 : 126)
  const start = top + (wide ? 24 : 44)
  const middle = wide ? start : start + (end - start) * (height < 1400 ? 0.51 : 0.48)
  const avatar = wide ? 156 : height < 1400 ? 200 : 248
  const ax = wide ? 85 : 92
  const ay = wide ? 69 : top - avatar - 36
  return { wide, top, end, start, middle, avatar, ax, ay }
}

type Photo = HTMLImageElement | HTMLCanvasElement
export type Photos = { avatar: Photo | null; paper: HTMLCanvasElement; games: (Photo | null)[] }
export function image(src: string) {
  const tr = browserText()

  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    const timer = window.setTimeout(() => {
      img.src = ''
      reject(Error(tr('图片超时')))
    }, 12500)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      reject(Error(tr('无法读取图片')))
    }
    img.src = src
  })
}

// Keep SVG paper in sync with the site picker, including the exported file.
// CSS gradients used by the grid and dots have no directly drawable image.
export async function wallpaper(type: string) {
  const cv = document.createElement('canvas')
  const node = document.querySelector('.wallpaper')
  const style = node && getComputedStyle(node)
  const sources = Array.from(
    style?.backgroundImage.matchAll(/url\("(data:image\/svg\+xml,[^"]*)"\)/g) ?? [],
    (match) => match[1],
  )
  const size = sources.length ? (type === 'sprinkles' ? 310 : 350) : type === 'grid' ? 24 : 28
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')!
  ctx.fillStyle = '#fff9ec'
  ctx.fillRect(0, 0, size, size)
  if (style) {
    ctx.fillStyle = style.backgroundColor
    ctx.fillRect(0, 0, size, size)
  }
  if (sources.length) {
    const layers = await Promise.all(sources.map((src) => image(src).catch(() => null)))
    for (const layer of layers.reverse()) if (layer) ctx.drawImage(layer, 0, 0, size, size)
  } else if (type === 'grid') {
    ctx.fillStyle = '#c4b89e'
    ctx.fillRect(0, 0, 1, size)
    ctx.fillRect(0, 0, size, 1)
  } else {
    ctx.fillStyle = style?.backgroundImage.match(/rgba?\([^)]+\)/)?.[0] || '#c4b89e'
    for (const [x, y, r] of [
      [14, 14, 1.7],
      [0, 0, 1],
      [0, 14, 1],
      [14, 0, 1],
    ]) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
  return cv
}

// Keep a small cache for reordering. A board of many covers should never
// hold the original full-resolution decoded images in memory.
export function makeArtLoader(uid: string) {
  const cache = new Map<string, Promise<Photo | null>>()
  async function load(game: LibraryGame) {
    const src = game.relay
      ? '/api/designer/cover?player=' +
        encodeURIComponent(uid) +
        '&game=' +
        encodeURIComponent(game.id)
      : game.cover
    const img = src ? await image(src).catch(() => null) : null
    const cv = document.createElement('canvas')
    if (!img) {
      const sheet = await artwork().catch(() => null)
      const tile = sheet?.indices[game.id]
      if (!sheet || tile == null) return null
      cv.width = 64
      cv.height = game.platform === 'steam' ? 32 : 64
      cv.getContext('2d')!.drawImage(
        sheet.image,
        (tile % 32) * 64,
        Math.floor(tile / 32) * 64,
        64,
        cv.height,
        0,
        0,
        64,
        cv.height,
      )
      return cv
    }
    const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight))
    cv.width = Math.max(1, Math.round(img.naturalWidth * scale))
    cv.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const ctx = cv.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, cv.width, cv.height)
    return cv
  }
  return (game?: LibraryGame) => {
    if (!game) return Promise.resolve(null)
    const hit = cache.get(game.id)
    if (hit) return hit
    if (cache.size >= 24) cache.delete(cache.keys().next().value!)
    const pending = load(game).catch(() => null)
    cache.set(game.id, pending)
    return pending
  }
}
export type ArtLoader = ReturnType<typeof makeArtLoader>

export function cover(
  ctx: CanvasRenderingContext2D,
  img: Photo,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width
  const h = img instanceof HTMLImageElement ? img.naturalHeight : img.height
  const factor = Math.max(width / w, height / h)
  const dx = x + (width - w * factor) / 2,
    dy = y + (height - h * factor) / 2
  ctx.drawImage(img, dx, dy, w * factor, h * factor)
  // Steam banners are much wider than the print. Keep titles and faces intact.
  if (img instanceof HTMLCanvasElement && w / h > (width / height) * 1.45) {
    ctx.fillStyle = '#181828a6'
    ctx.fillRect(x, y, width, height)
    const shown = (width * h) / w
    ctx.drawImage(img, x, y + (height - shown) / 2, width, shown)
  }
}

export function titleLines(title: string) {
  const words = title.trim().split(/\s+/)
  if (words.length > 1) {
    const mid = title.length / 2
    let best = 1
    for (let i = 2; i < words.length; i++) {
      if (
        Math.abs(words.slice(0, i).join(' ').length - mid) <
        Math.abs(words.slice(0, best).join(' ').length - mid)
      )
        best = i
    }
    return [words.slice(0, best).join(' '), words.slice(best).join(' ')]
  }
  const chars = Array.from(title)
  const split = Math.ceil(chars.length / 2)
  return [chars.slice(0, split).join(''), chars.slice(split).join('')]
}

function logo(
  ctx: CanvasRenderingContext2D,
  icon: SVGSVGElement,
  x: number,
  y: number,
  size: number,
) {
  const box = icon.viewBox.baseVal
  ctx.save()
  ctx.translate(x - size / 2, y - size / 2)
  ctx.scale(size / box.width, size / box.height)
  ctx.translate(-box.x, -box.y)
  for (const path of icon.querySelectorAll('path')) {
    const d = path.getAttribute('d')
    if (d) ctx.fill(new Path2D(d), 'evenodd')
  }
  ctx.restore()
}

export function paint(
  canvas: HTMLCanvasElement,
  design: Design,
  photos: Photos,
  icons: HTMLElement,
  library: Map<string, LibraryGame>,
) {
  const ctx = canvas.getContext('2d')!
  const w = 1200
  const h = (w * canvas.height) / canvas.width
  const { wide, top, start, middle, end, ax, ay, avatar } = layout(h)
  const theme = themes[design.theme]
  const cream = '#fffdf3',
    brown = '#594331'
  ctx.save()
  ctx.scale(canvas.width / w, canvas.width / w)
  ctx.imageSmoothingQuality = 'high'
  function rect(x: number, y: number, width: number, height: number, r: number, color: string) {
    ctx.beginPath()
    ctx.roundRect(x, y, width, height, r)
    ctx.fillStyle = color
    ctx.fill()
  }
  function dot(x: number, y: number, r: number, color: string) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
  }
  function star(x: number, y: number, r: number, color: string) {
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2,
        b = i % 2 ? r * 0.55 : r
      ctx.lineTo(x + b * Math.cos(a), y + b * Math.sin(a))
    }
    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
  }
  function text(
    str: string,
    x: number,
    y: number,
    max: number,
    size: number,
    color = brown,
    weight = 900,
    align: CanvasTextAlign = 'left',
  ) {
    ctx.font = weight + ' ' + size + 'px Nunito, "Noto Sans SC", sans-serif'
    ctx.textBaseline = 'middle'
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.fillText(str.trim(), x, y, max)
  }
  // Paper grain and stitched frame.
  rect(0, 0, w, h, 0, theme.light)
  for (let i = 0; i < w + 40; i += 44)
    for (let j = 0; j < h + 44; j += 44) dot(i + (j % 88 ? 22 : 0), j, 4, '#ffffff75')
  rect(27, 36, 1146, h - 56, 52, theme.ink + '42')
  rect(27, 25, 1146, h - 56, 52, cream)
  rect(43, 41, 1114, h - 88, 41, 'transparent')
  ctx.strokeStyle = theme.color + '68'
  ctx.setLineDash([7, 9])
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.setLineDash([])
  ctx.save()
  rect(44, 42, 1112, top - 42, 40, cream)
  ctx.clip()
  const tile = ctx.createPattern(photos.paper, 'repeat')
  if (tile) {
    ctx.globalAlpha = photos.paper.width > 100 ? 0.26 : 0.72
    ctx.fillStyle = tile
    ctx.fillRect(44, 42, 1112, top - 42)
  }
  ctx.restore()
  dot(ax + avatar / 2, ay + avatar / 2 + 5, avatar / 2 + 7, theme.ink + '31')
  dot(ax + avatar / 2, ay + avatar / 2, avatar / 2 + 7, cream)
  ctx.save()
  dot(ax + avatar / 2, ay + avatar / 2, avatar / 2, theme.light)
  ctx.clip()
  if (photos.avatar) {
    const img = photos.avatar
    if (
      img instanceof HTMLImageElement &&
      img.naturalWidth > img.naturalHeight &&
      !design.avatar.startsWith('data:')
    ) {
      ctx.drawImage(img, ax + avatar * 0.12, ay + avatar * 0.19, avatar * 0.76, avatar * 0.62)
    } else cover(ctx, img, ax, ay, avatar, avatar)
  } else
    text(
      design.name.slice(0, 1),
      ax + avatar / 2,
      ay + avatar / 2,
      avatar,
      avatar * 0.5,
      theme.ink,
      900,
      'center',
    )
  ctx.restore()
  const mark = avatar * 0.145
  star(ax + avatar * 0.89, ay + avatar * 0.87, mark + 8, cream)
  star(ax + avatar * 0.89, ay + avatar * 0.87, mark, '#ffb628')
  const tx = ax + avatar + (wide ? 36 : 48)
  if (design.tagline.trim()) {
    const fs = wide ? 19 : 26
    ctx.font = '900 ' + fs + 'px Nunito, "Noto Sans SC",sans-serif'
    const tw = Math.min(360, ctx.measureText(design.tagline).width + 42)
    rect(tx, ay, tw, fs + 16, 30, theme.ink)
    text(design.tagline, tx + tw / 2, ay + (fs + 16) / 2, tw - 27, fs, 'white', 900, 'center')
  }
  text(design.name, tx, ay + avatar * 0.5, 1100 - tx, wide ? 56 : 76)
  text(design.bio, tx, ay + avatar * 0.88, 1100 - tx, wide ? 24 : 32, brown, 700)
  const section = (label: string, x: number, y: number) => {
    if (!label.trim()) return
    rect(x, y + 2, wide ? 10 : 14, wide ? 25 : 34, 7, theme.warm)
    text(label, x + (wide ? 22 : 30), y + (wide ? 14 : 20), 400, wide ? 25 : 35, theme.ink)
  }
  const list = platforms.filter((p) => design.ids[p].trim())
  const games = design.games.flatMap((id, index) => {
    const g = library.get(id)
    return g ? [{ ...g, index }] : []
  })
  const inner = 1032
  const idsWidth = wide && games.length ? 430 : inner
  const idsEnd = wide || !games.length ? end : middle - 34
  if (list.length) {
    section(design.platformHeading, 84, start)
    const area = idsEnd - start - (wide ? 40 : 56)
    const rh = Math.min(area / list.length, wide ? 65 : 106)
    const from = start + (wide ? 40 : 56) + (area - rh * list.length) / 2
    list.forEach((p, i) => {
      const y = from + (i + 0.5) * rh
      const fs = Math.min(wide ? 22 : 32, rh * 0.6)
      rect(84, y - rh * 0.43, idsWidth, rh * 0.86, 22, i % 2 ? theme.sky + '9c' : '#f6f1e2')
      ctx.fillStyle = theme.ink
      const icon = icons.querySelector<SVGSVGElement>('[data-platform="' + p + '"] svg')
      if (icon) logo(ctx, icon, wide ? 111 : 130, y, Math.min(rh * 0.6, wide ? 25 : 38))
      text(design.names[p], wide ? 135 : 167, y, wide ? 92 : 150, fs, theme.ink)
      const max = idsWidth - (wide ? 172 : 286)
      text(design.ids[p], 84 + idsWidth - (wide ? 20 : 36), y, max, fs, brown, 800, 'right')
    })
  }
  if (games.length) {
    const x = wide && list.length ? 559 : 84,
      y = list.length ? middle : start
    const span = 1116 - x
    section(design.gamesHeading, x, y)
    const height = end - y - (wide ? 44 : 76)
    const cell = Math.min(span / games.length, height * 0.86)
    const cw = cell * 0.89,
      ch = Math.min(cw * 1.32, height * 0.91)
    const center = y + (wide ? 44 : 76) + height / 2
    games.forEach((game, i) => {
      const cx = x + span / 2 + cell * (i - (games.length - 1) / 2)
      ctx.save()
      ctx.translate(cx, center)
      ctx.rotate([-0.065, 0.043, -0.04][i])
      rect(-cw / 2, -ch / 2 + 6, cw, ch, 18, '#8c724b35')
      rect(-cw / 2, -ch / 2, cw, ch, 18, 'white')
      ctx.strokeStyle = '#eddfc8'
      ctx.lineWidth = 2
      ctx.stroke()
      const iw = cw * 0.89,
        ih = ch * 0.675
      ctx.save()
      ctx.translate(-iw / 2, -ch / 2 + cw * 0.055)
      rect(0, 0, iw, ih, 11, theme.light)
      ctx.clip()
      const photo = photos.games[game.index]
      if (photo) cover(ctx, photo, 0, 0, iw, ih)
      else {
        ctx.fillStyle = theme.ink
        const icon = icons.querySelector<SVGSVGElement>(
          '[data-platform="' + game.platform + '"] svg',
        )
        if (icon) logo(ctx, icon, iw / 2, ih / 2, iw * 0.48)
      }
      ctx.restore()
      rect(-cw * 0.17, -ch / 2 - 6, cw * 0.34, cw * 0.098, 3, theme.light + 'dc')
      const caption = design.captions[game.index].trim() || game.title
      const fs = Math.min(32, cw * 0.124)
      ctx.font = '900 ' + fs + 'px Nunito, "Noto Sans SC",sans-serif'
      if (ctx.measureText(caption).width > iw * 1.24) {
        const [first, second] = titleLines(caption)
        text(first, 0, ch * 0.298, iw, fs * 0.84, brown, 900, 'center')
        text(second, 0, ch * 0.405, iw, fs * 0.84, brown, 900, 'center')
      } else text(caption, 0, ch * 0.356, iw, fs, brown, 900, 'center')
      ctx.restore()
    })
  }
  if (!games.length && !list.length) {
    for (let i = 0; i < 3; i++)
      star(500 + 100 * i, (start + end) / 2, i === 1 ? 44 : 27, theme.color)
  }
  ctx.setLineDash([8, 9])
  ctx.strokeStyle = '#dbcda9'
  ctx.beginPath()
  ctx.moveTo(76, end + 9)
  ctx.lineTo(1124, end + 9)
  ctx.stroke()
  ctx.setLineDash([])
  const fy = (end + h - 38) / 2
  text(design.footer, 87, fy + 3, 580, wide ? 18 : 25, theme.ink)
  for (let i = 0; i < 28; i++) rect(906 + i * 7, fy - 9, 2 + (i % 4), wide ? 22 : 30, 1, theme.ink)
  ctx.restore()
}
