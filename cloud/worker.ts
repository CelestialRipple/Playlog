import { cacheSeconds } from '../lib/sync-policy.ts'
import { appSnapshot, gameActive, type AppSnapshot } from '../lib/types.ts'
import { Buffer } from 'node:buffer'
import { requestLocale } from '../lib/locale.ts'
import { accountRequest } from './members.ts'
import { viewer } from './account/session.ts'
import { importRequest } from './imports.ts'
import { documentResponse } from './web-analytics.ts'
import { owner, member, privateReply, Problem, db, digest } from './secure.ts'
import { roomWeather } from './weather.ts'
import { avatarResponse } from './avatar.ts'
import { shortcutKeys } from './shortcuts.ts'
import { profile, publicCard } from './gamecard.ts'
import { rememberProgress, queueProgress, drainScan } from './progress.ts'
import { designerData, printCover } from '../lib/designer.ts'
import { pileCovers, pileStrips } from './pile.ts'
import appWorker, { currentApp, type AppEnv } from '../experiments/apple-presence/worker.ts'
import { type Env, within, safeJSON, rows, linksFor } from './runtime.ts'
import { liveTrailer } from '../lib/trailers.ts'
import { opening, getActivity, trailerFeed, type LiveSnapshot } from './catalog.ts'
import { ensureLive, refreshDue, syncProgress } from './catalog-sync.ts'
import { gameStatus, otherStatus, type StatusFeed } from './status.ts'
import { achievements, gameDetails } from '../lib/achievements.ts'
import { info } from '../lib/steam.ts'
import { https } from '../lib/games.ts'
import { firstReel, withPoster } from '../lib/posters.ts'
export { CurrentApp } from '../experiments/apple-presence/worker.ts'

const headers = {
  'X-Robots-Tag': 'noindex',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Type': 'application/json; charset=utf-8',
}
const reply = (body: unknown, status = 200) => new Response(safeJSON(body), { headers, status })
const empty = (status: number) => new Response(null, { headers, status })

type Context = { waitUntil(task: Promise<unknown>): void }
async function readReports(env: AppEnv): Promise<AppSnapshot> {
  const response = await currentApp(env)
  if (!response.ok) throw Error('Status unavailable')
  return response.json()
}
function readOther(feeds: StatusFeed[], env: AppEnv) {
  return otherStatus(feeds, async () => (await readReports(env)).app)
}

