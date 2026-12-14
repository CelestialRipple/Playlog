import { readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { launcherGames, readEpicFiles } from '../lib/epic-files.ts'
export { launcherGames }

export function macLibrary(account: string) {
  const root = join(homedir(), 'Library/Application Support/Epic/EpicGamesLauncher')
  const saved = join(root, 'Saved/Data')
  const indexes = readdirSync(saved).filter((n) => /^OC_[a-f\d]{32}\.dat$/i.test(n))
  if (indexes.length !== 1 || indexes[0].toLowerCase() !== 'oc_' + account.toLowerCase() + '.dat')
    throw Error('无法确定本机 Epic 目录只对应当前绑定账号')
  // The offline index is restricted to supported titles on this Mac. Use
  // its account header and catalog IDs to validate the shared catalog.
  const index = readFileSync(join(saved, indexes[0]))
  const encoded = readFileSync(join(root, 'Data/Catalog/catcache.bin'), 'ascii')
  const result = readEpicFiles(index, encoded)
  if (result.account !== account.toLowerCase()) throw Error('Epic 本机目录账号不匹配')
  if (result.skipped) throw Error('Epic 目录有无法恢复的游戏名称，请先核对')
  return result.games
}
