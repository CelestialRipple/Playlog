import type { Format } from './spec'
import { printFilm } from './film'
import { printVinyl } from './vinyl'
import { formats } from './spec'
type Ink = CanvasRenderingContext2D

export interface Print {
  format: Format
  name: string
  artist?: string
  serial: string
  device: string
  icon: (ctx: Ink, x: number, y: number, size: number, color: string) => void
  gold: boolean
  image: HTMLImageElement | null
  tile?: number
}

// Reuse the platform marks already shipped by the site, without remote fonts.
export function platformMark(svg: SVGSVGElement | null): Print['icon'] {
  const paths = Array.from(
    svg?.querySelectorAll('path') ?? [],
    (p) => new Path2D(p.getAttribute('d') || ''),
  )
  const view = svg?.viewBox.baseVal
  return (ctx, x, y, size, color) => {
    if (!view?.width) return
    const k = size / Math.max(view.width, view.height)
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    ctx.translate(-view.x - view.width / 2, -view.y - view.height / 2)
    ctx.fillStyle = color
    for (const path of paths) ctx.fill(path)
    ctx.restore()
  }
}

function rect(c: Ink, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath()
  if (r && c.roundRect) c.roundRect(x, y, w, h, r)
  else c.rect(x, y, w, h)
}
function type(c: Ink, label: string, x: number, y: number, size: number, color: string, width: number) {
  c.font = '800 ' + size + 'px Arial, sans-serif'
  c.fillStyle = color
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(label, x, y, width)
}
function art(c: Ink, print: Print, x: number, y: number, w: number, h: number) {
  const img = print.image
  if (!img?.complete || !img.naturalWidth) {
    const sky = c.createLinearGradient(x, y, x + w, y + h)
    sky.addColorStop(0, '#467b8b')
    sky.addColorStop(1, '#132b46')
    c.fillStyle = sky
    c.fillRect(x, y, w, h)
    print.icon(c, x + w / 2, y + h * 0.39, Math.min(h, w) * 0.34, '#f3f9ef')
    type(c, print.name, x + w / 2, y + h * 0.76, 10, '#fff', w * 0.88)
    return
  }
  if (print.tile != null) {
    const x0 = (print.tile % 32) * 64
    const y0 = Math.floor(print.tile / 32) * 64
    c.drawImage(img, x0, y0, 64, print.format === 'steam' ? 32 : 64, x, y, w, h)
    return
  }
  // Preserve the whole square icon (logos often touch the top or bottom).
  // Give only the outer margins the extra width of the cartridge sticker.
  if (
    (print.format === 'red' || print.format === 'black') &&
    img.naturalWidth === img.naturalHeight
  ) {
    const n = img.naturalWidth
    const edge = (w - h * 0.75) / 2
    c.drawImage(img, 0, 0, n * 0.15, n, x, y, edge + 0.3, h)
    c.drawImage(img, n * 0.85, 0, n * 0.15, n, x + w - edge - 0.3, y, edge + 0.3, h)
    c.drawImage(img, n * 0.15, 0, n * 0.7, n, x + edge, y, w - edge * 2, h)
    return
  }
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight)
  const sw = w / k,
    sh = h / k
  c.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h)
}
function gloss(c: Ink, width: number, height: number, yaw: number, pitch: number) {
  const shift = width * (yaw * 0.78 + pitch * 0.3)
  const g = c.createLinearGradient(
    -width * 0.75 + shift,
    -height * 0.24,
    width * 0.75 + shift,
    height * 0.24,
  )
  g.addColorStop(0, '#ffffff08')
  g.addColorStop(0.28, '#ffffff10')
  g.addColorStop(0.4, '#fff6de4a')
  g.addColorStop(0.49, '#ffffff0f')
  g.addColorStop(0.72, '#ffffff00')
  g.addColorStop(1, '#08214f32')
  c.fillStyle = g
  c.fillRect(-width / 2, -height / 2, width, height)
}

