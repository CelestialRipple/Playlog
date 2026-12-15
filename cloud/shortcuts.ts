import { currentApp, type AppEnv } from '../experiments/apple-presence/worker.ts'
import { db, digest, one, privateReply, Problem, random } from './secure.ts'
import type { Env } from './runtime.ts'
import type { AppEvent, AppSnapshot } from '../lib/types.ts'

type Device = AppEvent['device']
type Keys = Record<Device, string | null> & { shared: string | null }

// A missing device row preserves the previous shared key. An empty row explicitly disconnects it.
export function shortcutKeys(env: Env, uid: string) {
  return one<Keys>(
    env,
    `SELECT shortcut AS shared,
    (SELECT sealed FROM links WHERE uid=m.id AND provider='iPhone') AS iPhone,
    (SELECT sealed FROM links WHERE uid=m.id AND provider='Mac') AS Mac
    FROM members m WHERE id=? AND disabled=0`,
    uid,
  )
}
export function deviceStatus(keys: Keys | null) {
  const state = (device: Device) =>
    keys?.[device] ? 'personal' : keys?.[device] == null && keys?.shared ? 'shared' : 'off'
  return { iPhone: state('iPhone'), Mac: state('Mac') }
}

export async function manageShortcut(env: Env, uid: string, body: Record<string, unknown>) {
  const { device, operation } = body
  // Keep existing clients on the original endpoint during the transition.
  if (device === undefined && operation === undefined) {
    const token = random()
    await db(env, 'UPDATE members SET shortcut=? WHERE id=?', digest(token), uid).run()
    return privateReply({ token })
  }
  if (device !== 'iPhone' && device !== 'Mac') throw new Problem('请选择 iPhone 或 Mac。')
  const scoped: AppEnv = { CURRENT: env.CURRENT, appOwner: uid, appDevice: device }
  if (operation === 'check') {
    const response = await currentApp(scoped)
    if (!response.ok) throw new Problem('暂时无法完成，请稍后再试。', 503)
    const { appTimes } = (await response.json()) as AppSnapshot
    return privateReply({ at: appTimes?.[device] ?? null })
  }
  if (operation !== 'disconnect' && operation !== 'generate') throw new Problem('请选择连接操作。')
  const token = operation === 'generate' ? random() : null
  await db(
    env,
    `INSERT INTO links(uid,provider,sealed,changed) VALUES(?,?,?,?)
    ON CONFLICT(uid,provider) DO UPDATE SET sealed=excluded.sealed,changed=excluded.changed`,
    uid,
    device,
    token ? digest(token) : '',
    Date.now(),
  ).run()
  if (token) return privateReply({ token })
  await currentApp(scoped, null)
  return privateReply({ ok: true })
}
