import { siteOwner } from '../lib/site-config.ts'
import { useSyncExternalStore } from 'react'

const subscribe = () => () => {}
// The exported dashboard is also served from /u/<id>. Hash navigation stays within that island.
export function usePath() {
  return useSyncExternalStore(
    subscribe,
    () => location.pathname,
    () => null,
  )
}
export function island(path: string | null) {
  return path?.match(/^\/u\/([a-z][a-z0-9_-]{2,29})(?:\/|$)/)?.[1]
}
export function portrait(uid?: string) {
  return uid && uid !== siteOwner
    ? { className: 'member-portrait', src: '/api/u/' + uid + '/avatar' }
    : {
        className: 'owner-portrait',
        src: hosted ? '/api/u/' + siteOwner + '/avatar' : '/sprout.svg',
      }
}
export function apiPath(endpoint: string) {
  const uid = island(location.pathname)
  return (uid ? '/api/u/' + uid : '/api') + '/' + endpoint
}
export const hosted = process.env.NEXT_PUBLIC_PLAYLOG_PORTAL === '1'
