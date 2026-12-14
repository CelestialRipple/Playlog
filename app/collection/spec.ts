import type { Game, Progress } from '../../lib/types'

type Edition = Pick<Game, 'device' | 'platform'> & Partial<Pick<Game, 'facts' | 'name' | 'id'>>

export function titleId(game: Edition) {
  const id = game.facts?.['Title ID'] || game.id?.replace(/^switch-Switch( 2)?-/i, '')
  return id && /^[0-9a-f]{16}$/i.test(id) ? id.toUpperCase() : undefined
}

export function formatFor(game: Edition) {
  if (game.platform === 'psn') return 'disc'
  if (game.platform === 'switch') {
    // Backwards-compatible games may be reported on either console. An explicit
    // Switch 2 edition can share the base title's original ID.
    if (/switch\s*2\s*(edition|版|エディション)/i.test(game.name || '')) return 'red'
    const id = titleId(game)
    if (id?.startsWith('0400')) return 'red'
    if (id?.startsWith('0100')) return 'black'
    return /^(?:nintendo )?switch\s*2$/i.test(game.device || '') ? 'red' : 'black'
  }
  return game.platform
}
export type Format = ReturnType<typeof formatFor> | 'film' | 'vinyl'
export const formats = {
  vinyl: { width: 186, height: 186, depth: 4.8, label: '黑胶唱片' },
  film: { width: 138, height: 176, depth: 4.4, label: '电影胶卷' },
  red: { width: 128, height: 180, depth: 16, label: 'Switch 2 卡带' },
  black: { width: 128, height: 180, depth: 16, label: 'Switch 卡带' },
  disc: { width: 186, height: 186, depth: 4, label: '光盘' },
  epic: { width: 144, height: 180, depth: 7, label: 'Epic 收藏卡' },
  xbox: { width: 144, height: 180, depth: 7, label: 'Xbox 收藏卡' },
  steam: { width: 206, height: 136, depth: 7, label: 'Steam 收藏卡' },
}

export function completed(p?: Progress) {
  return !!p?.total && p.total > 0 && p.unlocked === p.total
}

export function faceSize(format: Format, width: number, height: number) {
  const { width: w, height: h } = formats[format]
  if (format === 'film') return Math.min(width / (w + 18), height / (h + 20))
  if (format === 'vinyl') return Math.min(width, height) / (w + 24)
  return Math.min(width / (w + 26), height / (h + 38))
}

export function restingPose(format: Format) {
  if (format === 'vinyl') return { pitch: -0.16, yaw: -0.23, roll: -0.035 }
  if (format === 'film') return { pitch: -0.105, yaw: -0.235, roll: -0.027 }
  const lean = format === 'disc' || format === 'steam' ? -1 : 1
  return { pitch: -0.14, yaw: lean * 0.245, roll: lean * 0.074 }
}

// The store CDNs can return a smaller square print. Preserve signed or
// pre-sized URLs, which can carry their own crop and expiry information.
export function thumbnail(src?: string) {
  if (!src || !URL.canParse(src)) return
  const url = new URL(src)
  if (url.protocol !== 'https:' || url.search || url.hash) return
  if (url.hostname !== 'store-images.s-microsoft.com' && url.hostname !== 'image.api.playstation.com')
    return
  return src + '?w=384&h=384'
}
