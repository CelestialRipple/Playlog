// Workers support manual redirect handling. A credentialed request must never
// continue to a location supplied by an upstream redirect, including in SDKs.
export async function fetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(input instanceof Request ? input.url : input)
  if (url.protocol !== 'https:' || url.username || url.password) throw Error('Invalid upstream')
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
