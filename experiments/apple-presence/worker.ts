import { siteOwner } from '../../lib/site-config.ts'
import {
  appLifetime,
  appSnapshot,
  visibleApp,
  type AppEvent,
  type AppSnapshot,
} from '../../lib/types.ts'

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

interface AppStorage {
  get(key: string): Promise<AppSnapshot | undefined>
  put(key: string, value: AppSnapshot): Promise<void>
  delete(key: string): Promise<boolean>
  setAlarm(time: number): Promise<void>
  deleteAlarm(): Promise<void>
}

// One object per player. A cold start reuses the same single snapshot.
// Only the newest app name survives. Each device keeps its own timestamp.
export class CurrentApp {
  private storage: AppStorage

  constructor(ctx: { storage: AppStorage }) {
    this.storage = ctx.storage
  }

  private async save(snapshot: AppSnapshot) {
    const times = Object.values(snapshot.appTimes ?? {})
    if (!times.length) {
      await Promise.all([this.storage.delete('latest'), this.storage.deleteAlarm()])
      return
    }
    const next = Math.min(...times.map((at) => Date.parse(at))) + appLifetime
    await Promise.all([this.storage.put('latest', snapshot), this.storage.setAlarm(next)])
  }

  async alarm() {
    // An older alarm may fire after a new report. Recheck both timestamps.
    const current = await this.storage.get('latest')
    if (current) await this.save(appSnapshot(current, Date.now()))
  }

  async fetch(request: Request) {
    const input = request.method === 'POST' ? await request.json() : undefined
    const current = await this.storage.get('latest')
    const now = Date.now()
    const snapshot = appSnapshot(current, now)
    if (request.method === 'DELETE') {
      const device = new URL(request.url).searchParams.get('device')
      if (device === null) await this.save({})
      else {
        if (device !== 'Mac' && device !== 'iPhone') return respond(400)
        if (snapshot.appTimes) delete snapshot.appTimes[device]
        if (snapshot.app?.device === device) delete snapshot.app
        await this.save(snapshot)
      }
      return respond(204)
    }
    if (request.method === 'POST') {
      const event = visibleApp(input, now)
      if (!event) return respond(400)
      const { device, at } = event
      const previous = snapshot.appTimes?.[device]
      if (previous && previous > at) return respond(204)
      snapshot.appTimes = { ...snapshot.appTimes, [device]: at }
      if (!snapshot.app || at >= snapshot.app.at) snapshot.app = event
      await this.save(snapshot)
      return respond(204)
    }
    // Always enforce the deadline on reads, even if alarm delivery is late.
    return Response.json(snapshot, { headers: { 'Cache-Control': 'private, no-store' } })
  }
}

export function currentApp(env: AppEnv, event?: AppEvent | null) {
  const stub = env.CURRENT.get(env.CURRENT.idFromName('current:' + (env.appOwner || siteOwner)))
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
