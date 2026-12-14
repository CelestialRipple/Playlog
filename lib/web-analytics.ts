// Accept common provider snippets as configuration, never as executable HTML.
export type PageCounter = {
  provider: 'Umami' | 'Plausible'
  endpoint: string
  site: string
  domains?: string[]
}
export type AnalyticsSetting = { enabled: boolean; code: string }

function address(input: string) {
  if (!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[\w./-]*)?$/i.test(input) || !URL.canParse(input))
    throw Error('统计服务需要使用 HTTPS 地址，不能携带参数或登录信息。')
  const url = new URL(input)
  if (
    !/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$/.test(url.hostname) ||
    /\.(?:localhost|local|internal|lan)$/.test(url.hostname)
  )
    throw Error('请填写统计服务的公开域名。')
  return url
}

function domain(input: string) {
  if (!/^(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,63}$/i.test(input)) throw Error('统计域名格式不正确。')
  return input.toLowerCase()
}

export function pageCounter(code: string): PageCounter {
  const tag = code.trim().match(/^<script\s+([^<>]+)>\s*<\/script\s*>$/i)
  if (!tag || code.length > 2048) throw Error('请粘贴单个外部统计 script 标签，不能包含内联代码。')
  const attributes = new Map<string, string>()
  const raw = ' ' + tag[1].trim()
  const attr = /\s+([a-z][\w-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/iy
  let pos = 0
  while (pos < raw.length) {
    const match = attr.exec(raw)
    if (!match) throw Error('请保留原标签的引号和属性。')
    pos = attr.lastIndex
    const key = match[1].toLowerCase()
    if (
      ![
        'async',
        'defer',
        'src',
        'data-website-id',
        'data-host-url',
        'data-domains',
        'data-domain',
        'data-api',
        'type',
      ].includes(key) ||
      attributes.has(key)
    )
      throw Error('标签包含重复或暂不支持的属性，请使用基础统计代码。')
    attributes.set(key, match[2] ?? match[3] ?? '')
  }
  const script = address(attributes.get('src') || '')
  const site = attributes.get('data-website-id')
  if (site && !attributes.has('data-domain') && !attributes.has('data-api')) {
    if (!/^[a-z0-9_-]{1,100}$/i.test(site)) throw Error('请检查 Umami 网站 ID。')
    const host = attributes.get('data-host-url')
    const cloud = ['cloud.umami.is', 'analytics.umami.is'].includes(script.hostname)
    const base = host
      ? address(host).href.replace(/\/+$/, '')
      : cloud
        ? 'https://gateway.umami.is'
        : script.origin
    const domains = attributes
      .get('data-domains')
      ?.split(',')
      .map((d) => domain(d.trim()))
    return { provider: 'Umami', site, endpoint: base + '/api/send', domains }
  }
  const name = attributes.get('data-domain')
  if (
    name &&
    !attributes.has('data-website-id') &&
    !attributes.has('data-host-url') &&
    !attributes.has('data-domains')
  ) {
    const api = attributes.get('data-api')
    return {
      provider: 'Plausible',
      site: domain(name),
      endpoint: api ? address(api).href : script.origin + '/api/event',
    }
  }
  throw Error('需要 Umami 的 data-website-id 或 Plausible 的 data-domain。')
}

const tabs: Record<string, string> = {
  home: '总览',
  games: '游戏库',
  movies: '影视库',
  music: '音乐库',
  timeline: '时间线',
  analysis: '游戏分析',
}
export function publicView(path: string, hash: string) {
  const player = /^\/u\/[a-z][a-z0-9_-]{2,29}(?:\/gamecard)?\/?$/.test(path)
  const card = /\/gamecard\/?$/.test(path)
  if (!player && path !== '/' && !/^\/gamecard\/?$/.test(path)) return
  if (card)
    return {
      url: player ? '/player/gamecard' : '/gamecard',
      title: player ? '玩家名片' : '游戏名片与排行',
    }
  const tab = hash.match(/^#(games|movies|music|analysis|timeline)(?:-|$)/)?.[1] || 'home'
  return { url: (player ? '/player' : '/') + (tab === 'home' ? '' : '#' + tab), title: tabs[tab] }
}
