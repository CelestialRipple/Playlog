import { protect } from './runtime.ts'

const bearerOrigins = new Set([
  'https://m.np.playstation.com',
  'https://web.np.playstation.com',
  'https://us-prof.np.community.playstation.net',
  'https://dms.api.playstation.com',
  'https://app-api.znej.nintendo.com',
])
const keyOrigins = {
  'x-webapi-key': 'https://api.steampowered.com',
  'x-authorization': 'https://api.xbl.io',
  'x-api-key': 'https://api.egdata.app',
}
function checkDestination(url: URL, headers: Headers, method: string) {
  const reject = () => {
    throw Error('Untrusted credential destination')
  }
  const sony = url.origin === 'https://ca.account.sony.com'
  const cookie = headers.get('cookie')
  if (cookie != null) {
    if (
      !sony ||
      url.pathname !== '/api/authz/v3/oauth/authorize' ||
      !/^npsso=[a-zA-Z0-9._~+/=-]{64}$/.test(cookie)
    )
      reject()
    protect(cookie.slice(6))
  }
  for (const [key, origin] of Object.entries(keyOrigins)) {
    if (!headers.has(key)) continue
    if (url.origin !== origin) reject()
    protect(headers.get(key)!)
  }
  const authorization = headers.get('authorization')
  if (authorization != null) {
    if (authorization.startsWith('Bearer ') && bearerOrigins.has(url.origin))
      protect(authorization.slice(7))
    else if (
      !sony ||
      url.pathname !== '/api/authz/v3/oauth/token' ||
      !authorization.startsWith('Basic ')
    )
      reject()
  }
  if (
    method === 'POST' &&
    !sony &&
    url.origin !== 'https://accounts.nintendo.com' &&
    !bearerOrigins.has(url.origin) &&
    url.origin !== 'https://api.xbl.io'
  )
    reject()
}

// Workers support manual redirect handling. A credentialed request must never
// continue to a location supplied by an upstream redirect, including in SDKs.
export async function fetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Invalid upstream')
  const req = input instanceof Request ? input : undefined
  checkDestination(
    url,
    new Headers(init?.headers ?? req?.headers),
    (init?.method || req?.method || 'GET').toUpperCase(),
  )
  const res = await globalThis.fetch(input, { ...init, redirect: 'manual' })
  if (res.status >= 300 && res.status < 400) {
    // psn-api reads the authorization code from Location. Never follow the redirect.
    if (
      init?.redirect === 'manual' &&
      url.origin === 'https://ca.account.sony.com' &&
      url.pathname === '/api/authz/v3/oauth/authorize'
    )
      return res
    await res.body?.cancel()
    throw Error('Upstream redirect refused')
  }
  // The PSN SDK discards HTTP status when parsing trophy pages.
  if (
    !res.ok &&
    url.hostname.endsWith('.playstation.com') &&
    url.pathname.endsWith('/trophyTitles')
  ) {
    await res.body?.cancel()
    throw Object.assign(new Error('Trophy request failed'), { status: res.status })
  }
  return res
}
