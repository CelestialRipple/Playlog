// Enabled only by the loopback-bound local start commands.
export function localSettings(headers: Pick<Headers, 'get'>) {
  if (process.env.NEXT_PUBLIC_PLAYLOG_DEMO === '1') return false
  if (process.env.PLAYLOG_LOCAL_SETTINGS !== '1') return false
  const host = headers.get('host') || ''
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host)) return false
  const forwarded = headers.get('x-forwarded-host')
  const ip = headers.get('x-forwarded-for')
  if (forwarded && forwarded !== host) return false
  return !ip || ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip)
}

export function localWrite(headers: Headers) {
  const site = headers.get('sec-fetch-site')
  return (
    localSettings(headers) &&
    headers.get('origin') === 'http://' + headers.get('host') &&
    (!site || site === 'same-origin') &&
    headers.get('x-playlog-settings') === '1' &&
    headers.get('content-type')?.split(';')[0] === 'application/json'
  )
}
