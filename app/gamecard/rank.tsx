import { useT } from '../language'
import { browserText } from '../../lib/i18n'
import { useRef, useState } from 'react'
import { Button, Select, Title } from 'animal-island-ui'
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  ListOrdered,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import type { LibraryGame } from '../../lib/designer'
import { labels } from '../../lib/types'
import { cover, titleLines, saveImage, type ArtLoader } from './print'
import { LibraryPicker, Thumb } from './library'
import './rank.css'

const colors = [
  '#ff9784',
  '#ffbc79',
  '#ffe081',
  '#bde28f',
  '#8cdec9',
  '#9fcff1',
  '#c6b6ee',
  '#f5bbd0',
  '#ebccac',
  '#d4d7e1',
]
export type Board = { title: string; rows: { label: string; games: string[] }[] }
export function newBoard(tr = browserText()): Board {
  return {
    title: tr('我的游戏排行'),
    rows: ['S', 'A', 'B', 'C', 'D'].map((label) => ({ label, games: [] })),
  }
}

export function readBoard(value: Board, library: Map<string, LibraryGame>): Board {
  if (
    typeof value?.title !== 'string' ||
    value.title.length > 48 ||
    !Array.isArray(value.rows) ||
    !value.rows.length ||
    value.rows.length > colors.length
  )
    return newBoard()
  const seen = new Set<string>()
  const rows = value.rows.map((row) => {
    if (typeof row.label !== 'string' || row.label.length > 12 || !Array.isArray(row.games))
      throw Error()
    return {
      label: row.label,
      games: row.games.filter((id) => {
        if (!library.has(id) || seen.has(id)) return false
        seen.add(id)
        return true
      }),
    }
  })
  return { title: value.title, rows }
}

function place(board: Board, id: string, row: number, before?: string) {
  if (id === before) return board
  const rows = board.rows.map((r, i) => {
    const games = r.games.filter((g) => g !== id)
    if (i === row)
      games.splice(before && games.includes(before) ? games.indexOf(before) : games.length, 0, id)
    return { ...r, games }
  })
  return { ...board, rows }
}

async function renderBoard(
  board: Board,
  library: Map<string, LibraryGame>,
  load: ArtLoader,
  width: number,
  progress: (n: number) => void,
) {
  const columns = 8
  const header = board.title.trim() ? 106 : 32
  const heights = board.rows.map((r) => Math.max(1, Math.ceil(r.games.length / columns)) * 142 + 24)
  const h = heights.reduce((s, v) => s + v + 12, header) + 20
  const cv = document.createElement('canvas')
  // Preserve all rows on large lists and keep mobile exports inside canvas limits.
  const scale = Math.min(width / 1200, Math.sqrt(15500000 / (1200 * h)), 16000 / h)
  cv.width = Math.floor(1200 * scale)
  cv.height = Math.ceil(h * scale)
  const ctx = cv.getContext('2d')!
  ctx.scale(cv.width / 1200, cv.height / h)
  ctx.imageSmoothingQuality = 'high'
  function rect(x: number, y: number, w: number, height: number, r: number, color: string) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, height, r)
    ctx.fillStyle = color
    ctx.fill()
  }
  function text(label: string, x: number, y: number, size: number, max: number, color = '#594331') {
    ctx.font = '900 ' + size + 'px Nunito, "Noto Sans SC",sans-serif'
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label.trim(), x, y, max)
  }
  rect(0, 0, 1200, h, 0, '#faf1dc')
  for (let x = 12; x < 1200; x += 24)
    for (let y = 12; y < h; y += 24) rect(x, y, 3, 3, 2, '#ecdfc6')
  if (board.title.trim()) text(board.title, 600, 56, 45, 1080, '#196f63')
  const jobs: (() => Promise<void>)[] = []
  let y = header
  let missing = 0,
    done = 0
  board.rows.forEach((row, i) => {
    const top = y,
      height = heights[i]
    rect(28, y + 5, 1144, height, 23, '#e5d7ba')
    rect(28, y, 1144, height, 23, '#fffdf5')
    rect(37, y + 9, 126, height - 18, 16, colors[i])
    text(row.label, 100, y + height / 2, row.label.length > 2 ? 30 : 55, 108)
    row.games.forEach((id, j) => {
      const g = library.get(id)!
      const x = 176 + (j % columns) * 124,
        gy = top + 12 + Math.floor(j / columns) * 142
      jobs.push(async () => {
        const photo = await load(g)
        ctx.save()
        rect(x, gy, 114, 102, 13, '#efe4ce')
        ctx.clip()
        if (photo) cover(ctx, photo, x, gy, 114, 102)
        else {
          missing++
          text(labels[g.platform], x + 57, gy + 51, 23, 97, '#287d6b')
        }
        ctx.restore()
        ctx.font = '900 16px Nunito, "Noto Sans SC",sans-serif'
        if (ctx.measureText(g.title).width > 124) {
          const [first, second] = titleLines(g.title)
          text(first, x + 57, gy + 114, 14, 114)
          text(second, x + 57, gy + 130, 14, 114)
        } else text(g.title, x + 57, gy + 121, 16, 114)
        progress(++done)
      })
    })
    y += height + 12
  })
  let next = 0
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      while (next < jobs.length) await jobs[next++]()
    }),
  )
  return { cv, missing }
}