function cartridge(c: Ink, p: Print, back: boolean, yaw: number, pitch: number) {
  const red = p.format === 'red'
  if (back) {
    const shade = red ? '#7c1818' : '#05070e'
    rect(c, -44, -65, 88, 25, 12)
    c.lineWidth = 1.85
    c.strokeStyle = shade
    c.stroke()
    type(c, 'Nintendo', 0, -51, 16, shade, 75)
    type(c, p.serial, 0, -24, 8, '#faf6e497', 105)
    return
  }
  c.save()
  rect(c, -54, -75, 108, 139, 6.4)
  c.clip()
  c.fillStyle = '#e8170e'
  c.fillRect(-54, -75, 108, 139)
  if (red) {
    // Switch 2 uses a compact, centred vertical lockup.
    p.icon(c, -6.6, -60.8, 11.7, '#fff')
    type(c, '2', 6.6, -60, 16.5, '#fff', 11)
    type(c, 'N I N T E N D O', 0, -51.5, 3.1, '#fff', 23)
    type(c, 'SWITCH', 0, -46.7, 5.4, '#fff', 23)
  } else {
    p.icon(c, -34, -59, 16, '#fff')
    type(c, 'N I N T E N D O', 10, -63.4, 7.2, '#fff', 61)
    type(c, 'SWITCH', 10, -55, 12, '#fff', 62)
  }
  const top = red ? -39 : -43
  art(c, p, -54, top, 108, 46 - top)
  c.fillStyle = '#211c1c'
  c.fillRect(-54, 45, 108, 20)
  c.fillStyle = '#fdfbf6'
  c.font = '600 7.6px Menlo, monospace'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(p.serial, 0, 53, 96)
  gloss(c, 128, 180, yaw, pitch)
  c.restore()
  rect(c, -54, -75, 108, 139, 6.4)
  c.lineWidth = 0.8
  c.strokeStyle = '#20080055'
  c.stroke()
}

function foil(c: Ink, yaw: number, pitch: number, gold: boolean) {
  if (!c.createConicGradient) return '#dbe8f6'
  const g = c.createConicGradient(-0.6 + yaw * 1.43 + pitch * 0.78, 0, 0)
  const hues = gold
    ? ['#ad6417', '#ffe07c', '#fffbe0', '#fdc242', '#c78029', '#ffeaa0', '#ad6417']
    : ['#7985a0', '#91ebe9', '#edfffe', '#b7c1ff', '#edb0df', '#ffefad', '#d7fff7', '#7985a0']
  for (let n = 0; n < 2; n++)
    hues.forEach((color, i) => g.addColorStop((n + i / (hues.length - 1)) / 2, color))
  return g
}
function disc(c: Ink, p: Print, back: boolean, yaw: number, pitch: number) {
  function ring(outer: number, inner: number) {
    c.beginPath()
    c.arc(0, 0, outer, 0, 2 * Math.PI)
    c.arc(0, 0, inner, 0, 2 * Math.PI, true)
  }
  const sheen = foil(c, yaw, pitch, p.gold)
  ring(92, 12)
  c.fillStyle = sheen
  c.fill('evenodd')
  ring(20, 12)
  c.fillStyle = '#eaf3fe98'
  c.fill('evenodd')
  for (const radius of [12.5, 16.4, 19.6, 21.4, 88.4, 91.4]) {
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.strokeStyle = '#16254375'
    c.lineWidth = radius === 19.6 ? 1.7 : 0.62
    c.stroke()
  }
  if (back) {
    ring(88, 22)
    c.fillStyle = '#ecf2fc70'
    c.fill('evenodd')
    for (let r = 24; r < 89; r += 2.2) {
      c.beginPath()
      c.arc(0, 0, r, 0, 2 * Math.PI)
      c.lineWidth = 0.46
      c.strokeStyle = '#485c8035'
      c.stroke()
    }
    return
  }
  c.save()
  ring(87.7, 21.5)
  c.clip('evenodd')
  art(c, p, -88, -81, 176, 176)
  const ps4 = p.device === 'PS4'
  c.fillStyle = ps4 ? '#0057ad' : '#fafafa'
  c.fillRect(-90, -92, 180, 35)
  c.fillStyle = ps4 ? '#46cdff' : '#246dcc'
  c.fillRect(-90, -57, 180, 1.6)
  const ink = ps4 ? 'white' : '#111923'
  p.icon(c, -22, -68, 19, ink)
  type(c, p.device || 'PSN', 10, -67, 16, ink, 38)
  c.fillStyle = '#141824bb'
  c.fillRect(-70, 64, 140, 28)
  type(c, p.serial, 0, 71, 6, 'white', 80)
  type(c, 'BLU-RAY DISC', 0, 78, 4.8, 'white', 52)
  gloss(c, 186, 186, yaw, pitch)
  c.restore()
}

