import { steamOwnedIds } from './catalog.ts'
import { queueProgress } from './progress.ts'
import {
  keyFor,
  linksFor,
  lookup,
  safeJSON,
  scope,
  storageKey,
  within,
  type Env,
} from './runtime.ts'
import { digest, limit, one, privateReply, Problem, readInput, type Member } from './secure.ts'
import { catalogGame } from '../lib/epic-files.ts'
import {
  maxImportBytes,
  maxRecords,
  mergePlays,
  mergeSongs,
  steamRecord,
  trackKey,
  trackRecord,
  type LocalSource,
} from '../lib/local-records.ts'
import type { Game } from '../lib/types.ts'
import type { SteamPlay } from '../lib/steam-import.ts'

function merge(source: LocalSource, previous: string, entries: unknown[], owned: Set<string>) {
  const list = JSON.parse(previous)
  if (source === 'steam') {
    const plays = entries
      .map((v) => steamRecord(v as SteamPlay))
      .filter((p) => !owned.has('steam-' + p.appid))
    if (!plays.length) throw new Problem('这些记录已在 Steam 在线库中。')
    return mergePlays(list, plays)
  }
  if (source === 'music') {
    const songs = entries.map((v) => {
      const song = trackRecord(v as Parameters<typeof trackRecord>[0])
      return { ...song, kind: 'song' as const, id: 'song-' + digest(trackKey(song)).slice(0, 32) }
    })
    return mergeSongs(list, songs)
  }
  const games = new Map<string, Game>((list as Game[]).map((v) => [v.id, v]))
  for (const entry of entries) {
    const game = catalogGame(entry as Game)
    const old = games.get(game.id)
    games.set(game.id, {
      ...game,
      cover: game.cover ?? old?.cover,
      banner: game.banner ?? old?.banner,
      facts: { ...old?.facts, ...game.facts },
    })
  }
  return [...games.values()]
}

const changed = () => new Problem('账号、可见性或资料已更新，请重新预览。', 409)
export async function importRequest(
  req: Request,
  env: Env,
  user: (Member & { hasPassword: number }) | null,
) {
  if (!user) throw new Problem('请先登录。', 401)
  if (user.role === 'admin' && !user.hasPassword) throw new Problem('请先创建管理员密码。', 403)
  await limit(env, 'import:' + user.id, 30, 60000)
  const body = await readInput(req, maxImportBytes)
  if (body.uid !== user.id || body.published !== !!user.published) throw changed()
  const { source, action } = body
  if (
    (source !== 'steam' && source !== 'epic' && source !== 'music') ||
    (action !== 'prepare' && action !== 'save')
  )
    throw new Problem('请选择导入来源。')
  return within(
    env,
    true,
    async () => {
      const id = source === 'music' ? user.id : scope().config[source]?.id
      if (!id) throw new Problem('请先连接对应的游戏平台。')
      const key =
        source === 'music'
          ? 'music-import'
          : keyFor(source === 'steam' ? 'import-steam' : 'epic-launcher', id)
      const binding = digest(id.toLowerCase())
      const [previous, owned] = await Promise.all([
        lookup(key),
        source === 'steam' ? steamOwnedIds() : [],
      ])
      const version = previous?.updated ?? 0
      if (action === 'prepare') {
        const folder = source === 'steam' ? String(BigInt(id) - 76561197960265728n) : undefined
        const known =
          source === 'steam' && previous
            ? (JSON.parse(previous.value) as SteamPlay[]).map(({ appid, name, category }) => ({
                appid,
                name,
                category,
              }))
            : undefined
        return privateReply({ binding, version, folder, owned, known })
      }
      if (body.binding !== binding || body.version !== version) throw changed()
      if (!Array.isArray(body.entries) || !body.entries.length || body.entries.length > maxRecords)
        throw new Problem('请检查导入数量。')
      let json, total
      try {
        const list = merge(source, previous?.value ?? '[]', body.entries, new Set(owned))
        total = list.length
        json = safeJSON(list)
      } catch (e) {
        if (e instanceof Problem) throw e
        throw new Problem('记录格式或内容不适合公开，未保存。请检查预览。')
      }
      if (total > maxRecords || new TextEncoder().encode(json).length > 1_750_000)
        throw new Problem('合并后的本机记录超过容量，请减少条目。', 413)
      // Two tabs must not silently overwrite each other's selections.
      const at = Math.max(Date.now(), version + 1)
      const saved = await one(
        env,
        'INSERT INTO shelf(k,value,updated) VALUES(?,?,?) ON CONFLICT(k) DO UPDATE SET value=excluded.value,updated=excluded.updated WHERE shelf.updated=? RETURNING updated',
        storageKey(key),
        json,
        at,
        version,
      )
      if (!saved) throw changed()
      if (source === 'steam') await queueProgress('steam').catch(() => {})
      return privateReply({ ok: true, total })
    },
    user.id,
    await linksFor(env, user.id),
  )
}
