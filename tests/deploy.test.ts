import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planDeployment, readTarget, siteAddress, workerMissing } from '../cloud/wizard.ts'

const accounts = [
  { id: 'a'.repeat(32), name: 'Personal' },
  { id: 'b'.repeat(32), name: 'Team' },
]
const saved = {
  name: 'my-log',
  database: 'site-db',
  owner: 'player',
  ready: true,
  id: '11111111-1111-4111-8111-111111111111',
  accountId: accounts[1].id,
  publicSettings: {
    NEXT_PUBLIC_SITE_URL: 'https://my-log.team.workers.dev',
    NEXT_PUBLIC_PROFILE_NAME: 'Player',
    NEXT_PUBLIC_TIME_ZONE: 'Europe/Berlin',
    SECRET: 'private',
  },
}
function run(answers: string[], options: Partial<Parameters<typeof planDeployment>[0]> = {}) {
  const output: string[] = []
  const result = planDeployment({
    accounts: accounts.slice(0, 1),
    targets: [],
    env: {},
    zh: false,
    admin: false,
    ...options,
    print: (line) => output.push(line),
    ask: async (label) => {
      output.push(label)
      assert.ok(answers.length, 'Unexpected prompt: ' + label)
      return answers.shift()!
    },
  })
  return result.then((plan) => {
    assert.deepEqual(answers, [])
    return { plan, output: output.join('\n') }
  })
}

test('only the Wrangler missing-worker response for the exact target permits creation', () => {
  const err = { status: 1, stderr: '\x1b[31mWorker "playlog" not found.\x1b[0m' }
  assert.equal(workerMissing('playlog', err), true)
  assert.equal(workerMissing('my-log', err), false)
  assert.equal(workerMissing('playlog', { ...err, status: 0 }), false)
  assert.equal(workerMissing('playlog', { status: 1, stdout: 'Authentication error 10007' }), false)
  assert.equal(workerMissing('playlog', { status: 1, stderr: 'Connection refused' }), false)
})
test('normalize workers.dev names and reject ambiguous or unsafe origins', () => {
  for (const value of [
    'team',
    'team.workers.dev',
    'https://team.workers.dev/',
    'https://my-log.team.workers.dev',
  ])
    assert.equal(siteAddress(value, 'my-log'), saved.publicSettings.NEXT_PUBLIC_SITE_URL)
  assert.equal(siteAddress('https://log.example.org/', 'my-log'), 'https://log.example.org')
  for (const value of [
    '',
    'workers.dev',
    'other.team.workers.dev',
    'http://example.org',
    'https://localhost',
    'https://a@b.org',
    'https://blog.example.org/x',
    'team.example.org',
    'https://example.org?x=1',
    'a b',
    '-team',
  ])
    assert.equal(siteAddress(value, 'my-log'), undefined)
})
test('setup offers safe defaults, validates entries and keeps secrets out of the plan', async () => {
  const { plan, output } = await run(
    ['0', '2', 'bad name', '', 'http://bad', 'team', 'X', 'player', 'y'],
    {
      accounts,
      zh: true,
      env: { NEXT_PUBLIC_SITE_URL: 'http://localhost:3000', CLOUDFLARE_API_TOKEN: 'private-token' },
    },
  )
  assert.equal(plan?.action, 'setup')
  assert.equal(plan.settings.CLOUDFLARE_ACCOUNT_ID, accounts[1].id)
  assert.equal(plan.settings.PLAYLOG_DATABASE, 'playlog-db')
  assert.equal(plan.settings.NEXT_PUBLIC_SITE_URL, 'https://playlog.team.workers.dev')
  assert.equal(plan.settings.PLAYLOG_D1_ID, '')
  assert.equal(plan.settings.NEXT_PUBLIC_ADMIN_USERNAME, 'player')
  assert.ok(output.includes('确认继续'))
  assert.ok(!output.includes(accounts[1].id))
  assert.ok(!(output + JSON.stringify(plan)).includes('private-token'))
})
test('the final prompt defaults to cancellation for setup and upgrades', async () => {
  assert.equal((await run(['', 'team', '', ''])).plan, null)
  assert.equal((await run(['', '', 'n'], { accounts, targets: [saved] })).plan, null)
})
test('upgrades reuse the correct account, D1, owner and whitelisted public settings', async () => {
  const target = readTarget(saved.name, JSON.stringify(saved))
  const { plan } = await run(['', '', 'yes'], {
    accounts,
    targets: [target],
    env: { PLAYLOG_WORKER: 'wrong', NEXT_PUBLIC_ADMIN_USERNAME: 'wrong' },
  })
  assert.equal(plan?.action, 'deploy')
  assert.equal(plan.settings.PLAYLOG_D1_ID, saved.id)
  assert.equal(plan.settings.PLAYLOG_WORKER, saved.name)
  assert.equal(plan.settings.NEXT_PUBLIC_TIME_ZONE, 'Europe/Berlin')
  assert.equal(plan.settings.NEXT_PUBLIC_PROFILE_NAME, 'Player')
  assert.equal(plan.settings.NEXT_PUBLIC_ADMIN_USERNAME, 'player')
  assert.equal(plan.settings.CLOUDFLARE_ACCOUNT_ID, saved.accountId)
  assert.ok(!JSON.stringify(plan).includes('private'))
  assert.equal(
    (await run(['', '', 'y'], { accounts, targets: [target], admin: true })).plan?.action,
    'admin',
  )
})
test('older targets can be upgraded after confirming the account and site URL', async () => {
  const legacy = readTarget(
    saved.name,
    JSON.stringify({ ...saved, accountId: undefined, publicSettings: undefined }),
  )
  const { plan } = await run(['', '2', 'team', 'yes'], { accounts, targets: [legacy] })
  assert.equal(plan?.action, 'deploy')
  assert.equal(plan.settings.NEXT_PUBLIC_SITE_URL, saved.publicSettings.NEXT_PUBLIC_SITE_URL)
})
test('an existing site can never be selected as a new Worker', async () => {
  const { plan } = await run(['2', saved.name, 'another-log', 'team', '', 'Y'], {
    targets: [saved],
  })
  assert.equal(plan?.action, 'setup')
  assert.equal(plan.settings.PLAYLOG_WORKER, 'another-log')
  assert.equal(plan.settings.PLAYLOG_DATABASE, 'another-log-db')
})
test('block incomplete records, unknown accounts, and implicit reuse of a D1', async () => {
  assert.throws(() => readTarget('other', JSON.stringify(saved)))
  assert.throws(() => readTarget(saved.name, JSON.stringify({ ...saved, id: 'bad-id' })))
  await assert.rejects(run([''], { targets: [{ ...saved, ready: false }] }), /Incomplete/)
  await assert.rejects(run([''], { targets: [saved] }), /matching Cloudflare/)
  await assert.rejects(
    run([''], { accounts, targets: [saved], env: { CLOUDFLARE_ACCOUNT_ID: accounts[0].id } }),
    /differs/,
  )
  await assert.rejects(
    run([], {
      accounts,
      env: { CLOUDFLARE_ACCOUNT_ID: accounts[0].id, CF_ACCOUNT_ID: accounts[1].id },
    }),
    /Conflicting/,
  )
  await assert.rejects(run([], { admin: true }), /target.json/)
  await assert.rejects(run([], { env: { PLAYLOG_D1_ID: saved.id } }), /PLAYLOG_D1_ID/)
})
