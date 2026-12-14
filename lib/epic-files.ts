import type { Game } from './types.ts'
export function epicArtwork(value?: string) {
  if (typeof value !== 'string' || !URL.canParse(value)) return
  const url = new URL(value)
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    (!/^cdn\d*\.epicgames\.com$/.test(url.hostname) &&
      !['cdn.egdata.app', 'cdn.unrealengine.com', 'media-cdn.epicgames.com'].includes(url.hostname))
  )
    return
  return url.origin + url.pathname
}

type Entry = {
  id: string
  namespace: string
  title: string
  developer?: string
  mainGameItem?: { id?: string }
  categories: { path: string }[]
  keyImages: { type: string; url: string }[]
  releaseInfo?: { platform: string[] }[]
}

// Some localized titles are all question marks in the launcher's ASCII
// cache. Use the public cover's filename to recover those titles.
const titles = [
  [
    'dragon-age-inquisition-game-of-the-year-edition',
    'Dragon Age: Inquisition – Game of the Year Edition',
  ],
  ['eastern-exorcist', 'Eastern Exorcist'],
  ['ghostrunner2', 'Ghostrunner 2'],
  ['ogu-and-the-secret-forest', 'Ogu and the Secret Forest'],
  ['hogwartslegacy', 'Hogwarts Legacy'],
  ['monument-valley', 'Monument Valley'],
  ['brotato', 'Brotato'],
  ['darkwood', 'Darkwood'],
]
function label(text: string) {
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.length > 180 ||
    /[\p{Cc}@/\\]|https?:|egk_live_|bearer\s/iu.test(text)
  )
    throw Error('Epic 目录文字不符合公开字段格式')
  return text.trim()
}

function title(row: Entry) {
  const raw = label(row.title)
  if (raw.includes('??')) {
    const hint = row.keyImages
      .map((image) => epicArtwork(image.url)?.split('/').pop()?.toLowerCase())
      .join(' ')
    const found = titles.find(([part]) => hint.includes(part))
    if (found) return found[1]
    throw Error('Epic 目录有无法恢复的游戏名称，请先核对')
  }
  return raw
    .replace(/Director\?s/g, "Director's")
    .replace(/^\?|\?(?=\s|:|$)/g, '')
    .trim()
}

export function launcherGames(
  rows: Entry[],
  options?: { matched: Set<string>; index: string; skipped: number },
) {
  if (!Array.isArray(rows)) throw Error('Epic 目录格式异常')
  const byId = new Map<string, Game>()
  // Keep separately launchable editions. Only the base game can inherit
  // sandbox-level progress, so a secondary edition gets its own item ID.
  const variants = /\b(?:Enhanced Edition|Redux)$/i
  const candidates = rows.filter((row) => {
    const categories = row.categories.map((c) => c.path)
    return (
      categories.includes('games') &&
      !row.mainGameItem?.id &&
      !categories.some((v) => /^(?:addons|dlc|digitalextras|audience|software)(?:\/|$)/.test(v)) &&
      !/\b(?:public test(?:ing)?|test server|open beta)\b/i.test(row.title)
    )
  })
  candidates.sort((a, b) => Number(variants.test(a.title)) - Number(variants.test(b.title)))
  const seen = new Set<string>()
  for (const row of candidates) {
    if (!/^[a-f\d]{32}$/i.test(row.id) || !/^[\w-]{1,100}$/.test(row.namespace))
      throw Error('Epic 目录游戏编号异常')
    if (seen.has(row.id)) continue
    seen.add(row.id)
    const key = 'epic-' + row.namespace
    const id = byId.has(key) ? key + '-' + row.id : key
    const image = (type: string) => {
      const url = epicArtwork(row.keyImages.find((x) => x.type === type)?.url)
      return url && !url.endsWith('/undefined') ? url : undefined
    }
    const systems = new Set(row.releaseInfo?.flatMap((entry) => entry.platform))
    const supported = [
      systems.has('Windows') || systems.has('Win32') ? 'Windows' : '',
      systems.has('Mac') ? 'macOS' : '',
      systems.has('Android') ? 'Android' : '',
    ].filter(Boolean)
    let name, developer
    try {
      name = title(row)
      if (row.developer && !row.developer.includes('?')) developer = label(row.developer)
      if (!name) throw Error('缺少名称')
    } catch (e) {
      if (!options) throw e
      options.skipped++
      continue
    }
    if (options?.index.includes(row.id)) options.matched.add(id)
    byId.set(id, {
      kind: 'game',
      platform: 'epic',
      id,
      name,
      source: 'Epic Games Launcher',
      cover: image('DieselGameBoxTall') || image('DieselStoreFrontTall') || image('Thumbnail'),
      banner: image('DieselGameBox') || image('DieselStoreFrontWide'),
      facts: {
        'Sandbox ID': row.namespace,
        ...(developer ? { 开发商: developer } : {}),
        ...(supported.length ? { 支持平台: supported.join(' / ') } : {}),
        记录来源: 'Epic 启动器本地目录',
      },
    })
  }
  if (!byId.size) throw Error('本机没有可同步的 Epic 游戏')
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
}

