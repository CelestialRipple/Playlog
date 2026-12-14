import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { accounts } from '../lib/accounts.ts'
import { keyFor } from '../lib/cache.ts'
import { macLibrary } from './epic-launcher.ts'
import { officialEpicGames } from '../lib/epic.ts'

const config = await accounts()
const { epic } = config
if (!epic) throw Error('请先在本机配置 Epic')
const launcher = process.argv.includes('--launcher')
const games = launcher
  ? macLibrary(epic.id)
  : officialEpicGames(JSON.parse(readFileSync(0, 'utf8')))
const json = JSON.stringify(games)
if (
  Object.values(config).some((account) =>
    [account?.id, account?.secret, account?.revision].some(
      (s) => s && s.length >= 8 && (json.includes(s) || json.includes(encodeURIComponent(s))),
    ),
  )
)
  throw Error('导入记录含有账号信息')

if (launcher) {
  console.log('Epic 启动器目录', {
    games: games.length,
    covers: games.filter((g) => g.cover).length,
    bytes: Buffer.byteLength(json),
  })
} else {
  const unlocked = games.reduce((n, g) => n + g.progress!.unlocked, 0)
  const xp = games.reduce((n, g) => n + g.progress!.score!, 0)
  console.log('Epic 官方成就快照', { games: games.length, unlocked, xp })
}
if (process.argv.includes('--save')) {
  if (!process.argv.includes('--count=' + games.length))
    throw Error('请核对条数并使用 --count=实际条数')
  const key = keyFor(launcher ? 'epic-launcher' : 'import-epic', epic.id)
  const at = Date.now()
  const file = join('.data', key + '.json')
  const temp = file + '.' + randomUUID()
  mkdirSync('.data', { recursive: true, mode: 0o700 })
  writeFileSync(temp, JSON.stringify({ at, value: games }), { mode: 0o600 })
  renameSync(temp, file)
  console.log('已保存本机快照')
}
