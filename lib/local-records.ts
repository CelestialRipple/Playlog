import type { Game, Song } from './types.ts'
import type { SteamPlay } from './steam-import.ts'

export type LocalSource = 'steam' | 'epic' | 'music'
export type Track = Pick<Song, 'name' | 'artist' | 'album' | 'duration' | 'genre' | 'year' | 'date'>
export type LocalRecord = Track | SteamPlay | Game
export type ImportInfo = {
  binding: string
  version: number
  folder?: string
  owned?: string[]
  known?: Pick<SteamPlay, 'appid' | 'name' | 'category'>[]
}
export const maxImportBytes = 1_400_000
export const maxRecords = 5000

function text(s: unknown, max = 320) {
  if (
    typeof s !== 'string' ||
    s.length > max ||
    /[\p{Cc}]|(?:^|\s)(?:file:|https?:|\/Users\/|[a-z]:\\)|egk_live_|bearer\s|\S+@\S+\.\S+/iu.test(
      s,
    )
  )
    throw Error('记录包含无效文本。')
  return s.trim()
}
function number(value: number, max: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > max) throw Error('数值无效。')
  return value
}

export function steamRecord(v: SteamPlay): SteamPlay {
  const appid = number(v.appid, 2147483647)
  const minutes = number(v.minutes, 52_600_000)
  const name = text(v.name)
  if (
    !appid ||
    !minutes ||
    !name ||
    !['游戏', '试玩版', '工具或应用', '工具试玩版', '测试版', '序章'].includes(v.category)
  )
    throw Error('游戏记录无效。')
  return {
    appid,
    minutes,
    name,
    category: v.category,
    software: v.category.startsWith('工具'),
    last: v.last == null ? undefined : number(v.last, Date.now() / 1000 + 86400),
  }
}
export function trackKey(t: Track) {
  return JSON.stringify([t.name, t.artist, t.album]).normalize('NFC').toLowerCase()
}
export function trackRecord(t: Track): Track {
  const name = text(t.name)
  const time = typeof t.date === 'string' && t.date.length <= 32 ? Date.parse(t.date) : NaN
  if (!name || !Number.isFinite(time) || time <= 0 || time > Date.now() + 86400000)
    throw Error('歌曲播放日期无效。')
  return {
    name,
    artist: text(t.artist) || '未知艺人',
    album: text(t.album),
    date: new Date(time).toISOString(),
    duration: number(t.duration, 604800),
    genre: t.genre ? text(t.genre, 160) : undefined,
    year: t.year ? number(t.year, 9999) : undefined,
  }
}
export function mergePlays(previous: SteamPlay[], incoming: SteamPlay[]) {
  const map = new Map(previous.map((v) => [v.appid, v]))
  for (const row of incoming) {
    const old = map.get(row.appid)
    const metadata = old && /^Steam App \d+$/.test(row.name) ? old : row
    map.set(row.appid, {
      ...metadata,
      minutes: Math.max(old?.minutes || 0, row.minutes),
      last: Math.max(old?.last || 0, row.last || 0) || undefined,
    })
  }
  return [...map.values()]
}
export function mergeSongs(previous: Song[], incoming: Song[]) {
  const list = new Map(previous.map((t) => [trackKey(t), t]))
  for (const song of incoming) {
    const key = trackKey(song)
    const old = list.get(key)
    if (!old) list.set(key, song)
    else if (song.date >= old.date)
      list.set(key, { ...old, ...song, id: old.id, cover: old.cover || song.cover })
  }
  return [...list.values()].sort((a, b) => b.date.localeCompare(a.date))
}