// The machine-wide catalog can include other accounts. Only the local
// offline index is tied to the chosen account. Keep this check on device.
export function readEpicFiles(bytes: Uint8Array, encoded: string) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const index = new TextDecoder('latin1').decode(bytes)
  const account = index.slice(8, 40).toLowerCase()
  if (
    bytes.length < 53 ||
    view.getUint32(0, true) !== 3 ||
    view.getUint32(4, true) !== 33 ||
    !/^[a-f0-9]{32}$/.test(account)
  )
    throw Error('无法识别 Epic 离线索引，请重新打开启动器的游戏库后再试。')
  let rows: Entry[]
  try {
    const decoded = atob(encoded.trim())
    const binary = new Uint8Array(decoded.length)
    for (let i = 0; i < binary.length; i++) binary[i] = decoded.charCodeAt(i)
    rows = JSON.parse(new TextDecoder().decode(binary))
    if (
      !Array.isArray(rows) ||
      rows.length > 30000 ||
      rows.some((r) => !/^[a-f\d]{32}$/i.test(r.id))
    )
      throw Error()
  } catch {
    throw Error('无法识别 Epic 目录，请选择 catcache.bin。')
  }
  const count = rows.filter((row) => index.includes(row.id)).length
  if (!count || count !== view.getUint32(49, true))
    throw Error('Epic 离线索引与目录不匹配，请选择同一次更新的两个文件。')
  const options = { matched: new Set<string>(), index, skipped: 0 }
  const games = launcherGames(rows, options)
  return { account, games, matched: options.matched, skipped: options.skipped }
}

// Never trust a browser-supplied Game object or store its arbitrary fields.
export function catalogGame(row: Game): Game {
  const sandbox = row.facts?.['Sandbox ID']
  if (typeof sandbox !== 'string' || !/^[\w-]{1,100}$/.test(sandbox) || typeof row.id !== 'string')
    throw Error()
  const key = 'epic-' + sandbox
  if (
    row.id !== key &&
    (!row.id.startsWith(key + '-') || !/^[a-f\d]{32}$/i.test(row.id.slice(key.length + 1)))
  )
    throw Error()
  const platforms = row.facts?.支持平台
  const systems = ['Windows', 'macOS', 'Android'].filter(
    (p) => typeof platforms === 'string' && platforms.split(' / ').includes(p),
  )
  const developer = row.facts?.开发商
  const image = (v?: string) =>
    typeof v === 'string' && v.length <= 1000 ? epicArtwork(v) : undefined
  return {
    kind: 'game',
    platform: 'epic',
    id: row.id,
    name: label(row.name),
    source: 'Epic Games Launcher',
    cover: image(row.cover),
    banner: image(row.banner),
    facts: {
      'Sandbox ID': sandbox,
      ...(developer ? { 开发商: label(developer) } : {}),
      ...(systems.length ? { 支持平台: systems.join(' / ') } : {}),
      记录来源: 'Epic 启动器本地目录',
    },
  }
}