function card(c: Ink, p: Print, back: boolean, yaw: number, pitch: number) {
  const xbox = p.format === 'xbox'
  const epic = p.format === 'epic'
  const portrait = xbox || epic
  const { width: w, height: h } = formats[p.format]
  const name = epic ? 'EPIC' : xbox ? 'XBOX' : 'STEAM'
  const sheen = foil(c, yaw, pitch, p.gold)
  c.save()
  rect(c, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 6.5)
  c.clip()
  c.fillStyle = sheen
  c.fillRect(-w / 2, -h / 2, w, h)
  rect(c, -w / 2 + 4, -h / 2 + 4, w - 8, h - 8, 5)
  c.clip()
  const base = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
  base.addColorStop(0, epic ? '#454857' : xbox ? '#27a943' : '#235b83')
  base.addColorStop(1, epic ? '#0f1017' : xbox ? '#025339' : '#0d1833')
  c.fillStyle = base
  c.fillRect(-w / 2, -h / 2, w, h)
  if (back) {
    c.strokeStyle = '#ffffff24'
    c.lineWidth = 0.86
    for (let r = 31; r < 142; r += 6) {
      c.beginPath()
      c.arc(0, -6, r, 0, Math.PI * 2)
      c.stroke()
    }
    p.icon(c, 0, -6, 50, '#fffeee')
    type(c, name, 0, 34, 11, '#fffffa', 78)
    type(c, epic ? 'EPIC GAMES STORE' : p.serial, 0, h / 2 - 11, 5.8, '#e2ebee', 92)
  } else {
    const y = portrait ? -62 : -56,
      height = portrait ? 128 : 89
    c.save()
    rect(c, -w / 2 + 8, y, w - 16, height, 4)
    c.clip()
    art(c, p, -w / 2 + 8, y, w - 16, height)
    c.restore()
    c.strokeStyle = '#ffffff82'
    c.lineWidth = 0.7
    rect(c, -w / 2 + 8, y, w - 16, height, 4)
    c.stroke()
    const labelY = portrait ? -74 : 49
    const labelX = portrait ? -20 : -81
    p.icon(c, labelX, labelY, 15, '#fff')
    type(c, name, labelX + 26, labelY + 1, 10, '#fff', 32)
    type(
      c,
      epic ? 'EPIC GAMES STORE' : p.serial,
      portrait ? 0 : 43,
      portrait ? 76 : labelY + 1,
      7,
      '#d4f8ff',
      91,
    )
    if (portrait) {
      for (const x of [-51, 51]) {
        c.fillStyle = sheen
        c.fillRect(x - 8, 75, 16, 1.8)
      }
    }
  }
  gloss(c, w, h, yaw, pitch)
  c.restore()
}

export function printFace(c: Ink, p: Print, back: boolean, yaw: number, pitch: number) {
  if (p.format === 'film') printFilm(c, p, yaw, pitch)
  else if (p.format === 'vinyl') printVinyl(c, p, back, yaw, pitch)
  else if (p.format === 'disc') disc(c, p, back, yaw, pitch)
  else if (p.format === 'black' || p.format === 'red') cartridge(c, p, back, yaw, pitch)
  else card(c, p, back, yaw, pitch)
}
