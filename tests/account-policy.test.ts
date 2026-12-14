import assert from 'node:assert/strict'
import { test } from 'node:test'
import { invitationUrl, publicPolicy, type Settings } from '../cloud/account/policy.ts'

test('guest settings expose only public fields, including an optional registration link', () => {
  const settings: Settings = {
    open: true,
    invite: true,
    inviteUrl: 'https://example.org/invite',
    keys: ['test-hash'],
    reusable: true,
    smtp: {
      username: 'sender',
      password: 'private',
      from: 'mail@example.org',
      host: 'smtp.example.org',
      port: 465,
    },
  }
  const expected = { open: true, invite: true, method: 'email', mailReady: true }
  assert.deepEqual(publicPolicy(settings, true), { ...expected, inviteUrl: settings.inviteUrl })
  assert.deepEqual(publicPolicy(settings, false), expected)
  for (const override of [{ open: false }, { invite: false }, { inviteUrl: undefined }]) {
    assert.equal('inviteUrl' in publicPolicy({ ...settings, ...override }, true), false)
  }
})

test('invitation links can be cleared and accept HTTPS without credentials', () => {
  assert.equal(invitationUrl('  '), undefined)
  assert.equal(invitationUrl(' https://example.org/quiz '), 'https://example.org/quiz')
  for (const invalid of [
    'http://example.org',
    '/quiz',
    'https://sender@example.org',
    'javascript:void(0)',
  ]) {
    assert.throws(() => invitationUrl(invalid))
  }
})
