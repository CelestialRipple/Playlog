import { trackKey, trackRecord, type Track } from './local-records.ts'

// Only read named scalar values from Tracks. Never copy playlists, file
// locations, account fields, comments, play counts or persistent IDs.
function* pairs(dict: Element) {
  let key = dict.firstElementChild
  while (key) {
    const value = key.nextElementSibling
    if (key.localName !== 'key' || !value) throw Error('音乐资料库 XML 结构不完整。')
    yield [key.textContent || '', value] as const
    key = value.nextElementSibling
  }
}
const fields = new Set([
  'Name',
  'Artist',
  'Album',
  'Genre',
  'Year',
  'Total Time',
  'Play Date UTC',
  'Play Count',
  'Podcast',
  'Movie',
  'TV Show',
  'Music Video',
  'Audiobook',
])
export function musicTracks(xml: string) {
  if (/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(xml)) throw Error('请直接选择从「音乐」导出的 XML。')
  const doc = new DOMParser().parseFromString(
    xml.replace(/<!DOCTYPE[^>]*>/i, ''),
    'application/xml',
  )
  const root = doc.documentElement
  if (
    root.localName !== 'plist' ||
    root.firstElementChild?.localName !== 'dict' ||
    doc.querySelector('parsererror')
  )
    throw Error('无法识别 Apple Music 资料库 XML。')
  const tracks = Array.from(pairs(root.firstElementChild)).find(([name]) => name === 'Tracks')?.[1]
  if (tracks?.localName !== 'dict') throw Error('XML 中没有音乐资料库，请重新导出。')
  const songs = new Map<string, Track>()
  let skipped = 0
  for (const [, dict] of pairs(tracks)) {
    if (dict.localName !== 'dict') continue
    const data: Record<string, string> = {}
    for (const [k, v] of pairs(dict)) {
      if (fields.has(k)) data[k] = v.localName === 'true' ? 'yes' : v.textContent?.trim() || ''
    }
    if (
      !data['Play Date UTC'] ||
      Number(data['Play Count']) === 0 ||
      data.Movie ||
      data.Podcast ||
      data['TV Show'] ||
      data['Music Video'] ||
      data.Audiobook
    ) {
      skipped++
      continue
    }
    try {
      const song = trackRecord({
        name: data.Name,
        artist: data.Artist || '未知艺人',
        album: data.Album || '',
        genre: data.Genre,
        year: Number(data.Year) || undefined,
        duration: Math.round(Number(data['Total Time'] || 0) / 1000),
        date: data['Play Date UTC'],
      })
      const key = trackKey(song)
      if ((songs.get(key)?.date || '') < song.date) songs.set(key, song)
    } catch {
      skipped++
    }
  }
  return { tracks: [...songs.values()].sort((a, b) => b.date.localeCompare(a.date)), skipped }
}
