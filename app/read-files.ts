import { browserText } from '../lib/i18n.ts'
import { readEpicFiles } from '../lib/epic-files.ts'
import { clientTimes, localMetadata } from '../lib/steam-files.ts'
import { steamPlays } from '../lib/steam-import.ts'
import { musicTracks } from '../lib/music-xml.ts'
import {
  steamRecord,
  type LocalSource,
  type LocalRecord,
  type ImportInfo,
} from '../lib/local-records.ts'

export type Preview = { entries: LocalRecord[]; checked: number[]; note: string }
function all(entries: LocalRecord[], note: string): Preview {
  return { entries, note, checked: entries.map((_, i) => i) }
}
export async function readFiles(
  source: LocalSource,
  files: File[],
  info: ImportInfo,
): Promise<Preview> {
  const tr = browserText()

  const [file, other] = files
  if (source === 'music') {
    const { tracks, skipped } = musicTracks(await file.text())
    return all(
      tracks,
      tr('仅导入有播放日期的音乐，跳过 ') + skipped + tr(' 条。不会上传音频、播放次数或文件路径。'),
    )
  }
  if (source === 'epic') {
    const { account, games, matched, skipped } = readEpicFiles(
      new Uint8Array(await file.arrayBuffer()),
      await other.text(),
    )
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(account))
    const hash = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
    if (hash !== info.binding) throw Error('离线索引与已连接的 Epic 账号不匹配。')
    const entries = games.sort((a, b) => Number(matched.has(b.id)) - Number(matched.has(a.id)))
    return {
      entries,
      checked: entries.flatMap((g, i) => (matched.has(g.id) ? [i] : [])),
      note:
        tr('离线索引匹配 ') +
        matched.size +
        tr(' 款。其余 ') +
        (games.length - matched.size) +
        tr(' 款来自共用缓存，可能属于其他账号，请核对后勾选。') +
        (skipped ? tr('另跳过 ') + skipped + tr(' 款名称异常的游戏。') : ''),
    }
  }
  const apps = clientTimes(await file.text())
  if (!apps.length) throw Error('未读到有效游玩时长。请检查账号目录，退出 Steam 后重新选择。')
  if (other) localMetadata(new Uint8Array(await other.arrayBuffer()), apps)
  const plays = steamPlays(
    apps,
    (info.owned || []).map((id) => ({ id })),
    [],
  )
  const known = new Map(info.known?.map((g) => [g.appid, g]))
  const entries = plays.flatMap((v) => {
    try {
      const saved = known.get(v.appid)
      return [steamRecord(saved && v.name === 'Steam App ' + v.appid ? { ...v, ...saved } : v)]
    } catch {
      return []
    }
  })
  const missing = entries.filter((g) => g.name.startsWith('Steam App ')).length
  return all(
    entries,
    tr('本机有时长的记录 ') +
      apps.length +
      tr(' 条，已排除在线库内项目和无效条目。') +
      (missing
        ? missing +
          tr(' 条缺少名称，暂用 App ID 显示。') +
          (other ? '' : tr('可重选并添加 appinfo.vdf。'))
        : '') +
      tr('无法判定每款游戏的许可来源。'),
  )
}