export function Ranking({
  games,
  library,
  board,
  update,
  load,
  formats,
  report,
  save,
}: {
  games: LibraryGame[]
  library: Map<string, LibraryGame>
  board: Board
  update: (v: Board) => void
  load: ArtLoader
  formats: string[]
  report: (s: string) => void
  save: () => void
}) {
  const tr = useT()

  const [target, setTarget] = useState(0)
  const [selected, select] = useState('')
  const [hover, over] = useState(-1)
  const drag = useRef('')
  const [edit, editing] = useState(false)
  const [width, setWidth] = useState('1200')
  const [format, setFormat] = useState('PNG')
  const [busy, progress] = useState<number | null>(null)
  const { rows } = board
  const placed = rows.flatMap((r) => r.games)
  const active = rows[target]
  const picked = library.get(selected)
  const from = rows.findIndex((r) => r.games.includes(selected))
  const index = rows[from]?.games.indexOf(selected)
  function move(id: string, row: number, before?: string) {
    if (!library.has(id)) return
    update(place(board, id, row, before))
    select('')
    if (row >= 0) setTarget(row)
  }
  function swap(i: number, d: number) {
    const copy = [...rows]
    copy.splice(i + d, 0, ...copy.splice(i, 1))
    update({ ...board, rows: copy })
    setTarget(copy.indexOf(active))
  }
  function remove(i: number) {
    if (rows[i].games.length && !confirm(tr('移除此等级并将其中的游戏放回游戏库？'))) return
    update({ ...board, rows: rows.filter((_, j) => i !== j) })
    setTarget(Math.max(0, target - (i <= target ? 1 : 0)))
    select('')
  }
  function reorder(d: number) {
    const list = [...rows[from].games]
    list.splice(index + d, 0, ...list.splice(index, 1))
    update({ ...board, rows: rows.map((r, i) => (i === from ? { ...r, games: list } : r)) })
  }
  async function download() {
    progress(0)
    try {
      await document.fonts.ready
      const { cv, missing } = await renderBoard(board, library, load, Number(width), progress)
      const message = await saveImage(cv, format, 'Playlog-Tier')
      report(message + (missing ? ' ' + missing + tr(' 款缺图游戏已用平台和标题代替。') : ''))
    } catch {
      report(tr('排行导出失败，请试试较小的尺寸或 PNG 格式。'))
    } finally {
      progress(null)
    }
  }
  return (
    <section className="rank" id="tier" aria-label={tr('游戏排行')}>
      <div className="design-heading">
        <h2>
          <Title variant="ribbon" color="app-teal">
            <ListOrdered size={21} /> {tr('游戏排行')}
          </Title>
        </h2>
        <div className="design-actions">
          <button onClick={() => editing(!edit)}>{edit ? tr('完成编辑') : tr('编辑等级')}</button>
          <button onClick={save}>{tr('保存草稿')}</button>
        </div>
      </div>
      <div className="design-grid">
        <div className="rank-stack">
          <div className="rank-board design-paper">
            <input
              aria-label={tr('排行标题')}
              className="rank-title"
              value={board.title}
              placeholder={tr('填写排行标题')}
              maxLength={48}
              onChange={(e) => update({ ...board, title: e.target.value })}
            />
            {rows.map((r, i) => (
              <div
                className={
                  'rank-row' + (i === target ? ' active' : '') + (hover === i ? ' over' : '')
                }
                key={i}
                onDragOver={(e) => {
                  if (drag.current) {
                    e.preventDefault()
                    e.dataTransfer.dropEffect = 'move'
                    over(i)
                  }
                }}
                onDragLeave={(e) => {
                  if (
                    !(e.relatedTarget instanceof Node) ||
                    !e.currentTarget.contains(e.relatedTarget)
                  )
                    over(-1)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  over(-1)
                  move(
                    drag.current,
                    i,
                    (e.target as HTMLElement).closest<HTMLElement>('[data-ranked]')?.dataset.ranked,
                  )
                  drag.current = ''
                }}
              >
                {edit ? (
                  <div className="rank-edit" style={{ background: colors[i] }}>
                    <input
                      aria-label={tr('等级 ') + (i + 1)}
                      maxLength={12}
                      value={r.label}
                      onChange={(e) =>
                        update({
                          ...board,
                          rows: rows.map((level, j) =>
                            i === j ? { ...level, label: e.target.value } : level,
                          ),
                        })
                      }
                    />
                    <span>
                      <button
                        aria-label={tr('上移等级 ') + (i + 1)}
                        disabled={!i}
                        onClick={() => swap(i, -1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        aria-label={tr('下移等级 ') + (i + 1)}
                        disabled={i === rows.length - 1}
                        onClick={() => swap(i, 1)}
                      >
                        <ArrowDown />
                      </button>
                      <button
                        aria-label={tr('删除等级 ') + (i + 1)}
                        disabled={rows.length === 1}
                        onClick={() => remove(i)}
                      >
                        <Trash2 />
                      </button>
                    </span>
                  </div>
                ) : (
                  <button
                    className="rank-label"
                    style={{ background: colors[i] }}
                    aria-pressed={target === i}
                    onClick={() => (selected ? move(selected, i) : setTarget(i))}
                  >
                    {r.label || i + 1}
                  </button>
                )}
                <div className="rank-games">
                  {r.games.map((id) => {
                    const g = library.get(id)!
                    return (
                      <button
                        key={id}
                        data-ranked={id}
                        draggable
                        aria-pressed={selected === id}
                        onClick={() => select(selected === id ? '' : id)}
                        onDragStart={(e) => {
                          drag.current = id
                          e.dataTransfer.setData('text/plain', id)
                          e.dataTransfer.effectAllowed = 'move'
                        }}
                        onDragEnd={() => {
                          drag.current = ''
                          over(-1)
                        }}
                      >
                        <Thumb game={g} />
                        <span>{g.title}</span>
                      </button>
                    )
                  })}
                  <button
                    className="rank-insert"
                    aria-label={tr('选择第 ') + (i + 1) + tr(' 级')}
                    onClick={() => {
                      if (selected) move(selected, i)
                      else {
                        setTarget(i)
                        document.getElementById('rank-search')?.focus()
                      }
                    }}
                  >
                    <Plus size={18} />
                  </button>
                </div>
              </div>
            ))}
            {edit && rows.length < colors.length && (
              <button
                className="rank-add"
                onClick={() =>
                  update({
                    ...board,
                    rows: [...rows, { label: String.fromCharCode(64 + rows.length), games: [] }],
                  })
                }
              >
                <Plus size={16} /> {tr('添加等级')}
              </button>
            )}
            {picked && from >= 0 && (
              <div className="rank-move">
                <strong>{picked.title}</strong>
                <button
                  aria-label={tr('向前移动')}
                  disabled={index === 0}
                  onClick={() => reorder(-1)}
                >
                  <ChevronLeft />
                </button>
                <button
                  aria-label={tr('向后移动')}
                  disabled={index === rows[from].games.length - 1}
                  onClick={() => reorder(1)}
                >
                  <ChevronRight />
                </button>
                <button onClick={() => move(selected, -1)}>{tr('移除')}</button>
                <button aria-label={tr('取消移动')} onClick={() => select('')}>
                  <X />
                </button>
                <span>{tr('点选等级移动游戏')}</span>
              </div>
            )}
          </div>
          <div className="design-paper design-output rank-export">
            <Select
              aria-label={tr('排行尺寸')}
              value={width}
              onChange={setWidth}
              options={['1200', '1600', '1920'].map((key) => ({
                key,
                label: tr('宽 ') + key + ' px',
              }))}
            />
            <Select
              aria-label={tr('排行格式')}
              value={format}
              onChange={setFormat}
              options={formats.map((key) => ({ key, label: key }))}
            />
            <Button
              icon={<Download size={18} />}
              type="primary"
              onClick={download}
              disabled={!placed.length || busy !== null}
            >
              {busy === null ? tr('导出排行') : busy + ' / ' + placed.length}
            </Button>
          </div>
        </div>
        <aside className="design-editor rank-picker">
          <div className="rank-choose">
            {rows.map((r, i) => (
              <button
                key={i}
                style={{ background: colors[i] }}
                aria-pressed={i === target}
                onClick={() => (selected ? move(selected, i) : setTarget(i))}
              >
                {r.label || i + 1}
              </button>
            ))}
          </div>
          <p className="design-tip">
            {selected
              ? tr('选择等级移动游戏，或点击已选游戏取消。')
              : tr('点击游戏加入 ') + (active.label || target + 1) + tr(' 级，也可拖到指定等级。')}
          </p>
          <div className="design-fields">
            <LibraryPicker
              games={games}
              chosen={placed}
              add={(id) => move(id, target)}
              id="rank-search"
              drag={(id) => {
                drag.current = id
                if (!id) over(-1)
              }}
            />
          </div>
          <div className="rank-count">
            {tr('已排')} {placed.length} {tr('款', placed.length)}
            <button
              disabled={!placed.length}
              onClick={() => {
                if (confirm(tr('清空排行中的所有游戏？'))) {
                  update({ ...board, rows: rows.map((r) => ({ ...r, games: [] })) })
                  select('')
                }
              }}
            >
              {tr('清空排行')}
            </button>
          </div>
        </aside>
      </div>
    </section>
  )
}
