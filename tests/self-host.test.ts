import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { migrationSQL, deploymentConfig, publicSettings, localDb } from '../cloud/project.ts'
import { demoActivity, demoMusic, demoTitles } from '../lib/demo.ts'
import { localSettings } from '../lib/local.ts'

test('only explicit site metadata is public, remote resource names cannot be paths', () => {
  assert.deepEqual(deploymentConfig({ PLAYLOG_WORKER: 'games-one' }), {
    name: 'games-one',
    database: 'games-one-db',
    id: localDb,
  })
  for (const invalid of ['../data', '--secret', 'a/b', 'demo\n', 'a'.repeat(64)]) {
    assert.throws(() => deploymentConfig({ PLAYLOG_WORKER: invalid }))
    assert.throws(() => deploymentConfig({ PLAYLOG_DATABASE: invalid }))
  }
  assert.throws(() => deploymentConfig({ PLAYLOG_D1_ID: 'not-a-uuid' }))
  assert.deepEqual(
    Object.keys(publicSettings).sort(),
    [
      'ADMIN_USERNAME',
      'BLOG_URL',
      'PROFILE_NAME',
      'SHORTCUT_URL',
      'SITE_URL',
      'SOURCE_URL',
      'TIME_ZONE',
    ].map((k) => 'NEXT_PUBLIC_' + k),
  )
})

test('a clean database has exactly one custom admin and no data, login or registration codes', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  for (const name of readdirSync('cloud/migrations')
    .filter((k) => k.endsWith('.sql'))
    .sort()) {
    const sql = readFileSync('cloud/migrations/' + name, 'utf8')
    db.exec(migrationSQL(name, sql, 'test-owner'))
  }
  const admins = db.prepare("SELECT id, password_hash FROM members WHERE role='admin'").all()
  assert.equal(admins.length, 1)
  assert.equal(admins[0].id, 'test-owner')
  assert.equal(admins[0].password_hash, null)
  assert.throws(() => db.exec("INSERT INTO members(id,role,created) VALUES ('owner','admin',1)"))
  assert.throws(() => migrationSQL('0002_members.sql', '', "a' OR 1=1"))
  for (const table of ['shelf', 'tickets', 'site', 'links', 'achievement_jobs'])
    assert.equal(db.prepare('SELECT 1 FROM ' + table).get(), undefined)
})

test('demo covers and IDs are local and never refer to real profiles', () => {
  const now = Date.UTC(2026, 0, 1)
  const { feeds, douban } = demoActivity(now)
  const items = [...feeds.flatMap((f) => f.history), ...douban.movies, ...demoMusic(now).tracks]
  assert.equal(feeds.length, 5)
  assert.equal(items.length, 37)
  assert.equal(new Set(items.map((i) => i.id)).size, items.length)
  for (const item of items) {
    assert.match(item.id, /-sample-/)
    assert.equal(item.cover, '/api/sample-art?id=' + demoTitles.indexOf(item.name))
  }
})

test('demo disables local management even on loopback', (t) => {
  const before = { ...process.env }
  t.after(() => {
    for (const key of ['NEXT_PUBLIC_PLAYLOG_DEMO', 'PLAYLOG_LOCAL_SETTINGS']) {
      if (before[key] === undefined) delete process.env[key]
      else process.env[key] = before[key]
    }
  })
  process.env.PLAYLOG_LOCAL_SETTINGS = '1'
  process.env.NEXT_PUBLIC_PLAYLOG_DEMO = '1'
  assert.equal(localSettings(new Headers({ host: 'localhost:3000' })), false)
})
