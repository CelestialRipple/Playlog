// Only public, build-time fields belong here. Never pass the full server environment to a client.
function url(value: string, root = false) {
  const u = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  if (
    (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) ||
    u.username ||
    u.password ||
    (root && (u.pathname !== '/' || u.search || u.hash))
  )
    throw Error('Use an HTTPS site URL without credentials, or HTTP on localhost.')
  return root ? u.origin : u.href
}
export const siteOrigin = url(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000', true)
export const siteOwner = process.env.NEXT_PUBLIC_ADMIN_USERNAME || 'owner'
if (!/^[a-z][a-z0-9_-]{2,29}$/.test(siteOwner)) throw Error('Invalid NEXT_PUBLIC_ADMIN_USERNAME')
export const ownerName = process.env.NEXT_PUBLIC_PROFILE_NAME || siteOwner
export const sourceUrl = process.env.NEXT_PUBLIC_SOURCE_URL
  ? url(process.env.NEXT_PUBLIC_SOURCE_URL)
  : ''
export const blogUrl = process.env.NEXT_PUBLIC_BLOG_URL ? url(process.env.NEXT_PUBLIC_BLOG_URL) : ''
export const shortcutUrl = process.env.NEXT_PUBLIC_SHORTCUT_URL
  ? url(process.env.NEXT_PUBLIC_SHORTCUT_URL)
  : ''
export const siteTimeZone = process.env.NEXT_PUBLIC_TIME_ZONE || 'Asia/Shanghai'

// Reject invalid zones during the build instead of breaking the first scene render.
new Intl.DateTimeFormat('en', { timeZone: siteTimeZone })
