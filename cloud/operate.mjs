// Deployment runs on the operator's machine, never inside a web request.
import { execFileSync } from 'node:child_process'
import { randomBytes, createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { deploymentConfig, localDb } from './project.ts'
import { siteOwner, siteOrigin } from '../lib/site-config.ts'

process.umask(0o077)
const [action, ...flags] = process.argv.slice(2)
const remote = action !== 'dev'
if (
  !['setup', 'deploy', 'admin', 'dev'].includes(action) ||
  flags.join(' ') !== (remote ? '--remote' : '')
)
  throw Error('Use cloud:dev locally. Cloudflare operations require --remote.')
const target = deploymentConfig()
const folder = remote ? resolve('.data', 'cloud', target.name) : resolve('.data', 'cloud-local')
const state = resolve(folder, 'state')
mkdirSync(folder, { recursive: true, mode: 0o700 })
const record = resolve(folder, 'target.json')
const build = resolve('out/cloud')
const origin = remote ? siteOrigin : 'http://localhost:8787'
const installed = existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : null
if (remote && (!origin.startsWith('https://') || !process.env.PLAYLOG_WORKER))
  throw Error('Set an HTTPS NEXT_PUBLIC_SITE_URL and your own PLAYLOG_WORKER in .env.local')
if (
  installed &&
  (installed.owner !== siteOwner ||
    (remote &&
      (installed.name !== target.name ||
        installed.database !== target.database ||
        (target.id !== localDb && installed.id !== target.id))))
)
  throw Error(
    'This target has a different owner or database. Restore the original deployment configuration.',
  )
function privateFile(name, text) {
  const tmp = resolve(folder, name + '.new')
  writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' })
  renameSync(tmp, resolve(folder, name))
}
function cli(args, { capture = false, input, cwd = build } = {}) {
  return execFileSync('wrangler', args, {
    cwd,
    encoding: 'utf8',
    input,
    stdio: [input ? 'pipe' : 'ignore', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter(([name]) =>
          /^(?:PATH|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|SystemRoot|TEMP|TMP|TMPDIR|LANG|LC_ALL|SHELL|XDG_CONFIG_HOME|CLOUDFLARE_[A-Z_]+|CF_API_TOKEN|CF_ACCOUNT_ID|HTTPS?_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS)$/i.test(
            name,
          ),
        ),
      ),
      CI: '1',
      WRANGLER_SEND_METRICS: 'false',
      WRANGLER_LOG_SANITIZE: 'true',
      WRANGLER_LOG_PATH: resolve(folder, 'wrangler.log'),
    },
  })
}
const keysFile = resolve(folder, 'keys.json')
function createKeys() {
  const key = () => randomBytes(32).toString('hex')
  const keys = { SESSION_KEY: key(), READ_KEY: key(), WRITE_KEY: key() }
  privateFile('keys.json', JSON.stringify(keys) + '\n')
  return keys
}
function freshWorker() {
  try {
    cli(['secret', 'list', '--name', target.name], { cwd: folder, capture: true })
  } catch (err) {
    // Fail closed on login, permissions, network errors or unknown CLI output.
    if (/\b10007\b/.test(String(err.stderr) + String(err.stdout))) return
    throw Error(
      'Could not establish that the Worker is unused. Check wrangler login and your account.',
    )
  }
  throw Error('Worker already exists. Choose a new PLAYLOG_WORKER. For upgrades use cloud:deploy.')
}
if (action === 'setup') {
  if (existsSync(keysFile))
    throw Error('Saved keys already exist. Inspect this installation before continuing.')
  if (installed?.ready) throw Error('Already set up. Use cloud:deploy to upgrade.')
  freshWorker()
}
if (!remote) target.id = localDb
else if (installed) target.id = installed.id
else if (action === 'setup' && target.id === localDb) {
  const result = cli(['d1', 'create', target.database], { cwd: folder, capture: true })
  const id = result.match(/\b[0-9a-f]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\b/i)?.[0]
  if (!id)
    throw Error(
      'Check the created database ID with wrangler d1 list and set PLAYLOG_D1_ID before retrying.',
    )
  target.id = id
} else if (target.id === localDb)
  throw Error('No deployment target. Restore the original target.json.')
if (remote && action !== 'setup' && !installed?.ready)
  throw Error('Restore the original target.json before upgrading or recovering access.')

process.env.PLAYLOG_D1_ID = target.id
process.env.NEXT_PUBLIC_SITE_URL = origin
execFileSync(process.execPath, ['--conditions=react-server', 'cloud/build.mjs'], {
  stdio: 'inherit',
})
const dbFlags = remote ? ['--remote'] : ['--local', '--persist-to', state]
const sql = (command) =>
  JSON.parse(
    cli(['d1', 'execute', 'DB', ...dbFlags, '--json', '--command', command], { capture: true }),
  )[0].results
if (
  action === 'setup' &&
  sql(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*' AND name!='d1_migrations'",
  ).length
)
  throw Error('Select a new, empty D1 database for this installation.')
if (remote && action !== 'setup') {
  const secrets = JSON.parse(cli(['secret', 'list'], { capture: true }))
  if (!secrets.some((s) => s.name === 'SESSION_KEY'))
    throw Error('Restore the original SESSION_KEY before upgrading.')
  const admins = sql("SELECT id FROM members WHERE role='admin'")
  if (admins.length !== 1 || admins[0].id !== siteOwner)
    throw Error('Administrator does not match the database.')
}
if (!installed)
  privateFile('target.json', JSON.stringify({ ...target, owner: siteOwner, ready: false }))
cli(['d1', 'migrations', 'apply', 'DB', ...dbFlags])
const users = sql("SELECT id FROM members WHERE role='admin'")
if (users.length !== 1 || users[0].id !== siteOwner)
  throw Error('Administrator does not match the database.')
function issueCode() {
  const code = randomBytes(32).toString('base64url')
  const hash = createHash('sha256').update(code).digest('hex')
  const expires = Date.now() + 86400000
  sql(
    "INSERT OR REPLACE INTO tickets(k,v,expires) VALUES('bootstrap','" +
      hash +
      "'," +
      expires +
      ')',
  )
  privateFile(
    'admin-login.txt',
    origin + '/account#admin\n' + code + '\nExpires ' + new Date(expires).toISOString() + '\n',
  )
  console.log('Private 24-hour administrator code written to', resolve(folder, 'admin-login.txt'))
}
if (!remote) {
  if (!existsSync(keysFile) && installed)
    throw Error('Restore your local keys.json before continuing.')
  const keys = existsSync(keysFile) ? JSON.parse(readFileSync(keysFile, 'utf8')) : createKeys()
  privateFile(
    '.dev.vars',
    Object.entries(keys)
      .map(([k, v]) => k + '=' + v)
      .join('\n') + '\n',
  )
  if (!sql("SELECT id FROM members WHERE role='admin' AND password_hash IS NOT NULL").length)
    issueCode()
  console.log('Local Playlog:', origin)
  cli([
    'dev',
    '--local',
    '--env-file',
    resolve(folder, '.dev.vars'),
    '--ip',
    '127.0.0.1',
    '--port',
    '8787',
    '--persist-to',
    state,
  ])
} else if (action === 'admin') issueCode()
else {
  cli(['deploy', '--keep-vars', '--minify'])
  if (action === 'setup') {
    const keys = createKeys()
    cli(['secret', 'bulk'], { input: JSON.stringify(keys) })
    issueCode()
    console.log('Back up the private keys and target file in', folder)
  }
  privateFile('target.json', JSON.stringify({ ...target, owner: siteOwner, ready: true }))
}
