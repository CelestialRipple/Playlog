'use client'
import { useT } from '../language'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Button, Select, Title } from 'animal-island-ui'
import {
  Camera,
  Check,
  Download,
  RotateCcw,
  Gamepad2,
  PencilLine,
  Save,
  X,
  ListOrdered,
} from 'lucide-react'
import { useBackground } from '../wallpaper'
import type { PlayerLibrary } from '../../lib/designer'
import { LibraryPicker, Thumb } from './library'
import { newBoard, readBoard, Ranking, type Board } from './rank'
import { platforms, labels } from '../../lib/types'
import { usePath, island } from '../space'
import Navigation from '../navigation'
import { PlatformIcon } from '../ui'
import { PublicCard } from './view'
import {
  image,
  layout,
  paint,
  defaults,
  sizes,
  themes,
  formats,
  saveImage,
  supportedFormats,
  wallpaper,
  makeArtLoader,
  type Design,
  type Photos,
} from './print'
import './studio.css'

const sections = ['个人资料', '平台 ID', '喜欢的游戏']

function readDraft(key: string, player: PlayerLibrary) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || 'null') as {
      card: Design
      size: number
      format: string
      board: Board
    }
    const { card, size, format } = data
    const text = (v: string) => typeof v === 'string' && v.length <= 100
    const avatar = defaults(player).avatar
    if (
      !Number.isInteger(size) ||
      !sizes[size] ||
      !Number.isInteger(card.theme) ||
      !themes[card.theme] ||
      !formats.includes(format) ||
      ![
        card.name,
        card.tagline,
        card.bio,
        card.platformHeading,
        card.gamesHeading,
        card.footer,
        ...platforms.flatMap((p) => [card.ids[p], card.names[p]]),
      ].every(text) ||
      typeof card.avatar !== 'string' ||
      (card.avatar &&
        card.avatar !== avatar &&
        !card.avatar.startsWith('data:image/jpeg;base64,')) ||
      !Array.isArray(card.games) ||
      card.games.length !== 3 ||
      !Array.isArray(card.captions) ||
      card.captions.length !== 3 ||
      !card.captions.every(text)
    )
      return
    const library = new Map(player.games.map((g) => [g.id, g]))
    const games = card.games.map((id) => (library.has(id) ? id : ''))
    return { card: { ...card, games }, size, format, board: readBoard(data.board, library) }
  } catch {}
}

async function localPhoto(file: File) {
  if (
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 15 * 1024 * 1024
  )
    throw Error()
  const photo = await createImageBitmap(file)
  try {
    const cv = document.createElement('canvas')
    const limit = 640
    const ratio = Math.min(1, limit / Math.max(photo.width, photo.height))
    cv.width = Math.max(1, Math.round(photo.width * ratio))
    cv.height = Math.max(1, Math.round(photo.height * ratio))
    const ctx = cv.getContext('2d')!
    ctx.fillStyle = '#fffdf3'
    ctx.fillRect(0, 0, cv.width, cv.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo, 0, 0, cv.width, cv.height)
    return cv.toDataURL('image/jpeg', 0.9)
  } finally {
    photo.close()
  }
}

function PhotoButton({
  label,
  src,
  select,
  report,
}: {
  label: string
  src: string
  select: (v: string) => void
  report: (v: string) => void
}) {
  const tr = useT()

  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="design-upload">
      <input
        type="file"
        ref={input}
        hidden
        accept="image/jpeg,image/png,image/webp"
        aria-label={label}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          setBusy(true)
          try {
            select(await localPhoto(file))
          } catch {
            report(tr('请使用 15 MB 以内的 JPG、PNG 或 WebP 图片。'))
          } finally {
            setBusy(false)
          }
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()}>
        <Camera size={17} />
        {busy ? tr('读取中…') : label}
      </button>
      {src && (
        <button type="button" aria-label={tr('移除') + label} onClick={() => select('')}>
          <X size={16} />
        </button>
      )}
    </div>
  )
}

