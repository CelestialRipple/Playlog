import { requestLocale } from '../lib/locale.ts'
import { type AnalyticsSetting, pageCounter } from '../lib/web-analytics.ts'
import type { Env } from './runtime.ts'
import { db, one, Problem, seal, unseal } from './secure.ts'

export async function analyticsSetting(env: Env): Promise<AnalyticsSetting> {
  const row = await one<{ v: string }>(env, "SELECT v FROM site WHERE k='analytics'")
  return row ? unseal<AnalyticsSetting>(env, 'analytics', row.v) : { enabled: false, code: '' }
}

export async function saveAnalytics(env: Env, body: Record<string, unknown>) {
  if (typeof body.enabled !== 'boolean' || typeof body.code !== 'string' || body.code.length > 2048)
    throw new Problem('请检查统计设置。')
  const code = body.code.trim()
  if (code || body.enabled) {
    try {
      pageCounter(code)
    } catch (e) {
      throw new Problem(e instanceof Error ? e.message : '请检查统计代码。')
    }
  }
  if (!code) await db(env, "DELETE FROM site WHERE k='analytics'").run()
  else
    await db(
      env,
      "INSERT OR REPLACE INTO site(k,v) VALUES('analytics',?)",
      seal(env, 'analytics', { enabled: body.enabled, code }),
    ).run()
}

// Keep private pages and the site's default script policy untouched. Only
// the selected statistics origin is allowed as an additional fetch target.
export async function documentResponse(
  req: Request,
  env: Env,
  asset: string,
  opts: { index: boolean; measure: boolean },
) {
  const lang = requestLocale(req)
  const path = lang === 'en' ? '/lang-en-' + (asset === '/' ? 'home' : asset.slice(1)) : asset
  const reply = await env.ASSETS.fetch(new Request(new URL(path, req.url), { method: req.method }))
  const headers = new Headers(reply.headers)
  headers.set('Cache-Control', 'private, no-store')
  if (asset === '/account')
    headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)')
  if (!opts.index) headers.set('X-Robots-Tag', 'noindex, nofollow')
  headers.set('Content-Language', lang === 'en' ? 'en-US' : 'zh-CN')
  headers.append('Vary', 'Cookie, Accept-Language')
  const plain = () => new Response(reply.body, { status: reply.status, headers })
  if (
    !opts.measure ||
    !reply.ok ||
    req.method !== 'GET' ||
    !headers.get('content-type')?.includes('text/html')
  )
    return plain()
  let counter
  try {
    const settings = await analyticsSetting(env)
    if (!settings.enabled) return plain()
    counter = pageCounter(settings.code)
  } catch {
    return plain()
  }
  const csp = headers.get('content-security-policy')
  if (!csp?.includes("connect-src 'self'")) return plain()
  const host = new URL(counter.endpoint).origin
  headers.set(
    'Content-Security-Policy',
    csp.replace("connect-src 'self'", "connect-src 'self' " + host),
  )
  for (const key of ['content-length', 'content-encoding', 'etag', 'last-modified'])
    headers.delete(key)
  const meta =
    '<meta name="playlog-counter" content="' + encodeURIComponent(JSON.stringify(counter)) + '">'
  const html = await reply.text()
  return new Response(html.replace('</head>', meta + '</head>'), { headers })
}
