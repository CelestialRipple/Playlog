import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { prints } from '../dev/mock/art.ts'
import { library, options, sizes } from '../dev/mock/fixtures.ts'

const port = Number(process.env.PORT || 3100)
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw Error('Choose a port from 1024 to 65535.')
const out = resolve('dev/mock/public')
mkdirSync(out + '/prints', { recursive: true })
for (const entry of readdirSync('public', { withFileTypes: true })) {
  if (
    entry.isFile() &&
    /^(?:sprout\.svg|island\.svg|lounge(?:-[a-z]+)*\.webp|turntable\.webp|solar-pq\.avif)$/.test(
      entry.name,
    )
  )
    copyFileSync('public/' + entry.name, out + '/' + entry.name)
}
for (const [i, svg] of prints.entries()) writeFileSync(out + '/prints/' + i + '.svg', svg)
const indices = {}
for (const feed of library(options(String(Math.max(...sizes))), Date.now()).activity.feeds)
  for (const game of feed.history) indices[game.id] = Number(game.cover?.match(/(\d+)\.svg$/)?.[1])
writeFileSync(out + '/pile.json', JSON.stringify({ hash: 'local-prints', indices }))

// Separate Next project with no settings routes, platform bindings or account files.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) =>
    /^(PATH|USERPROFILE|APPDATA|LOCALAPPDATA|SystemRoot|HOME|TEMP|TMP|TMPDIR|LANG|LC_ALL|TERM|CI)$/i.test(
      name,
    ),
  ),
)
const run = spawnSync(
  process.execPath,
  [
    resolve('node_modules/next/dist/bin/next'),
    'dev',
    'dev/mock',
    '--hostname',
    '127.0.0.1',
    '--port',
    String(port),
  ],
  {
    stdio: 'inherit',
    env: {
      ...env,
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_PROFILE_NAME: 'Playlog Studio',
      NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:' + port,
    },
  },
)
if (run.error) throw run.error
process.exitCode = run.status ?? 1
