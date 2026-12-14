'use client'
import { useT } from './language'
import { browserText } from '../lib/i18n'
import { useEffect, useState, useRef } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  FolderOpen,
  UploadCloud,
  FileCheck2,
  Copy,
  Search,
} from 'lucide-react'
import type { Preview } from './read-files'
import {
  maxImportBytes,
  maxRecords,
  type ImportInfo,
  type LocalRecord,
  type LocalSource,
} from '../lib/local-records'

type Props = { uid: string; published: boolean; source: LocalSource }
type Picker = { name: string; pattern: RegExp; max: number; directory?: string; optional?: boolean }
const descriptions = {
  steam: '补充家庭共享等库外游玩记录',
  epic: '补充启动器里的游戏',
  music: '导入 Apple Music 播放历史',
}
function fields(source: LocalSource, folder: string | undefined, windows: boolean): Picker[] {
  const tr = browserText()

  const steam = windows ? 'C:/Program Files (x86)/Steam' : '~/Library/Application Support/Steam'
  const epic = windows
    ? '%LOCALAPPDATA%/EpicGamesLauncher'
    : '~/Library/Application Support/Epic/EpicGamesLauncher'
  const path = (value: string) => (windows ? value.replaceAll('/', '\\') : value)
  switch (source) {
    case 'steam':
      return [
        {
          name: 'localconfig.vdf',
          pattern: /^localconfig\.vdf$/i,
          max: 32,
          directory: path(steam + '/userdata/' + folder + '/config'),
        },
        {
          name: 'appinfo.vdf',
          pattern: /^appinfo\.vdf$/i,
          max: 256,
          directory: path(steam + '/appcache'),
          optional: true,
        },
      ]
    case 'epic':
      return [
        {
          name: tr('OC_账号ID.dat'),
          pattern: /^OC_[a-f0-9]{32}\.dat$/i,
          max: 8,
          directory: path(epic + '/Saved/Data'),
        },
        {
          name: 'catcache.bin',
          pattern: /^catcache\.bin$/i,
          max: 32,
          directory: path(
            (windows ? '%PROGRAMDATA%/Epic/EpicGamesLauncher' : epic) + '/Data/Catalog',
          ),
        },
      ]
    case 'music':
      return [{ name: tr('资料库 XML'), pattern: /\.xml$/i, max: 48 }]
  }
}

async function request(
  options: Props,
  action: 'prepare' | 'save',
  extra?: Record<string, unknown>,
) {
  const tr = browserText()

  const body = JSON.stringify({ ...options, action, ...extra })
  if (new TextEncoder().encode(body).length > maxImportBytes)
    throw Error('选中记录过多，请减少导入数量。')
  const response = await fetch('/api/import', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'X-Playlog': '1' },
    body,
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error || tr('导入失败，请重试。'))
  return data
}
function Choose({
  field,
  file,
  onPick,
  busy,
}: {
  field: Picker
  file?: File
  onPick: (file: File) => void
  busy: boolean
}) {
  const tr = useT()

  const picker = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState('')
  const path = field.directory
  return (
    <div className="local-pick">
      <div>
        <input
          hidden
          type="file"
          ref={picker}
          aria-label={field.name}
          accept={field.directory ? undefined : '.xml'}
          onChange={(e) => {
            const selected = e.target.files?.[0]
            e.target.value = ''
            if (selected) onPick(selected)
          }}
        />
        <button
          className="port-secondary"
          type="button"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          {file ? <FileCheck2 size={17} /> : <FolderOpen size={17} />}
          {file ? tr('重选') : tr('选择')} {field.name}
        </button>
        <small>
          {file
            ? tr('已选择 · ') + Math.ceil(file.size / 1024) + ' KB'
            : field.optional
              ? tr('可选 · 补充游戏名和分类')
              : tr('必选')}
        </small>
      </div>
      {path && (
        <div>
          <code>{path}</code>
          <button
            className="local-plain"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(path)
                setNotice(tr('已复制'))
              } catch {
                setNotice(tr('请手动复制'))
              }
              setTimeout(() => setNotice(''), 2000)
            }}
          >
            <Copy size={13} />
            {notice || tr('复制目录')}
          </button>
        </div>
      )}
    </div>
  )
}

function detail(entry: LocalRecord, matched: boolean) {
  const tr = browserText()

  if ('artist' in entry)
    return [entry.artist, entry.album, new Date(entry.date).toLocaleDateString(tr.locale)]
      .filter(Boolean)
      .join(' · ')
  if ('appid' in entry)
    return [
      entry.category && tr(entry.category),
      entry.minutes + tr(' 分钟'),
      entry.last ? new Date(entry.last * 1000).toLocaleDateString(tr.locale) : null,
    ]
      .filter(Boolean)
      .join(' · ')
  return [matched ? tr('索引匹配') : tr('共用缓存'), entry.facts?.支持平台]
    .filter(Boolean)
    .join(' · ')
}

