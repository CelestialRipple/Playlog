import 'server-only'
import { demoMusic, demoMode } from './demo.ts'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { newest, type MusicLibrary, type Song } from './types.ts'

const folder = join(process.cwd(), '.data', 'music')
export function canShowMusic(local: boolean) {
  return local || process.env.PLAYLOG_SHARE_MUSIC === '1'
}

// Only the local, already filtered snapshot is read. Never invoke Music on a web request.
export async function readMusic(local: boolean): Promise<MusicLibrary> {
  if (demoMode) return demoMusic()
  if (!canShowMusic(local)) return { tracks: [] }
  try {
    const data: { importedAt?: string; tracks: (Song & { plays: number })[] } = JSON.parse(
      await readFile(join(folder, 'library.json'), 'utf8'),
    )
    const tracks = new Map<string, Song>()
    for (const t of data.tracks) {
      if (
        !t ||
        !/^song-[a-f0-9]{32}$/.test(t.id) ||
        typeof t.name !== 'string' ||
        !t.name.trim() ||
        !Number.isSafeInteger(t.plays) ||
        t.plays < 1 ||
        !Number.isFinite(Date.parse(t.date))
      )
        continue
      tracks.set(t.id, {
        kind: 'song',
        id: t.id,
        name: t.name,
        artist: typeof t.artist === 'string' ? t.artist : '未知艺人',
        album: typeof t.album === 'string' ? t.album : '',
        date: new Date(t.date).toISOString(),
        duration: Number.isFinite(t.duration) ? Math.max(0, Math.round(t.duration)) : 0,
        genre: typeof t.genre === 'string' ? t.genre : undefined,
        year: Number.isSafeInteger(t.year) ? t.year : undefined,
        cover:
          t.cover && /^\/api\/music\/cover\?id=[\da-f]{32}$/.test(t.cover) ? t.cover : undefined,
      })
    }
    return {
      tracks: newest([...tracks.values()]),
      importedAt:
        data.importedAt && Number.isFinite(Date.parse(data.importedAt))
          ? data.importedAt
          : undefined,
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT')
      console.warn('[playlog] 无法读取音乐历史快照')
    return { tracks: [] }
  }
}
export async function readArtwork(id: string) {
  if (demoMode) return null
  if (!/^[a-f0-9]{32}$/.test(id)) return null
  return readFile(join(folder, id + '.webp')).catch(() => null)
}
