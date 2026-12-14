import { Buffer } from 'node:buffer'
import {
  invitationBlockLimit,
  invitationCountLimit,
  invitationFileLimit,
} from '../lib/registration.ts'
import { db, field, many, one, privateReply, Problem, random, seal, unseal } from './secure.ts'
import type { Env } from './runtime.ts'

type Block = { key: string; first: string; last: string; count: number; bytes: number }
export type InvitationList = Block[]
const receipt = 'invite-upload'
const invalid = () => new Problem('注册码文件不完整或已过期，请重新选择并保存。')

// Only an authenticated administrator can stage blocks. Until the final policy
// write, they are inaccessible to registration and expire with other tickets.
export async function stageInvitations(env: Env, raw: unknown) {
  if (typeof raw !== 'string' || !raw || Buffer.byteLength(raw) > invitationBlockLimit)
    throw invalid()
  const codes = raw.split('\n')
  for (let i = 0; i < codes.length; i++) {
    const code = codes[i]
    if (code.length < 6 || field(code) !== code || (i > 0 && codes[i - 1] >= code)) throw invalid()
  }
  const key = 'invite-file:' + random()
  const block: Block = {
    key,
    first: codes[0],
    last: codes[codes.length - 1],
    count: codes.length,
    bytes: Buffer.byteLength(raw),
  }
  await db(
    env,
    'INSERT INTO tickets(k,v,expires) VALUES(?,?,?)',
    key,
    seal(env, key, raw),
    Date.now() + 3600000,
  ).run()
  return privateReply({ receipt: seal(env, receipt, block) })
}

export function readInvitationList(env: Env, receipts: unknown): InvitationList {
  if (!Array.isArray(receipts) || !receipts.length || receipts.length > 48) throw invalid()
  const blocks: Block[] = []
  let count = 0,
    bytes = 0
  for (const value of receipts) {
    let block: Block
    try {
      block = unseal<Block>(env, receipt, field(value, 4096))
    } catch {
      throw invalid()
    }
    count += block.count
    bytes += block.bytes
    if (
      count > invitationCountLimit ||
      bytes > invitationFileLimit ||
      (blocks.length && blocks[blocks.length - 1].last >= block.first)
    )
      throw invalid()
    blocks.push(block)
  }
  return blocks
}

// Publish settings and all encrypted blocks in one SQLite statement. A failed,
// partial or expired upload cannot displace the previous active list.
export async function publishInvitations(env: Env, list: InvitationList, settings: string) {
  const keys = JSON.stringify(list.map((block) => block.key))
  const saved = await many<{ k: string }>(
    env,
    'WITH ready AS (SELECT k FROM tickets WHERE k IN (SELECT value FROM json_each(?)) AND expires>?), ' +
      'complete AS (SELECT 1 FROM (SELECT COUNT(*) AS n FROM ready) WHERE n=?) ' +
      "INSERT OR REPLACE INTO site(k,v) SELECT 'settings',? FROM complete " +
      'UNION ALL SELECT k,v FROM tickets WHERE k IN (SELECT k FROM ready) AND EXISTS (SELECT 1 FROM complete) RETURNING k',
    keys,
    Date.now(),
    list.length,
    settings,
  )
  if (!saved.length) throw invalid()
  await db(env, 'DELETE FROM tickets WHERE k IN (SELECT value FROM json_each(?))', keys).run()
}

export async function matchesInvitation(env: Env, list: InvitationList | undefined, code: string) {
  const block = list?.find((b) => code >= b.first && code <= b.last)
  if (!block) return false
  const row = await one<{ v: string }>(env, 'SELECT v FROM site WHERE k=?', block.key)
  return !!row && unseal<string>(env, block.key, row.v).split('\n').includes(code)
}