function Review({
  preview,
  busy,
  publish,
  reset,
  options,
}: {
  preview: Preview
  busy: boolean
  publish: (entries: LocalRecord[]) => void
  reset: () => void
  options: Props
}) {
  const tr = useT()

  const initial = new Set(preview.checked)
  const [selected, select] = useState(initial)
  const [term, search] = useState('')
  const [page, show] = useState(0)
  const list = preview.entries
  const matches = list.flatMap((entry, i) =>
    !term ||
    [entry.name, detail(entry, initial.has(i))]
      .join(' ')
      .toLowerCase()
      .includes(term.trim().toLowerCase())
      ? [i]
      : [],
  )
  const size = 24
  const count = selected.size
  return (
    <div className="local-review">
      <h3>
        {tr('导入预览')}{' '}
        <span>
          {tr('已选')} {count} / {list.length}
        </span>
      </h3>
      <p>{tr(preview.note)}</p>
      <div className="local-search">
        <Search aria-hidden size={16} />
        <input
          type="search"
          placeholder={tr('搜索这次读取的记录')}
          aria-label={tr('搜索这次读取的记录')}
          value={term}
          onChange={(e) => {
            search(e.target.value)
            show(0)
          }}
        />
      </div>
      <div className="local-tools">
        <button
          className="local-plain"
          disabled={busy}
          onClick={() => select(new Set([...selected, ...matches]))}
        >
          {term ? tr('全选搜索结果') : tr('全选')}
        </button>
        <button className="local-plain" disabled={busy} onClick={() => select(new Set())}>
          {tr('清空选择')}
        </button>
        {options.source === 'epic' && (
          <button className="local-plain" disabled={busy} onClick={() => select(initial)}>
            {tr('只选索引匹配')}
          </button>
        )}
      </div>
      <ul key={page + ':' + term} className="local-list">
        {matches.slice(page * size, (page + 1) * size).map((i) => {
          const entry = list[i]
          return (
            <li key={i}>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selected.has(i)}
                  onChange={(e) => {
                    const next = new Set(selected)
                    if (e.target.checked) next.add(i)
                    else next.delete(i)
                    select(next)
                  }}
                />
                <span>
                  {entry.name}
                  <small>{detail(entry, initial.has(i))}</small>
                </span>
              </label>
            </li>
          )
        })}
        {!matches.length && <li>{tr('没有匹配的记录')}</li>}
      </ul>
      {matches.length > size && (
        <div className="local-tools">
          <button disabled={!page} className="local-plain" onClick={() => show(page - 1)}>
            {tr('上一页')}
          </button>
          {page + 1} / {Math.ceil(matches.length / size)}
          <button
            disabled={(page + 1) * size >= matches.length}
            className="local-plain"
            onClick={() => show(page + 1)}
          >
            {tr('下一页')}
          </button>
        </div>
      )}
      <p className="local-owner">
        {tr('将合并至 @')}
        {options.uid} {tr('的')}
        {options.published ? tr('公开主页，访客可见') : tr('私密主页，仅自己可见')}
        {tr('。未勾选的已有记录会保留。')}
        {count > maxRecords && tr('单次最多选择 ') + maxRecords + tr(' 条。')}
      </p>
      <div className="local-tools">
        <button
          className="port-primary"
          disabled={busy || !count || count > maxRecords}
          onClick={() => publish(list.filter((_, i) => selected.has(i)))}
        >
          <UploadCloud size={17} />
          {busy ? tr('正在导入…') : tr('确认导入 ') + count + tr(' 条')}
        </button>
        <button disabled={busy} className="local-plain" onClick={reset}>
          {tr('取消并重选')}
        </button>
      </div>
    </div>
  )
}

