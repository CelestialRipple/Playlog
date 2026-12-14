import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const [, , mode, ...args] = process.argv
const command = mode === 'local' ? 'start' : 'dev'
const result = spawnSync(
  process.execPath,
  [resolve('node_modules/next/dist/bin/next'), command, '--hostname', '127.0.0.1', ...args],
  {
    stdio: 'inherit',
    env: { ...process.env, PLAYLOG_LOCAL_SETTINGS: '1' },
  },
)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