const allowed = 'GET, HEAD, OPTIONS'
const publicHeaders = {
  ...headers,
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': allowed,
}
const statusRoutes = new Set(['/api/status', '/api/status/games', '/api/status/other'])
async function statusResponse(req: Request, url: URL, env: AppEnv) {
  if (url.search) return new Response(null, { status: 400, headers: publicHeaders })
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: publicHeaders })
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { ...publicHeaders, Allow: allowed } })
  try {
    const feeds = await ensureLive()
    const send = (body: unknown) =>
      new Response(req.method === 'HEAD' ? null : safeJSON(body), { headers: publicHeaders })
    if (url.pathname === '/api/status/games') return send(gameStatus(feeds))
    const other = await readOther(feeds, env)
    if (url.pathname === '/api/status/other') return send(other)
    return send({ games: gameStatus(feeds), other })
  } catch {
    return new Response(null, { status: 503, headers: publicHeaders })
  }
}
async function api(url: URL, env: AppEnv, canManage: boolean, ctx: Context, live?: LiveSnapshot) {
  if (url.pathname === '/api/opening' && !url.search) return reply(await opening())
  if (url.pathname === '/api/gamecard' && !url.search) return reply(await publicCard(live))
  const params = url.searchParams
  if (url.pathname === '/api/pile') {
    if (!url.search) return reply(await pileStrips())
    const ids = params.getAll('game')
    if (
      !ids.length ||
      ids.length > 6 ||
      ids.length !== params.size ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !id || id.length > 150)
    )
      return empty(400)
    return reply(await pileCovers(ids))
  }
  if (url.pathname === '/api/activity' && !url.search) {
    const data = { ...(await getActivity(live)), canManage }
    const [apps, movies] = await Promise.all([
      readReports(env)
        .then((reports) => appSnapshot(reports, Date.now(), gameActive(data.feeds)))
        .catch(() => ({ appSyncFailed: true })),
      firstReel(data.douban.movies, rows).catch(() => data.douban.movies),
    ])
    data.douban.movies = movies
    return reply({ ...data, ...apps })
  }
  if (url.pathname === '/api/achievements' && params.size === 1) {
    const detail = params.get('detail')
    if (detail && detail.length <= 150) {
      const extra = await gameDetails(detail)
      if (extra) {
        const minutes = extra.minutes
        const timing =
          detail.startsWith('xbox-') && minutes != null && Number.isFinite(minutes) && minutes >= 0
            ? { xbox: { minutes: { [detail]: minutes } } }
            : {}
        ctx.waitUntil(
          rememberProgress(extra.progress ? { [detail]: extra.progress } : {}, timing).catch(
            () => {},
          ),
        )
      }
      return extra ? reply(extra) : empty(404)
    }
    const ids = params.get('ids')?.split(',')
    if (!ids?.length || ids.length > 24 || ids.some((id) => !id || id.length > 150))
      return empty(400)
    const result = await achievements(ids)
    ctx.waitUntil(rememberProgress(result).catch(() => {}))
    return reply(result)
  }
  if (url.pathname === '/api/cover' && params.size === 1) {
    const id = params.get('id') || ''
    if (!/^(steam|douban)-\d{1,16}$/.test(id)) return empty(404)
    const { feeds, douban } = await getActivity()
    if (feeds.some((f) => f.platform === 'steam' && f.history.some((g) => g.id === id)))
      return reply({ cover: https((await info(Number(id.slice(6)))).value?.header_image) })
    const film = douban.movies.find((m) => m.id === id)
    if (film) return reply({ cover: (await withPoster(film, false)).cover })
  }
  return empty(404)
}