function Editor({ player }: { player: PlayerLibrary }) {
  const tr = useT()

  const storage =
    'playlog.design.v2.' + (player.signedIn ? 'member.' : 'guest.') + (player.uid || 'empty')
  const [draft] = useState(() => readDraft(storage, player))
  // Only untouched defaults follow the UI language. Saved drafts and edits are user content.
  const baseCard = useMemo(() => defaults(player, tr), [player, tr])
  const [edits, update] = useState<Partial<Design>>(draft?.card ?? {})
  const card = useMemo(() => ({ ...baseCard, ...edits }), [baseCard, edits])
  const [draftBoard, setBoard] = useState<Board | undefined>(draft?.board)
  const board = useMemo(() => draftBoard ?? newBoard(tr), [draftBoard, tr])
  const [size, setSize] = useState(draft?.size ?? 0)
  const [available] = useState(supportedFormats)
  const [format, setFormat] = useState(
    draft && available.includes(draft.format) ? draft.format : 'PNG',
  )
  const [tab, setTab] = useState(0)
  const [slot, setSlot] = useState(0)
  const [note, report] = useState(draft ? tr('已载入此浏览器的草稿。') : '')
  const [face, setFace] = useState<{ src: string; image: Photos['avatar'] }>()
  const [tile, setTile] = useState<{ type: string; image: Photos['paper'] }>()
  const [art, cache] = useState<{ ids: string[]; images: Photos['games'] }>()
  const [downloading, setDownloading] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const icons = useRef<HTMLDivElement>(null)
  const form = useRef<HTMLDivElement>(null)
  const paper = sizes[size]
  const height = (1200 * paper.height) / paper.width
  const { wide, top, start, middle, end, ax, ay, avatar } = layout(height)
  const hasIds = platforms.some((p) => card.ids[p].trim())
  const hasGames = card.games.some(Boolean)
  const background = useBackground()
  const library = useMemo(() => new Map(player.games.map((g) => [g.id, g])), [player])
  const load = useMemo(() => makeArtLoader(player.uid), [player.uid])
  const ready = face?.src === card.avatar && tile?.type === background && art?.ids === card.games
  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => report(''), 3200)
    return () => window.clearTimeout(timer)
  }, [note])
  useEffect(() => {
    let live = true
    const src = card.avatar
    image(src || '/sprout.svg')
      .catch(() => null)
      .then((image) => {
        if (live) setFace({ src, image })
      })
    return () => {
      live = false
    }
  }, [card.avatar])
  useEffect(() => {
    let live = true
    wallpaper(background).then((image) => {
      if (live) setTile({ type: background, image })
    })
    return () => {
      live = false
    }
  }, [background])
  useEffect(() => {
    let live = true
    const ids = card.games
    Promise.all([Promise.all(ids.map((id) => load(library.get(id)))), document.fonts.ready]).then(
      ([images]) => {
        if (live) cache({ ids, images })
      },
    )
    return () => {
      live = false
    }
  }, [card.games, library, load])
  useLayoutEffect(() => {
    if (!tile || !canvas.current || !icons.current) return
    // Do not show a previous game's artwork under a new caption while loading.
    const games = card.games.map((id, i) => (id === art?.ids[i] ? art.images[i] : null))
    paint(
      canvas.current,
      card,
      { avatar: face?.image ?? null, paper: tile.image, games },
      icons.current,
      library,
    )
  }, [card, face, tile, art, size, library])
  function change(part: Partial<Design>) {
    update((prev) => ({ ...prev, ...part }))
    report('')
  }
  function chooseGame(id: string, i = slot) {
    const games = card.games.map((g, j) => (j === i ? id : g))
    change({ games, captions: card.captions.map((c, j) => (j === i ? '' : c)) })
    setSlot(i)
  }
  function restore() {
    if (!confirm(tr('用当前玩家资料和游戏重置名片？排行会保留。'))) return
    update({})
    report('')
    setSlot(0)
    setTab(0)
    try {
      const saved = readDraft(storage, player)
      if (saved) localStorage.setItem(storage, JSON.stringify({ ...saved, card: baseCard }))
    } catch {
      report(tr('浏览器无法更新本机草稿。'))
    }
  }
  function save() {
    try {
      localStorage.setItem(storage, JSON.stringify({ card, size, format, board }))
      report(tr('名片与排行草稿已保存在此浏览器。'))
    } catch {
      report(tr('本机储存空间不足或不可用，请直接导出图片。'))
    }
  }
  async function download() {
    const cv = canvas.current
    if (!cv || !ready) return
    setDownloading(true)
    try {
      report(await saveImage(cv, format, 'Playlog'))
    } catch {
      report(tr('图片未能导出，请改用 PNG 或较小的尺寸。'))
    } finally {
      setDownloading(false)
    }
  }
  const field = (
    key: 'name' | 'tagline' | 'bio' | 'footer' | 'platformHeading' | 'gamesHeading',
    label: string,
    maxLength: number,
    placeholder = tr('留空隐藏'),
  ) => (
    <label>
      {label}
      <input
        id={'design-' + key}
        value={card[key]}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => change({ [key]: e.target.value })}
      />
    </label>
  )
  function hotspot(
    section: number,
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    control: string,
  ) {
    return (
      <button
        className="design-zone"
        aria-label={label}
        title={label}
        style={{
          left: x / 12 + '%',
          top: (100 * y) / height + '%',
          width: w / 12 + '%',
          height: (100 * h) / height + '%',
        }}
        onClick={() => {
          setTab(section)
          if (control === 'input[type=file]') {
            form.current?.querySelector<HTMLInputElement>(control)?.click()
            return
          }
          requestAnimationFrame(() => {
            const field = form.current?.querySelector<HTMLElement>(control)
            field?.focus({ preventScroll: true })
            if (
              field &&
              (field.getBoundingClientRect().top < 0 ||
                field.getBoundingClientRect().bottom > window.innerHeight)
            )
              field.scrollIntoView({ block: 'center' })
          })
        }}
      >
        <PencilLine size={17} />
      </button>
    )
  }
  const panel = (i: number, children: ReactNode) => (
    <div className="design-fields" hidden={tab !== i}>
      {children}
    </div>
  )
  return (
    <>
      <main className="wrap designer">
        <div className="design-heading">
          <h1>
            <Title variant="ribbon" color="app-teal">
              <Gamepad2 size={21} /> {tr('游戏名片')}
            </Title>
          </h1>
          <div className="design-actions">
            <button onClick={() => document.getElementById('tier')?.scrollIntoView()}>
              <ListOrdered size={16} />
              {tr('游戏排行')}
            </button>
            <button onClick={restore}>
              <RotateCcw size={16} />
              {tr('恢复资料')}
            </button>
            <button onClick={save}>
              <Save size={16} />
              {tr('保存草稿')}
            </button>
          </div>
        </div>
        <div className="design-grid">
          <section className="design-view" aria-label={tr('名片预览')}>
            <div
              className="design-preview"
              style={{
                aspectRatio: paper.width + '/' + paper.height,
                maxWidth: (paper.width / paper.height) * 570,
              }}
            >
              <canvas
                width={paper.width}
                height={paper.height}
                ref={canvas}
                aria-label={card.name + tr(' 的游戏名片')}
              />
              {hotspot(
                0,
                tr('编辑头像'),
                ax - 10,
                ay - 10,
                avatar + 20,
                avatar + 20,
                'input[type=file]',
              )}
              {hotspot(
                0,
                tr('编辑玩家称号'),
                ax + avatar + 14,
                ay - 12,
                1110 - ax - avatar,
                avatar * 0.34,
                '#design-tagline',
              )}
              {hotspot(
                0,
                tr('编辑昵称'),
                ax + avatar + 14,
                ay + avatar * 0.29,
                1110 - ax - avatar,
                avatar * 0.42,
                '#design-name',
              )}
              {hotspot(
                0,
                tr('编辑简介'),
                ax + avatar + 14,
                ay + avatar * 0.72,
                1110 - ax - avatar,
                top - ay - avatar * 0.72,
                '#design-bio',
              )}
              {hotspot(
                0,
                tr('编辑底部文字'),
                75,
                end + 12,
                660,
                height - end - 42,
                '#design-footer',
              )}
              {hasIds &&
                hotspot(
                  1,
                  tr('编辑平台 ID'),
                  75,
                  start,
                  wide && hasGames ? 450 : 1050,
                  (wide || !hasGames ? end : middle) - start,
                  '#design-steam',
                )}
              {hasGames &&
                hotspot(
                  2,
                  tr('编辑喜欢的游戏'),
                  wide && hasIds ? 546 : 75,
                  hasIds ? middle : start,
                  wide && hasIds ? 580 : 1050,
                  end - (hasIds ? middle : start),
                  '#card-search',
                )}
            </div>
            <div className="design-paper">
              {ready && !face.image && (
                <span className="design-tip">{tr('头像暂不可用，已显示昵称首字。')}</span>
              )}
              {ready && card.games.some((id, i) => id && !art.images[i]) && (
                <span className="design-tip">{tr('部分封面暂不可用，已用平台图标代替。')}</span>
              )}
              <div className="design-palette" role="group" aria-label={tr('名片配色')}>
                {themes.map((v, i) => (
                  <button
                    key={v.name}
                    title={tr(v.name)}
                    aria-label={tr(v.name)}
                    aria-pressed={card.theme === i}
                    style={{ backgroundColor: v.color }}
                    onClick={() => change({ theme: i })}
                  >
                    {card.theme === i && <Check size={19} strokeWidth={3.5} />}
                  </button>
                ))}
                <span>{tr(themes[card.theme].name)}</span>
              </div>
              <div className="design-output">
                <Select
                  aria-label={tr('导出尺寸')}
                  value={String(size)}
                  onChange={(v) => {
                    setSize(Number(v))
                    report('')
                  }}
                  options={sizes.map((v, i) => ({
                    key: String(i),
                    label: tr(v.name) + ' ' + v.width + ' × ' + v.height,
                  }))}
                />
                <Select
                  aria-label={tr('图片格式')}
                  value={format}
                  onChange={(v) => {
                    setFormat(v)
                    report('')
                  }}
                  options={available.map((v) => ({ key: v, label: v }))}
                />
                <Button
                  type="primary"
                  disabled={downloading || !ready}
                  icon={<Download size={18} />}
                  onClick={download}
                >
                  {tr('导出图片')}
                </Button>
              </div>
            </div>
          </section>
          <section ref={form} className="design-editor">
            <div className="design-tabs" role="group" aria-label={tr('编辑名片')}>
              {sections.map((label, i) => (
                <button key={label} aria-pressed={tab === i} onClick={() => setTab(i)}>
                  {tr(label)}
                </button>
              ))}
            </div>
            {panel(
              0,
              <>
                <div className="design-uploads">
                  <PhotoButton
                    label={tr('更换头像')}
                    src={card.avatar}
                    select={(src) => change({ avatar: src })}
                    report={report}
                  />
                  {player.uid && (
                    <span className="design-owner">
                      {player.signedIn ? tr('我的资料') : tr('公开资料')} · @{player.uid}
                    </span>
                  )}
                </div>
                {field('name', tr('昵称'), 30)}
                {field('tagline', tr('玩家称号 / ID'), 32)}
                {field('bio', tr('一句话简介'), 64)}
                {field('footer', tr('底部文字'), 48)}
              </>,
            )}
            {panel(
              1,
              <>
                {field('platformHeading', tr('栏目标题'), 20)}
                <div ref={icons} className="design-ids">
                  {platforms.map((p) => (
                    <div className="design-id-row" key={p} data-platform={p}>
                      <PlatformIcon platform={p} />
                      <input
                        aria-label={labels[p] + tr(' 显示名称')}
                        maxLength={12}
                        value={card.names[p]}
                        onChange={(e) => change({ names: { ...card.names, [p]: e.target.value } })}
                      />
                      <input
                        id={'design-' + p}
                        aria-label={labels[p] + ' ID'}
                        maxLength={36}
                        autoComplete="off"
                        spellCheck={false}
                        value={card.ids[p]}
                        placeholder={tr('留空隐藏')}
                        onChange={(e) => change({ ids: { ...card.ids, [p]: e.target.value } })}
                      />
                    </div>
                  ))}
                </div>
              </>,
            )}
            {panel(
              2,
              <>
                {field('gamesHeading', tr('栏目标题'), 20)}
                <div className="design-slots">
                  {card.games.map((id, i) => {
                    const game = library.get(id)
                    return (
                      <div key={i}>
                        <button
                          onClick={() => setSlot(i)}
                          aria-pressed={slot === i}
                          aria-label={tr('游戏位置 ') + (i + 1)}
                        >
                          {game ? <Thumb game={game} /> : <Gamepad2 size={23} />}
                          <span>{game?.title || tr('选择游戏')}</span>
                        </button>
                        {game && (
                          <button
                            aria-label={tr('移除第 ') + (i + 1) + tr(' 款游戏')}
                            onClick={() => chooseGame('', i)}
                          >
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
                {card.games[slot] && (
                  <label>
                    {tr('卡片配文')}
                    <input
                      aria-label={tr('卡片配文')}
                      placeholder={library.get(card.games[slot])?.title}
                      maxLength={36}
                      value={card.captions[slot]}
                      onChange={(e) =>
                        change({
                          captions: card.captions.map((c, j) => (slot === j ? e.target.value : c)),
                        })
                      }
                    />
                  </label>
                )}
                <p className="design-tip">
                  {tr('选择下方游戏，')}
                  {card.games[slot] ? tr('替换') : tr('插入')}
                  {tr('第')} {slot + 1} {tr('张。配文留空时显示游戏原名。')}
                </p>
                {tab === 2 && (
                  <LibraryPicker
                    id="card-search"
                    games={player.games}
                    chosen={card.games}
                    add={chooseGame}
                  />
                )}
              </>,
            )}
            <p className="design-tip">
              <PencilLine size={16} />
              {tr('点击预览可编辑对应内容，留空的项目会隐藏。')}
            </p>
            <p className="design-tip">{tr('编辑只影响本机图片，保存草稿后可在此浏览器继续。')}</p>
          </section>
        </div>
        <Ranking
          games={player.games}
          library={library}
          board={board}
          update={setBoard}
          load={load}
          formats={available}
          report={report}
          save={save}
        />
        <div className="design-notice" role="status">
          {note}
        </div>
      </main>
    </>
  )
}
function Studio() {
  const tr = useT()

  const [player, setPlayer] = useState<PlayerLibrary>()
  const [error, fail] = useState('')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 16000)
    let live = true
    fetch('/api/designer', { signal: controller.signal, cache: 'no-store' })
      .then(async (res) => {
        if (res.status === 404)
          return {
            uid: '',
            signedIn: false,
            name: '',
            bio: '',
            ids: defaults().ids,
            games: [],
            picks: [],
          }
        if (!res.ok) throw Error()
        return (await res.json()) as PlayerLibrary
      })
      .then((data) => {
        if (live) setPlayer(data)
      })
      .catch(() => {
        if (live) fail('暂时无法读取玩家资料和游戏库。')
      })
      .finally(() => clearTimeout(timer))
    return () => {
      live = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [attempt])
  return (
    <>
      <Navigation page="gamecard" playerId={player?.signedIn ? player.uid : undefined} />
      {player ? (
        <Editor player={player} />
      ) : (
        <main className="wrap designer">
          <div role="status" className="design-paper">
            {tr(error) || tr('正在读取玩家资料和游戏库…')}
            {error && (
              <Button
                onClick={() => {
                  fail('')
                  retry(attempt + 1)
                }}
              >
                {tr('重试')}
              </Button>
            )}
          </div>
        </main>
      )}
    </>
  )
}

export function CardPage({ intro }: { intro?: ReactNode }) {
  const path = usePath()
  if (!path) return intro ? <main className="wrap">{intro}</main> : null
  return island(path) ? <PublicCard /> : <Studio />
}
