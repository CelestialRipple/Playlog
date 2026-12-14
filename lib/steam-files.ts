import type { SteamApp } from './games.ts'

// Read only the playtime fields under this user's Software/Valve/Steam/apps.
// Do not persist the VDF itself or copy arbitrary app preferences into the feed.
export function clientTimes(text: string) {
  const path: string[] = []
  const apps = new Map<number, SteamApp>()
  let group = ''
  for (const line of text.split(/\r?\n/)) {
    const value = line.trim()
    if (value === '{') {
      path.push(group)
      group = ''
      continue
    }
    if (value === '}') {
      path.pop()
      continue
    }
    const key = value.match(/^"([^"]+)"$/)
    if (key) {
      group = key[1].toLowerCase()
      continue
    }
    if (
      path.length !== 6 ||
      path[0] !== 'userlocalconfigstore' ||
      path[1] !== 'software' ||
      path[2] !== 'valve' ||
      path[3] !== 'steam' ||
      path[4] !== 'apps' ||
      !/^\d+$/.test(path[5])
    )
      continue
    const match = value.match(
      /^"(Playtime|LastPlayed|Playtime2wks|PlaytimeDisconnected)"\s+"(\d+)"$/i,
    )
    if (!match) continue
    const appid = Number(path[5])
    if (!appid || appid > 2147483647) continue
    const record = apps.get(appid) || { appid }
    const n = Number(match[2])
    if (!Number.isSafeInteger(n) || n < 0) continue
    switch (match[1].toLowerCase()) {
      case 'playtime':
        record.playtime_forever = n
        break
      case 'lastplayed':
        if (n <= Date.now() / 1000 + 86400) record.rtime_last_played = n
        break
      case 'playtime2wks':
        record.playtime_2weeks = n
        break
      case 'playtimedisconnected':
        record.playtime_disconnected = n
        break
    }
    apps.set(appid, record)
  }
  return [...apps.values()].filter((g) => g.playtime_forever && g.playtime_forever > 0)
}

// Steam client appinfo v41 stores key names as indices. Only use common/name
// and common/type for games with recorded playtime on this account.
export function localMetadata(buffer: Uint8Array, apps: SteamApp[]) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  const utf8 = new TextDecoder()
  if (buffer.length < 16 || view.getUint32(0, true) !== 0x07564429) return
  const table = Number(view.getBigUint64(8, true))
  if (table < 16 || table > buffer.length - 4) return
  const keys = utf8.decode(buffer.subarray(table + 4)).split('\0')
  const ids = new Map(apps.map((g) => [g.appid, g]))
  const tag = (name: string, type: number) => {
    const header = new Uint8Array(5)
    header[0] = type
    new DataView(header.buffer).setInt32(1, keys.indexOf(name), true)
    return header
  }
  const common = tag('common', 0),
    name = tag('name', 1),
    type = tag('type', 1)
  let pos = 16
  while (pos + 8 < table) {
    const id = view.getUint32(pos, true),
      size = view.getUint32(pos + 4, true)
    if (!id || !size || pos + 8 + size > table) break
    const game = ids.get(id)
    const payload = buffer.subarray(pos + 8 + 60, pos + 8 + size)
    pos += 8 + size
    if (!game) continue
    function locate(key: Uint8Array, offset = 0, end = payload.length) {
      for (let i = offset; i <= Math.min(end, payload.length - key.length); i++) {
        if (payload[i] === key[0] && key.every((v, j) => v === payload[i + j])) return i
      }
      return -1
    }
    const start = locate(common)
    if (start < 0) continue
    function field(key: Uint8Array) {
      const offset = locate(key, start + 5, start + 1024)
      if (offset < 0 || offset - start > 1024) return
      const end = payload.indexOf(0, offset + 5)
      if (end <= offset + 5 || end - offset > 512) return
      return utf8.decode(payload.subarray(offset + 5, end)).trim()
    }
    game.name = field(name)
    game.appType = field(type)?.toLowerCase()
  }
}