function escape(t: string) {
  return t
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
async function widget(uid: string, env: AppEnv, req: Request) {
  const en = requestLocale(req) === 'en'
  const feeds = await ensureLive()
  const status = gameStatus(feeds)
  const app = (await readOther(feeds, env)).app
  const playing = Object.values(status.platforms).find((p) => p.current)?.current
  const message = playing
    ? (en ? 'Playing ' : '正在玩 ') + playing.name
    : app
      ? app.device +
        ' · ' +
        app.name +
        ' · ' +
        Math.max(0, Math.floor((Date.now() - Date.parse(app.at)) / 60000)) +
        (en ? ' min ago' : ' 分钟前')
      : {
          online: en ? 'Online' : '在线',
          playing: en ? 'Playing' : '游戏中',
          away: en ? 'Away' : '暂离',
          offline: en ? 'Offline' : '离线',
          unknown: en ? 'No recent activity' : '暂时没有动态',
        }[status.state]
  safeJSON(message)
  const html =
    '<!doctype html><html lang="' +
    (en ? 'en-US' : 'zh-CN') +
    '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="' +
    cacheSeconds.presence +
    '"><title>Playlog · ' +
    uid +
    '</title><style>body{margin:0;font:600 15px system-ui;color:#684726}a{display:flex;align-items:center;gap:10px;padding:14px 18px;background:#fff9e9;border-radius:30px;box-shadow:0 4px #dfcba5;color:inherit;text-decoration:none}b{color:#167561}span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}i{background:' +
    (playing || app || status.state === 'online' ? '#21af82' : '#a49c8d') +
    ';height:10px;width:10px;border-radius:50%;flex:none}</style><a href="/u/' +
    uid +
    '" target="_blank" rel="noopener noreferrer"><i></i><b>' +
    uid +
    '</b><span>' +
    escape(message) +
    '</span></a></html>'
  return new Response(html, {
    headers: {
      ...headers,
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors https:",
      'Referrer-Policy': 'no-referrer',
    },
  })
}

async function shortcut(req: Request, env: Env, uid: string) {
  const token = req.headers.get('Authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1]
  if (!token || req.method !== 'POST' || new URL(req.url).search) return empty(401)
  const keys = await shortcutKeys(env, uid)
  if (!keys) return empty(401)
  const hash = digest(token)
  const phone = (keys.iPhone ?? keys.shared) === hash
  const mac = (keys.Mac ?? keys.shared) === hash
  if (!phone && !mac) return empty(401)
  const endpoint = new URL('/v1/events', req.url)
  return appWorker.fetch(new Request(endpoint, req), {
    CURRENT: env.CURRENT,
    appOwner: uid,
    appDevice: phone && mac ? undefined : phone ? 'iPhone' : 'Mac',
    WRITE_KEY: token,
  })
}

const worker = {
  async fetch(req: Request, env: Env, ctx: Context) {
    try {
      const url = new URL(req.url)
      const path = url.pathname
      if (path === '/api/account') return await accountRequest(req, env, ctx)
      if (path === '/api/import' && !url.search)
        return await importRequest(req, env, await viewer(env, req))
      if (path === '/v1/events') return await appWorker.fetch(req, env)
      const event = path.match(/^\/v1\/events\/([a-z][a-z0-9_-]{2,29})$/)
      if (event) return await shortcut(req, env, event[1])
      const match = path.match(
        /^\/api\/u\/([a-z][a-z0-9_-]{2,29})\/(status(?:\/games|\/other)?|opening|activity|gamecard|achievements|cover|pile|weather|avatar)$/,
      )
      const embed = path.match(/^\/embed\/([a-z][a-z0-9_-]{2,29})$/)
      if (match) url.pathname = '/api/' + match[2]
      const publicApi = statusRoutes.has(url.pathname)
      if (publicApi && req.method === 'OPTIONS')
        return new Response(null, { status: 204, headers: publicHeaders })
      if (req.method !== 'GET' && req.method !== 'HEAD') return empty(405)
      if (path === '/api/designer' || path === '/api/designer/cover') {
        const me = await viewer(env, req)
        const player = me ?? (await member(env, owner))
        if (!player || (!me && !player.published)) return empty(404)
        const uid = player.id
        const cover = path === '/api/designer/cover'
        const game = url.searchParams.get('game')
        if (
          cover
            ? !game || url.searchParams.size !== 2 || url.searchParams.get('player') !== uid
            : !!url.search
        )
          return empty(404)
        return await within(
          env,
          false,
          async () => {
            const { feeds } = await getActivity()
            if (cover && game) return printCover(feeds, game)
            return reply(designerData(uid, !!me, await profile(), feeds))
          },
          uid,
          await linksFor(env, uid),
        )
      }
      if (
        embed ||
        match ||
        publicApi ||
        /^\/api\/(opening|activity|gamecard|achievements|cover|pile|weather)$/.test(url.pathname)
      ) {
        const uid = match?.[1] || embed?.[1] || owner
        const user = await member(env, uid)
        if (!user) return empty(404)
        // No status integrations while private, even when a viewer has a login cookie.
        if (!user.published && (publicApi || embed)) return empty(404)
        if ((publicApi && user.api !== 'on') || (embed && user.embed !== 'on')) return empty(403)
        const self =
          (!user.published || url.pathname === '/api/activity') &&
          (await viewer(env, req))?.id === uid
        if (!user.published && !self) return empty(404)
        if (url.pathname === '/api/weather') {
          if (url.search) return empty(404)
          if (req.method === 'HEAD') return empty(204)
          return privateReply(await roomWeather(env,uid))
        }
        if (url.pathname === '/api/avatar')
          return await avatarResponse(env, uid, req.method === 'HEAD')
        const scoped = { CURRENT: env.CURRENT, appOwner: uid }
        return await within(
          env,
          publicApi ||
            !!embed ||
            url.pathname === '/api/gamecard' ||
            url.pathname === '/api/activity',
          async () => {
            if (embed) return widget(uid, scoped, req)
            if (publicApi) return statusResponse(req, url, scoped)
            if (url.pathname === '/api/activity' && url.searchParams.has('trailer'))
              return reply((await liveTrailer(url.searchParams, trailerFeed)) ?? {})
            const manual =
              self && url.pathname === '/api/activity' && req.headers.get('X-Playlog') === 'history'
            let live: LiveSnapshot | undefined
            if (!manual && (url.pathname === '/api/activity' || url.pathname === '/api/gamecard')) {
              live = await ensureLive()
              ctx.waitUntil(refreshDue().catch(() => {}))
              ctx.waitUntil(
                syncProgress(queueProgress, () => drainScan(env, { uid })).catch(() => {}),
              )
            }
            return api(url, scoped, self, ctx, live)
          },
          uid,
          await linksFor(env, uid),
        )
      }
      if (path.startsWith('/api/') || path.startsWith('/v1/') || path.startsWith('/embed/'))
        return empty(404)
      if (path === '/gamecard' || path === '/gamecard/') {
        const me = await viewer(env, req)
        return await documentResponse(req, env, '/gamecard', {
          index: true,
          measure: !me || !!me.published,
        })
      }
      if (path === '/') {
        const me = await viewer(env, req)
        if (me?.role === 'admin' && !me.hasPassword)
          return new Response(null, {
            status: 302,
            headers: { Location: '/account#security', 'Cache-Control': 'private, no-store' },
          })
        if (me)
          return new Response(null, {
            status: 302,
            headers: {
              Location: '/u/' + me.id,
              'Cache-Control': 'private, no-store',
            },
          })
      }
      const page = path.match(/^\/u\/([a-z][a-z0-9_-]{2,29})(\/gamecard)?\/?$/)
      const media = path.startsWith('/music/') || path === '/pile.json' || path === '/pile.webp'
      if (path.includes('%') || path.includes('//')) return empty(404)
      const root = path === '/'
      if (page || root || media) {
        const user = await member(env, page?.[1] || owner)
        if (!user || (!user.published && (await viewer(env, req))?.id !== user.id)) {
          if (root)
            return new Response(null, {
              status: 302,
              headers: { Location: '/account', 'Cache-Control': 'private, no-store' },
            })
          if (media) return empty(404)
          return new Response(
            requestLocale(req) === 'en'
              ? 'This profile is private or unavailable.'
              : '此主页未公开或不存在。',
            {
              status: 404,
              headers: {
                'Cache-Control': 'private, no-store',
                'Content-Type': 'text/plain;charset=utf-8',
              },
            },
          )
        }
        if (media) {
          const artwork = path.match(/^\/music\/([a-f0-9]{32})\.webp$/)
          if (artwork) {
            const row = await db(
              env,
              'SELECT k,value,updated FROM shelf WHERE k=?',
              'archive-art-' + artwork[1],
            ).first()
            if (row)
              return new Response(req.method === 'HEAD' ? null : Buffer.from(row.value, 'base64'), {
                headers: {
                  ...headers,
                  'Content-Type': 'image/webp',
                  'Cross-Origin-Resource-Policy': 'same-origin',
                },
              })
          }
          const response = await env.ASSETS.fetch(req)
          const h = new Headers(response.headers)
          h.set('Cache-Control', 'private, no-store')
          return new Response(response.body, { status: response.status, headers: h })
        }
        const asset = root ? '/' : page?.[2] ? '/player-card' : '/player'
        return await documentResponse(req, env, asset, { index: root, measure: !!user.published })
      }
      if (path === '/account' || path === '/account/')
        return await documentResponse(req, env, '/account', { index: false, measure: false })
      if (/^\/player(?:-card)?(?:\.html|\/)?$/.test(path)) return empty(404)
      if (path.startsWith('/lang-en-') || path.startsWith('/u/')) return empty(404)
      return env.ASSETS.fetch(req)
    } catch (e) {
      if (e instanceof Problem) return privateReply({ error: e.message }, e.status)
      return privateReply({ error: '暂时无法完成，请稍后再试。' }, 503)
    }
  },
  async scheduled(event: { cron?: string }, env: Env) {
    if (event.cron === '* * * * *') return drainScan(env)
    await db(
      env,
      'DELETE FROM tickets WHERE k IN (SELECT k FROM tickets WHERE expires<? LIMIT 5000)',
      Date.now(),
    ).run()
  },
}
export default worker
