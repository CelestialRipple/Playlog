import 'server-only'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile } from 'node:fs/promises'
import type { SteamApp } from './games.ts'

import { clientTimes, localMetadata } from './steam-files.ts'
export { clientTimes, localMetadata }

export function localSteamEnabled() {
  return (
    process.env.PLAYLOG_LOCAL_SETTINGS === '1' &&
    process.env.PLAYLOG_STEAM_LOCAL === 'on' &&
    process.platform === 'darwin'
  )
}
export async function localSteam(steamId: string): Promise<SteamApp[]> {
  if (!localSteamEnabled() || !/^\d{17}$/.test(steamId)) return []
  const id = BigInt(steamId) - 76561197960265728n
  if (id < 1n || id > 4294967295n) return []
  const base = join(homedir(), 'Library', 'Application Support', 'Steam')
  const content = await readFile(
    join(base, 'userdata', String(id), 'config', 'localconfig.vdf'),
    'utf8',
  ).catch(() => null)
  if (!content) return []
  const apps = clientTimes(content)
  const meta = await readFile(join(base, 'appcache', 'appinfo.vdf')).catch(() => null)
  if (meta) localMetadata(meta, apps)
  return apps
}
