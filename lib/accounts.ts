import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Source, ConnectionInfo, Game } from './types.ts'
import type { Area } from './area.ts'
import { sources } from './types.ts'

// Server and local collector only. Never pass an account to the client.
export type Account = { id: string; secret: string; revision?: string; imported?: Game[] }
type Overrides = Partial<Record<Source, Account | null>> & { weatherArea?: Area }
const directory = join(process.cwd(), '.data')
const file = join(directory, 'connections.enc')
const keyFile = join(process.cwd(), '.playlog.key')

function environment(source: Source): Account | null {
  const value = (k: string) => process.env[k]?.trim() || ''
  switch (source) {
    case 'epic': {
      const id = value('EPIC_ACCOUNT_ID').toLowerCase()
      const secret = value('EGDATA_API_KEY')
      return id && secret ? { id, secret } : null
    }
    case 'steam': {
      const id = value('STEAM_TARGET_STEAMID'),
        secret = value('STEAM_WEB_API_KEY')
      return id && secret ? { id, secret } : null
    }
    case 'psn': {
      const secret = value('PSN_REFRESH_TOKEN')
      return secret ? { id: value('PSN_ACCOUNT_ID') || 'me', secret } : null
    }
    case 'xbox': {
      const secret = value('OPENXBL_API_KEY')
      return secret ? { id: value('XBOX_XUID'), secret } : null
    }
    case 'switch':
    case 'douban': {
      const id = value(source === 'switch' ? 'NXAPI_PRESENCE_URL' : 'DOUBAN_USER_ID')
      return id ? { id, secret: '' } : null
    }
  }
}

async function readOverrides(): Promise<Overrides> {
  let blob: Buffer
  try {
    blob = await readFile(file)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw e
  }
  const key = await readFile(keyFile)
  const decipher = createDecipheriv('aes-256-gcm', key, blob.subarray(0, 12))
  decipher.setAuthTag(blob.subarray(12, 28))
  const data = Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()])
  return JSON.parse(data.toString('utf8'))
}

async function store(overrides: Overrides) {
  await mkdir(directory, { recursive: true, mode: 0o700 })
  try {
    await writeFile(keyFile, randomBytes(32), { flag: 'wx', mode: 0o600 })
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
  }
  const nonce = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', await readFile(keyFile), nonce)
  const payload = Buffer.concat([cipher.update(JSON.stringify(overrides), 'utf8'), cipher.final()])
  const temp = file + '.' + randomUUID()
  await writeFile(temp, Buffer.concat([nonce, cipher.getAuthTag(), payload]), {
    flag: 'wx',
    mode: 0o600,
  })
  await rename(temp, file)
}

// Serialize read-modify-write operations across route handlers in this Node process.
const shared = globalThis as typeof globalThis & { playlogWrites?: Promise<void> }
function editOverrides(edit: (overrides: Overrides) => void | false) {
  const next = (shared.playlogWrites ?? Promise.resolve()).then(async () => {
    const overrides = await readOverrides()
    if (edit(overrides) !== false) await store(overrides)
  })
  shared.playlogWrites = next.catch(() => undefined)
  return next
}

export async function localArea() {
  return (await readOverrides()).weatherArea
}

export function saveLocalArea(area: Area | null) {
  return editOverrides((overrides) => {
    if (area) overrides.weatherArea = area
    else delete overrides.weatherArea
  })
}

export function changeAccount(
  source: Source,
  account: Account | null | undefined,
  expectedToken?: string,
) {
  return editOverrides((overrides) => {
    if (
      expectedToken &&
      (overrides[source]?.secret !== expectedToken || overrides[source]?.revision !== account?.revision)
    )
      return false
    if (account === undefined) delete overrides[source]
    else overrides[source] = account
  })
}

export async function accounts() {
  const overrides = await readOverrides()
  return Object.fromEntries(
    sources.map((source) => [
      source,
      Object.hasOwn(overrides, source) ? overrides[source] : environment(source),
    ]),
  ) as Record<Source, Account | null>
}

export async function connectionInfo(): Promise<ConnectionInfo[]> {
  const overrides = await readOverrides()
  const nx = overrides.switch
  // Only expose the count to the local panel. Do not contact Nintendo when opening settings.
  let historyCount = nx?.imported?.length
  if (nx?.secret) {
    const { nintendoHistory } = await import('./nintendo-history.ts')
    historyCount = (await nintendoHistory(nx, true)).value?.length
  }
  return sources.map((source) => {
    const fallback = Boolean(environment(source))
    const custom = Object.hasOwn(overrides, source)
    const historyImported = source === 'switch' ? !!overrides.switch?.imported : undefined
    const historyConnected =
      source === 'switch' ? Boolean(overrides.switch?.secret || historyImported) : undefined
    return {
      source,
      fallback,
      custom,
      historyConnected,
      historyImported,
      historyCount: source === 'switch' ? historyCount : undefined,
      configured: custom ? !!overrides[source] : fallback,
    }
  })
}
