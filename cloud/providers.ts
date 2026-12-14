import { connect, InvalidConnection } from '../lib/connections.ts'
import { connectHistory, startHistory } from '../lib/nintendo-history.ts'
import { sources } from '../lib/types.ts'
import { changeAccount, scope, type Env } from './runtime.ts'
import { refreshHistory } from './catalog-sync.ts'
import { cancelScan, drainScan, queueProgress, scanStatus, supported } from './progress.ts'
import { db, limit, field, mac, one, privateReply, Problem, seal, unseal } from './secure.ts'

export async function manageConnection(
  env: Env,
  uid: string,
  body: Record<string, unknown>,
  ctx: { waitUntil(task: Promise<unknown>): void },
) {
  const source = sources.find((v) => v === body.source)
  const action = field(body.operation)
  if (!source) throw new Problem('未知平台。')
  if (action === 'achievement-status' || action === 'repair-achievements') {
    if (!supported(source) || !scope().config[source]) throw new Problem('请先连接此平台。')
    if (action === 'repair-achievements') {
      await limit(env, 'repair:' + uid + ':' + source, 1, 5 * 60000)
      await queueProgress(source, true)
      ctx.waitUntil(drainScan(env, { uid, provider: source }))
    }
    return privateReply({ ok: true, report: await scanStatus(source) })
  }
  if (action === 'refresh-history') {
    const account = scope().config[source]
    if (!account) throw new Problem('请先连接此平台。')
    if (source === 'switch' && !account.secret)
      throw new Problem('请先连接 Nintendo Store 游玩历史。')
    await limit(env, 'manual:' + uid + ':' + source, 1, 30000)
    try {
      await refreshHistory(source, true)
      await queueProgress(source)
    } catch {
      throw new Problem('本次历史同步未完成，已保留上次记录。请检查连接后重试。', 502)
    }
    return privateReply({ ok: true })
  }
  try {
    if (source === 'switch' && (action === 'start-history' || action === 'save-history')) {
      const store = new Map<string, { verifier: string; expires: number }>()
      const key = 'pkce:' + mac(env, uid)
      if (action === 'start-history') {
        const url = startHistory(store)
        const [entry] = store
        await db(
          env,
          'INSERT OR REPLACE INTO tickets(k,v,expires) VALUES(?,?,?)',
          key,
          seal(env, key, entry),
          entry[1].expires,
        ).run()
        return privateReply({ url })
      }
      const row = await one<{ v: string }>(
        env,
        'DELETE FROM tickets WHERE k=? AND expires>? RETURNING v',
        key,
        Date.now(),
      )
      if (!row) throw new Problem('授权已过期，请重新生成链接。')
      const [state, value] = unseal<[string, { verifier: string; expires: number }]>(
        env,
        key,
        row.v,
      )
      store.set(state, value)
      await changeAccount('switch', await connectHistory(body.secret, scope().config.switch, store))
    } else {
      if (
        !['save', 'disconnect', 'test'].includes(action) &&
        !(action === 'remove-history' && source === 'switch')
      )
        throw new Problem('无效的连接操作。')
      await connect({ source, action, id: body.id, secret: body.secret, psnMethod: body.psnMethod })
    }
    if (action === 'disconnect' && supported(source)) await cancelScan(source)
    if (action === 'save' || action === 'save-history') {
      await queueProgress(source)
      ctx.waitUntil(refreshHistory(source).catch(() => {}))
    }
    return privateReply({ ok: true })
  } catch (e) {
    if (e instanceof Problem) throw e
    if (e instanceof InvalidConnection) throw new Problem(e.message)
    throw new Problem('平台验证未完成，请检查授权后重试。', 502)
  }
}
