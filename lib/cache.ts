import {cacheSeconds} from './sync-policy.ts'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

interface Sample<T> {
  value?: T
  at?: number
  stale?: boolean
}
interface Slot<T> {
  expires: number
  result?: Sample<T>
  pending?: Promise<Sample<T>>
}

// Cache keys are derived only from the server's configured sources.
const cache = new Map<string, Slot<unknown>>()
const directory = join(process.cwd(), '.data')

export function keyFor(source: string, account: string) {
  return source + '-' + createHash('sha256').update(account).digest('hex').slice(0, 16)
}

export async function readSnapshot<T>(key: string): Promise<Sample<T>> {
  try {
    return JSON.parse(await readFile(join(directory, key + '.json'), 'utf8'))
  } catch {
    return {}
  }
}

async function persist(key: string, sample: Sample<unknown>) {
  const path = join(directory, key + '.json')
  const temp = path + '.' + randomUUID()
  await mkdir(directory, { recursive: true, mode: 0o700 })
  await writeFile(temp, JSON.stringify(sample), { mode: 0o600 })
  await rename(temp, path)
}

export async function sample<T>(
  key: string,
  seconds: number,
  load: (previous?: T) => Promise<T>,
  { disk = true, snapshot = false, force = false } = {},
): Promise<Sample<T>> {
  const slot: Slot<T> = (cache.get(key) as Slot<T>) || { expires: 0 }
  cache.set(key, slot)
  if (!force && slot.result && slot.expires > Date.now()) return slot.result
  async function latest(): Promise<Sample<T>> {
    const saved = disk ? await readSnapshot<T>(key) : {}
    if (saved.at && saved.at > (slot.result?.at ?? 0)) return saved
    return slot.result || {}
  }
  if (snapshot) {
    const saved = await latest()
    if (!saved.at) return {}
    return saved.at + seconds * 1000 > Date.now() ? saved : { ...saved, stale: true }
  }
  if (slot.pending) return slot.pending
  slot.pending = (async () => {
    const previous = await latest()
    if (!force && !previous.stale && previous.at && previous.at + seconds * 1000 > Date.now()) {
      slot.expires = previous.at + seconds * 1000
      return previous
    }
    try {
      const value = await load(previous.value)
      const updated = { at: Date.now(), value }
      slot.expires = updated.at + seconds * 1000
      if (disk)
        await persist(key, updated).catch(() => {
          console.warn('[playlog] .data 不可写，本次更新仅保存在内存。')
        })
      return updated
    } catch {
      // Retain historical results on transient failures. Never claim stale presence is live.
      slot.expires = Date.now() + Math.min(cacheSeconds.retry, seconds) * 1000
      return { ...previous, stale: true }
    }
  })()
  try {
    slot.result = await slot.pending
    return slot.result
  } finally {
    slot.pending = undefined
  }
}
