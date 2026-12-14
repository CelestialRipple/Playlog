import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { planDeployment, readTarget } from '../cloud/wizard.ts'
import { wrangler } from '../cloud/wrangler.mjs'

const flags = process.argv.slice(2)
const lang =
  process.env.LC_ALL || process.env.LANG || Intl.DateTimeFormat().resolvedOptions().locale
const zh = flags.includes('--zh') || (!flags.includes('--en') && /^zh/i.test(lang))
const t = (en, cn) => (zh ? cn : en)
const root = resolve('.data/cloud')
const folder = resolve('.data/wrangler')
const json = (file) => JSON.parse(readFileSync(file, 'utf8'))

function install() {
  const version = json('package.json').devDependencies.wrangler
  if (
    ['next', 'wrangler', 'esbuild'].every((name) =>
      existsSync(`node_modules/${name}/package.json`),
    ) &&
    json('node_modules/wrangler/package.json').version === version
  )
    return
  if (!process.env.npm_execpath) throw Error('Run npm ci first.')
  console.log(t('Installing dependencies with npm ci…', '正在用 npm ci 安装项目依赖…'))
  execFileSync(
    process.execPath,
    [process.env.npm_execpath, 'ci', '--include=dev', '--no-fund', '--no-audit'],
    { stdio: 'inherit' },
  )
}

function accounts() {
  let data
  try {
    data = JSON.parse(wrangler(['whoami', '--json'], { folder, capture: true }))
  } catch (error) {
    if (/"loggedIn"\s*:\s*false/.test(error.stdout) || /"loggedIn"\s*:\s*false/.test(error.stderr))
      return null
    throw Error(
      t(
        'Could not check Cloudflare login. Check your network and run npx wrangler whoami.',
        '无法检查 Cloudflare 登录状态，请检查网络并运行 npx wrangler whoami。',
      ),
    )
  }
  if (data.loggedIn === false) return null
  if (!data.loggedIn || !Array.isArray(data.accounts)) throw Error('Unexpected Wrangler response.')
  return data.accounts.filter((a) => typeof a.name === 'string' && /^[0-9a-f]{32}$/i.test(a.id))
}

function targets() {
  if (!existsSync(root)) return []
  return readdirSync(root, { withFileTypes: true })
    .filter((dir) => dir.isDirectory())
    .flatMap((dir) => {
      const path = resolve(root, dir.name, 'target.json')
      if (!existsSync(path)) return []
      try {
        return [readTarget(dir.name, readFileSync(path, 'utf8'))]
      } catch {
        throw Error(t('Check your private deployment file at ', '请检查部署记录文件 ') + path)
      }
    })
}

async function main() {
  const usage = 'npm run deploy -- [--zh | --en] [--admin]'
  if (flags.includes('--help') || flags.includes('-h')) {
    console.log(usage)
    console.log(
      t(
        'Create or update a Playlog site. Use --admin to replace a login code.',
        '创建或更新 Playlog 站点。使用 --admin 重新生成管理员授权码。',
      ),
    )
    return
  }
  if (
    flags.some((f) => !['--en', '--zh', '--admin'].includes(f)) ||
    (flags.includes('--en') && flags.includes('--zh'))
  )
    throw Error(usage)
  if (!stdin.isTTY || !stdout.isTTY)
    throw Error(
      t('Run npm run deploy in an interactive terminal.', '请在交互式终端中运行 npm run deploy。'),
    )
  console.log('Playlog  ·  Cloudflare Workers + D1')
  install()
  process.umask(0o077)
  if (existsSync('.env.local')) process.loadEnvFile('.env.local')
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const sites = targets()
  const rl = createInterface({ input: stdin, output: stdout })
  const ask = (label) => rl.question(label)
  rl.on('SIGINT', () => {
    rl.close()
    process.exitCode = 130
  })
  let plan
  try {
    let list = accounts()
    if (!list) {
      const answer = await ask(
        t('Open Cloudflare login in your browser? [Y/n] ', '在浏览器中登录 Cloudflare？[Y/n] '),
      )
      if (!/^(?:y|yes|是)?$/i.test(answer.trim())) return
      rl.pause()
      try {
        wrangler(['login'], { folder, interactive: true })
      } finally {
        rl.resume()
      }
      list = accounts()
      if (!list) throw Error(t('Login was not completed.', '尚未完成登录。'))
    }
    plan = await planDeployment({
      accounts: list,
      targets: sites,
      env: process.env,
      ask,
      print: console.log,
      zh,
      admin: flags.includes('--admin'),
    })
  } finally {
    rl.close()
  }
  if (!plan) {
    console.log(t('Cancelled. No deployment changes.', '已取消，未修改部署。'))
    return
  }
  const { action, settings } = plan
  const env = { ...process.env, ...settings }
  delete env.CF_ACCOUNT_ID
  execFileSync(
    process.execPath,
    ['--conditions=react-server', 'cloud/operate.mjs', action, '--remote'],
    { env, stdio: 'inherit' },
  )
  console.log(t('Site address  ', '站点地址  ') + settings.NEXT_PUBLIC_SITE_URL)
  if (action !== 'deploy') {
    console.log(
      t(
        'Open the private file below and use the code within 24 hours. Check the site address before entering the code.',
        '打开下方私有文件，核对站点地址后在 24 小时内使用授权码。',
      ),
    )
    console.log(resolve(root, settings.PLAYLOG_WORKER, 'admin-login.txt'))
  }
}

main().catch((error) => {
  console.error(
    error.status != null
      ? t(
          'Command failed. Check the previous step before retrying.',
          '执行失败，请核对上一步的状态再重试。',
        )
      : error.message,
  )
  process.exitCode = 1
})
