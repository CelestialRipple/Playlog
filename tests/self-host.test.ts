import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync } from 'node:fs'
import { migrationSQL, deploymentConfig, publicSettings, localDb } from '../cloud/project.ts'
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

test('public mode leaves the editor closed even from localhost', (t) => {
  const before = process.env.PLAYLOG_LOCAL_SETTINGS
  t.after(() => {
    if (before === undefined) delete process.env.PLAYLOG_LOCAL_SETTINGS
    else process.env.PLAYLOG_LOCAL_SETTINGS = before
  })
  delete process.env.PLAYLOG_LOCAL_SETTINGS
  assert.equal(localSettings(new Headers({ host: 'localhost:3000' })), false)
  process.env.PLAYLOG_LOCAL_SETTINGS = '1'
  assert.equal(localSettings(new Headers({ host: 'localhost:3000' })), true)
  assert.equal(localSettings(new Headers({ host: 'playlog.example.org' })), false)
  assert.equal(
    localSettings(
      new Headers({ host: 'localhost:3000', 'x-forwarded-host': 'playlog.example.org' }),
    ),
    false,
  )
})
