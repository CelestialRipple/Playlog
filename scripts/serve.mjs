import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const [, , mode, ...args] = process.argv
const demo = mode === 'demo'
const command = mode === 'local' ? 'start' : 'dev'
const result = spawnSync(
  process.execPath,
  [resolve('node_modules/next/dist/bin/next'), command, '--hostname', '127.0.0.1', ...args],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      PLAYLOG_LOCAL_SETTINGS: demo ? '0' : '1',
      NEXT_PUBLIC_PLAYLOG_DEMO: demo ? '1' : '0',
      ...(demo
        ? {
            PLAYLOG_STEAM_LOCAL: 'off',
            NEXT_PUBLIC_PROFILE_NAME: 'Mina',
            NEXT_PUBLIC_ADMIN_USERNAME: 'owner',
            NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
            NEXT_PUBLIC_BLOG_URL: '',
            NEXT_PUBLIC_SOURCE_URL: '',
            NEXT_PUBLIC_SHORTCUT_URL: '',
            NEXT_TELEMETRY_DISABLED: '1',
          }
        : {}),
    },
  },
)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
