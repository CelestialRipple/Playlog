import { siteOwner } from '../../lib/site-config.ts'
import { appLifetime, visibleApp, type AppEvent } from '../../lib/types.ts'

export interface AppEnv {
  appOwner?: string
  appDevice?: AppEvent['device']
  CURRENT: {
    idFromName(name: string): unknown
    get(id: unknown): { fetch(url: string, init?: RequestInit): Promise<Response> }
  }
  WRITE_KEY?: string
  READ_KEY?: string
}

// Only the most recent observation lives in RAM. No storage bindings or alarms.
export class CurrentApp {
  private latest = new Map<string, AppEvent>()
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  async fetch(request: Request) {
    const { pathname: uid, searchParams } = new URL(request.url)
    if (request.method === 'DELETE') {
      const device = searchParams.get('device')
      if (device && this.latest.get(uid)?.device !== device) return respond(204)
      this.latest.delete(uid)
      clearTimeout(this.timers.get(uid))
      this.timers.delete(uid)
      return respond(204)
    }
    if (request.method === 'POST') {
      const event = visibleApp(await request.json(), Date.now())
      if (!event) return respond(400)
      const last = this.latest.get(uid)
      if (!last || Date.parse(event.at) >= Date.parse(last.at)) {
        this.latest.set(uid, event)
        clearTimeout(this.timers.get(uid))
        this.timers.set(
          uid,
          setTimeout(
            () => {
              this.latest.delete(uid)
              this.timers.delete(uid)
            },
            Math.max(0, Date.parse(event.at) + appLifetime - Date.now()),
          ),
        )
      }
      return respond(204)
    }
    return Response.json(
      { app: visibleApp(this.latest.get(uid), Date.now()) },
      { headers: { 'Cache-Control': 'private, no-store' } },
    )
  }
}

export function currentApp(env: AppEnv, event?: AppEvent | null) {
  const stub = env.CURRENT.get(env.CURRENT.idFromName('current'))
  return stub.fetch(
    'https://current.internal/' +
      (env.appOwner || siteOwner) +
      (event === null && env.appDevice ? '?device=' + env.appDevice : ''),
    event === null
      ? { method: 'DELETE' }
      : event
        ? { method: 'POST', body: JSON.stringify(event) }
        : {},
  )
}

function respond(status: number) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
}
// Shortcuts and proxies do not always provide Content-Length.
async function readJSON(req: Request) {
  const stream = req.body?.getReader()
  if (!stream) return null
  const bytes = new Uint8Array(2048)
  let offset = 0
  while (true) {
    const chunk = await stream.read()
    if (chunk.done) break
    if (offset + chunk.value.length > bytes.length) {
      await stream.cancel()
      return undefined
    }
    bytes.set(chunk.value, offset)
    offset += chunk.value.length
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0, offset))) as unknown
}

const worker = {
  async fetch(req: Request, env: AppEnv): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname !== '/v1/events' || url.search) return respond(404)
    if (req.method !== 'POST' && req.method !== 'GET') return respond(405)
    const key = req.method === 'POST' ? env.WRITE_KEY : env.READ_KEY
    if (
      !key ||
      key.length < 32 ||
      env.WRITE_KEY === env.READ_KEY ||
      req.headers.get('Authorization') !== 'Bearer ' + key
    )
      return respond(401)
    if (req.method === 'GET') return currentApp(env)
    if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
      return respond(415)
    const input = await readJSON(req).catch(() => null)
    if (input === undefined) return respond(413)
    if (
      !input ||
      typeof input !== 'object' ||
      Object.keys(input).length !== 3 ||
      !('device' in input) ||
      (input.device !== 'iPhone' && input.device !== 'Mac') ||
      !('app' in input) ||
      !('at' in input) ||
      typeof input.app !== 'string' ||
      typeof input.at !== 'string'
    )
      return respond(400)
    if (env.appDevice && env.appDevice !== input.device) return respond(403)
    const app = input.app.trim()
    if (!app || app.length > 100 || /[\p{Cc}]/u.test(app)) return respond(400)
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:?\d\d)$/.test(input.at))
      return respond(400)
    const at = Date.parse(input.at),
      age = Date.now() - at
    if (!Number.isFinite(age) || age < -60000 || age >= appLifetime) return respond(400)
    if ([env.WRITE_KEY, env.READ_KEY].some((k) => k && app.includes(k))) return respond(400)
    return currentApp(env, { device: input.device, app, at: new Date(at).toISOString() })
  },
}
export default worker
