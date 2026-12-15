import type { CurrentApp } from '../experiments/apple-presence/worker.ts'
import type { AppSnapshot } from '../lib/types.ts'

class TestStorage {
  values = new Map<string, AppSnapshot>()
  alarmAt?: number
  async get(key: string) {
    return structuredClone(this.values.get(key))
  }
  async put(key: string, value: AppSnapshot) {
    this.values.set(key, structuredClone(value))
  }
  async delete(key: string) {
    return this.values.delete(key)
  }
  async setAlarm(at: number) {
    this.alarmAt = at
  }
  async deleteAlarm() {
    this.alarmAt = undefined
  }
}

// Give every request a cold start, keeping only per-object storage alive.
export function testCurrent(Current: typeof CurrentApp) {
  const stores = new Map<unknown, TestStorage>()
  return {
    stores,
    idFromName: (name: string) => name,
    get(id: unknown) {
      const storage = stores.get(id) ?? new TestStorage()
      stores.set(id, storage)
      return {
        fetch: (url: string, init?: RequestInit) =>
          new Current({ storage }).fetch(new Request(url, init)),
      }
    },
  }
}
