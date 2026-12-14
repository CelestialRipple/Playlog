import { AsyncLocalStorage } from 'node:async_hooks'
import { createHash } from 'node:crypto'
import type { AppEnv } from '../experiments/apple-presence/worker.ts'
import type { Account } from '../lib/accounts.ts'
import { owner, seal, unseal, db, many } from './secure.ts'
import { sources, type Source } from '../lib/types.ts'

type Row = { k: string; value: string; updated: number }
interface Statement {
  bind(...values: (string | number)[]): Statement
  run(): Promise<unknown>
  first(): Promise<Row | null>
  all(): Promise<{ results: Row[] }>
}
export interface Env extends AppEnv {
  DB: { prepare(query: string): Statement }
  ASSETS: { fetch(req: Request): Promise<Response> }
  PLATFORMS?: string
  EPIC_PROFILE?: string
  SESSION_KEY?: string
}
export type Config = Record<Source, Account | null>
type Scope = {
  uid: string
  overrides: Set<Source>
  env: Env
  config: Config
  canRefresh: boolean
  session?: Promise<{ accessToken: string; refreshToken: string }>
  psnBinding?: string
  transient: Set<string>
  lookups: number
}
const state = new AsyncLocalStorage<Scope>()
export function within<T>(
  env: Env,
  canRefresh: boolean,
  fn: () => Promise<T>,
  uid = owner,
  links: LinkRow[] = [],
) {
  const config: Config = uid === owner ? JSON.parse(env.PLATFORMS || '{}') : {}
  // Optional owner-only bindings are superseded by per-user settings below.
  if (uid === owner && env.EPIC_PROFILE) {
    const profile = JSON.parse(env.EPIC_PROFILE)
    config.epic =
      profile && /^[a-f0-9]{32}$/i.test(profile.id) && typeof profile.secret === 'string'
        ? { id: profile.id, secret: profile.secret }
        : null
  }
  const overrides = new Set<Source>()
  for (const row of links) {
    if (!sources.includes(row.provider)) continue
    overrides.add(row.provider)
    config[row.provider] =
      row.sealed === ''
        ? null
        : unseal<Account | null>(env, 'provider/' + uid + '/' + row.provider, row.sealed)
  }
  return state.run(
    {
      uid,
      overrides,
      env,
      config,
      canRefresh,
      psnBinding: links.find((row) => row.provider === 'psn')?.sealed,
      transient: new Set(),
      lookups: 0,
    },
    fn,
  )
}
type LinkRow = { provider: Source; sealed: string }
export const linksFor = (env: Env, uid: string) =>
  many<LinkRow>(env, 'SELECT provider,sealed FROM links WHERE uid=?', uid)
export function storageKey(k: string) {
  const { uid } = scope()
  return uid === owner ? k : '@' + uid + '/' + k
}
export async function changeAccount(source: Source, account: Account | null | undefined) {
  const { env, uid, config, overrides } = scope()
  if (account === undefined) throw Error('Unsupported')
  const context = 'provider/' + uid + '/' + source
  const sealed = account ? seal(env, context, account) : ''
  await db(
    env,
    'INSERT INTO links (uid,provider,sealed,changed) VALUES(?,?,?,?) ON CONFLICT(uid,provider) DO UPDATE SET sealed=excluded.sealed,changed=excluded.changed',
    uid,
    source,
    sealed,
    Date.now(),
  ).run()
  if (source === 'psn') {
    scope().psnBinding = sealed
    const prior = config.psn
    if (
      prior &&
      (!account || prior.revision !== account.revision || prior.secret !== account.secret)
    ) {
      await db(
        env,
        'DELETE FROM shelf WHERE k=?',
        storageKey(keyFor('psn-session', prior.revision || prior.secret)),
      ).run()
    }
  }
  config[source] = account
  overrides.add(source)
}
export async function connectionInfo() {
  const cfg = scope().config
  return sources.map((source) => ({
    source,
    configured: !!cfg[source],
    ...(source === 'switch'
      ? { historyConnected: !!cfg.switch?.secret, online: !!cfg.switch?.id }
      : {}),
  }))
}
export function scope() {
  const current = state.getStore()
  if (!current) throw Error('Missing runtime context')
  return current
}
// Keep transient access tokens out of public responses and catalog caches.
export function protect(...values: (string | undefined)[]) {
  const active = state.getStore()
  if (active) for (const value of values) if (value) active.transient.add(value)
}
export async function accounts() {
  return scope().config
}
export async function localSteam() {
  return []
}
export function keyFor(source: string, account: string) {
  return source + '-' + createHash('sha256').update(account).digest('hex').slice(0, 16)
}
export async function lookup(k: string) {
  return scope()
    .env.DB.prepare('SELECT k,value,updated FROM shelf WHERE k=?')
    .bind(storageKey(k))
    .first()
}
export async function put(k: string, value: string, updated = Date.now()) {
  await scope()
    .env.DB.prepare(
      'INSERT INTO shelf (k,value,updated) VALUES (?,?,?) ON CONFLICT(k) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE excluded.updated >= shelf.updated',
    )
    .bind(storageKey(k), value, updated)
    .run()
}
export async function rows(keys: string[]) {
  const query =
    'SELECT k,value,updated FROM shelf WHERE k IN (' + keys.map(() => '?').join(',') + ')'
  const { results } = await scope()
    .env.DB.prepare(query)
    .bind(...keys.map(storageKey))
    .all()
  const prefix = storageKey('').length
  return new Map(results.map((r) => [r.k.slice(prefix), r]))
}

type Sample<T> = { value?: T; at?: number; stale?: boolean }
export async function readSnapshot<T>(key: string): Promise<Sample<T>> {
  const row = await lookup(key)
  return row ? { value: JSON.parse(row.value) as T, at: row.updated } : {}
}

// Detail and store lookups are restricted to games in this user's catalog.
export async function sample<T>(
  key: string,
  seconds: number,
  loader: (previous?: T) => Promise<T>,
  opts: { snapshot?: boolean; force?: boolean } = {},
): Promise<Sample<T>> {
  if (opts.snapshot && key.startsWith('store-')) return {}
  const previous = await readSnapshot<T>(key)
  if (opts.snapshot || (!opts.force && previous.at && previous.at + seconds * 1000 > Date.now()))
    return previous
  if (++scope().lookups > 24) return { ...previous, stale: true }
  try {
    const value = await loader(previous.value)
    const at = Date.now()
    await put(key, safeJSON(value), at)
    return { value, at }
  } catch {
    return { ...previous, stale: true }
  }
}

// Fail closed if an upstream ever echoes a credential in an ostensibly public field.
export function safeJSON(value: unknown) {
  const text = JSON.stringify(value)
  const { config, env, transient } = scope()
  const protectedValues = [
    ...transient,
    env.WRITE_KEY,
    env.READ_KEY,
    env.SESSION_KEY,
    ...Object.values(config).flatMap((a) => [a?.secret, a?.id, a?.revision]),
  ]
  if (
    protectedValues.some(
      (v) =>
        v &&
        v.length >= 8 &&
        (text.includes(v) ||
          text.includes(encodeURIComponent(v)) ||
          text.includes(JSON.stringify(v).slice(1, -1))),
    )
  )
    throw Error('Unsafe response')
  return text
}
