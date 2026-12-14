// Exercise the same isolated runtime files copied by the Dockerfile.
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { setTimeout as wait } from 'node:timers/promises'
const dir = '.next/standalone'
assert(existsSync(dir + '/server.js'), 'Build with PLAYLOG_STANDALONE=1 first')
for (const path of readdirSync(dir, { recursive: true })) {
  assert(
    !/(^|[/\\])(?:\.data|\.env[^/\\]*|\.playlog\.key|\.dev\.vars|wrangler\.json|backups|admin-login\.txt)(?:[/\\]|$)/.test(
      path,
    ),
    'Private runtime artifact',
  )
}
mkdirSync(dir + '/.next/static', { recursive: true })
cpSync('.next/static', dir + '/.next/static', { recursive: true })
cpSync('public', dir + '/public', {
  recursive: true,
  filter: (src) => !/(?:^|[/\\])pile\./.test(src),
})
const server = createServer().listen(0, '127.0.0.1')
await once(server, 'listening')
const { port } = server.address()
await new Promise((done) => server.close(done))
const origin = 'http://127.0.0.1:' + port
const child = spawn(process.execPath, ['server.js'], {
  cwd: dir,
  stdio: 'inherit',
  env: {
    PATH: process.env.PATH,
    NEXT_TELEMETRY_DISABLED: '1',
    HOSTNAME: '127.0.0.1',
    PORT: String(port),
    NODE_ENV: 'production',
    PLAYLOG_LOCAL_SETTINGS: '0',
  },
})
try {
  let ready = false
  for (let n = 0; n < 100; n++) {
    if (child.exitCode !== null) break
    try {
      if ((await fetch(origin + '/sprout.svg')).ok) {
        ready = true
        break
      }
    } catch {}
    await wait(100)
  }
  assert(ready, 'Server did not start')
  for (const path of [
    '/',
    '/gamecard',
    '/api/designer',
    '/api/gamecard',
    '/robots.txt',
    '/sitemap.xml',
  ]) {
    const result = await fetch(origin + path)
    assert.equal(result.status, 200, path)
    assert.doesNotMatch(await result.text(), /Aurora Ferry|\.playlog\.key|connections\.enc/)
  }
  const data = await (await fetch(origin + '/api/activity')).json()
  assert.equal(data.feeds.flatMap((f) => f.history).length, 0)
  assert.equal(data.douban.movies.length, 0)
  assert.equal((await fetch(origin + '/settings')).status, 404)
  assert.equal((await fetch(origin + '/api/connections', { method: 'POST' })).status, 403)
  assert.equal((await fetch(origin + '/api/sample-art?id=1')).status, 404)
  console.log('Verified the empty site, card, metadata and private routes.')
} finally {
  child.kill('SIGTERM')
}