function ImportSteps(props: Props) {
  const tr = useT()

  const { source, uid, published } = props
  const [info, setInfo] = useState<ImportInfo>()
  const [windows, setWindows] = useState(() => /Win/.test(navigator.platform))
  const [files, setFiles] = useState<File[]>([])
  const [preview, show] = useState<Preview>()
  const [busy, setBusy] = useState(false)
  const [error, report] = useState('')
  const [total, done] = useState<number>()
  const [attempt, reload] = useState(0)
  const [confirmed, confirm] = useState(false)
  useEffect(() => {
    let stopped = false
    request({ source, uid, published }, 'prepare')
      .then((r) => {
        if (!stopped) setInfo(r)
      })
      .catch(() => {
        if (!stopped) report('无法读取账号信息，请刷新页面后重试。')
      })
    return () => {
      stopped = true
    }
  }, [source, uid, published, attempt])
  const reset = () => {
    setFiles([])
    report('')
    show(undefined)
    done(undefined)
    confirm(false)
    setInfo(undefined)
    reload((v) => v + 1)
  }
  const pickers = fields(source, info?.folder, windows)
  const ready =
    pickers.every((f, i) => f.optional || !!files[i]) && (source !== 'steam' || confirmed)
  const pick = (file: File, i: number) => {
    const field = pickers[i]
    const next = files.slice()
    delete next[i]
    if (!field.pattern.test(file.name))
      report(tr('文件名不匹配，请选择 ') + field.name + (tr.en ? '.' : '。'))
    else if (!file.size || file.size > field.max * 1024 * 1024)
      report(tr('请选择非空且不超过 ') + field.max + tr(' MB 的文件。'))
    else {
      next[i] = file
      report('')
    }
    setFiles(next)
    if (!i) confirm(false)
  }
  const parse = async () => {
    if (!ready || !info) return
    setBusy(true)
    report('')
    try {
      const { readFiles } = await import('./read-files')
      const result = await readFiles(source, files, info)
      if (result.entries.length) {
        setFiles([])
        show(result)
      } else
        report(source === 'steam' ? tr('没有可补充的游玩记录。') : tr('没有找到带播放日期的音乐。'))
    } catch (e) {
      report(
        e instanceof Error && /^[\u4e00-\u9fff]|^Epic /.test(e.message)
          ? e.message
          : tr('无法读取，请核对文件格式和版本。'),
      )
    } finally {
      setBusy(false)
    }
  }
  const save = async (entries: LocalRecord[]) => {
    setBusy(true)
    report('')
    try {
      const result = await request(props, 'save', {
        binding: info?.binding,
        version: info?.version,
        entries,
      })
      done(result.total)
      show(undefined)
    } catch (e) {
      report(
        e instanceof Error && /^[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : tr('保存失败，请稍后重试。'),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="local-steps">
      {total != null ? (
        <div role="status">
          <p>
            <Check size={16} /> {tr('已合并至 @')}
            {uid}
            {tr('，本机导入的记录共')} {total} {tr('条。')}
          </p>
          <div className="local-tools">
            <a href={'/u/' + uid + (source === 'music' ? '#music' : '#games-' + source)}>
              {tr('查看')}
              {source === 'music' ? tr('音乐') : tr('游戏库')}
              <ArrowUpRight size={15} />
            </a>
            <button className="local-plain" onClick={reset}>
              {tr('继续导入')}
            </button>
          </div>
        </div>
      ) : preview ? (
        <Review options={props} preview={preview} busy={busy} publish={save} reset={reset} />
      ) : info ? (
        <>
          {source === 'music' ? (
            <p>
              {tr(
                '在 Mac 的「音乐」中选择「文件 → 资料库 → 导出资料库」，保存 XML 后在这里选择。只读取有播放日期的歌曲。',
              )}
            </p>
          ) : (
            <>
              <div className="local-tools">
                {['macOS', 'Windows'].map((name, i) => (
                  <button
                    key={name}
                    disabled={busy}
                    aria-pressed={!!i === windows}
                    className="local-plain"
                    onClick={() => setWindows(!!i)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <p>
                {source === 'steam'
                  ? tr('退出 Steam，按下方账号目录选择文件。')
                  : tr(
                      '在 Epic 启动器打开游戏库，等加载完成后退出，再选择同一份缓存中的两个文件。',
                    )}
                {windows
                  ? tr('在文件窗口地址栏粘贴目录，安装位置可能不同。')
                  : tr('在文件窗口按 ⇧⌘G，粘贴目录即可前往。')}
              </p>
            </>
          )}
          {pickers.map((field, i) => (
            <Choose
              busy={busy}
              key={field.name}
              file={files[i]}
              field={field}
              onPick={(file) => pick(file, i)}
            />
          ))}
          {source === 'steam' && files[0] && (
            <label className="local-agree">
              <input
                type="checkbox"
                checked={confirmed}
                disabled={busy}
                onChange={(e) => confirm(e.target.checked)}
              />
              {tr('文件来自已连接账号的')} {info.folder} {tr('目录')}
            </label>
          )}
          <p>{tr('原文件留在本机。确认后只上传选中的记录，后续更新需重新导入。')}</p>
          <button className="port-primary" disabled={busy || !ready} onClick={parse}>
            <Search size={16} />
            {busy ? tr('正在读取…') : tr('在本机预览')}
          </button>
        </>
      ) : !error ? (
        <p role="status">{tr('正在读取账号信息…')}</p>
      ) : null}
      {error && <p role="alert">{tr(error)}</p>}
    </div>
  )
}
export default function LocalImport(props: Props) {
  const tr = useT()
  const [open, toggle] = useState(props.source === 'music')
  return (
    <div className="local-import">
      {props.source !== 'music' && (
        <button className="local-toggle" aria-expanded={open} onClick={() => toggle(!open)}>
          <UploadCloud size={19} />
          {tr(descriptions[props.source])}
          <ChevronDown size={16} />
        </button>
      )}
      {open && <ImportSteps key={props.uid + props.source + props.published} {...props} />}
    </div>
  )
}
