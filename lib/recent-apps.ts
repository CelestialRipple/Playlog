import 'server-only'
import { appSnapshot } from './types.ts'
import { request } from './http.ts'

export async function recentApp(local: boolean, hideApp = false) {
  const endpoint = process.env.PLAYLOG_APPS_URL?.trim()
  const key = process.env.PLAYLOG_APPS_READ_KEY?.trim()
  if (!endpoint || (!local && process.env.PLAYLOG_SHARE_APPS !== '1')) return {}
  if (!key || key.length < 32) return { appSyncFailed: true }
  try {
    const url = new URL(endpoint)
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/v1/events'
    )
      throw Error('Invalid app endpoint')
    const data = await (await request(url, { Authorization: 'Bearer ' + key }, 3500)).json()
    return appSnapshot(data, Date.now(), hideApp)
  } catch {
    return { appSyncFailed: true }
  }
}
