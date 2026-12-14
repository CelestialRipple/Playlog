import { browserText, groupLabel } from '../lib/i18n.ts'
import { displayTitle, labels } from '../lib/types'
import { libraryGame } from '../lib/designer'
import { duration, shortDay, type Report } from '../lib/analysis'
import { cover, makeArtLoader, saveImage, titleLines, wallpaper } from './gamecard/print'

// Render a fixed-size keepsake independent of the screen width or chart animations.
export async function saveAnnual(r: Report, uid: string) {
  const tr = browserText()

  const cv = document.createElement('canvas')
  cv.width = 1080
  cv.height = 1440
  const ctx = cv.getContext('2d')!
  const load = makeArtLoader(uid)
  const [art, paper] = await Promise.all([
    Promise.all(r.highlights.map((p) => load(libraryGame(p.game)))),
    wallpaper(
      document.querySelector<HTMLElement>('.wallpaper')?.dataset.wallpaper || 'coffee-break',
    ),
    document.fonts.ready,
  ])
  const teal = '#176c60',
    brown = '#694930',
    cream = '#fffdf3'
  function box(x: number, y: number, w: number, h: number, bg: string | CanvasPattern, r = 24) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    ctx.fillStyle = bg
    ctx.fill()
  }
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    max: number,
    color = brown,
    align: CanvasTextAlign = 'left',
  ) {
    ctx.font = '900 ' + size + 'px Nunito, "Noto Sans SC", sans-serif'
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(value, x, y, max)
  }
  box(0, 0, 1080, 1440, '#ffedc6', 0)
  ctx.globalAlpha = 0.33
  box(0, 0, 1080, 1440, ctx.createPattern(paper, 'repeat')!, 0)
  ctx.globalAlpha = 1
  box(55, 68, 970, 1334, '#c5ad77', 58)
  box(55, 54, 970, 1334, cream, 58)
  box(74, 73, 932, 1296, 'transparent', 44)
  ctx.strokeStyle = '#ecd6a7'
  ctx.lineWidth = 3
  ctx.setLineDash([8, 10])
  ctx.stroke()
  ctx.setLineDash([])
  box(110, 109, 320, 56, teal, 28)
  text('PLAYLOG   /   ' + r.year, 270, 137, 27, 280, cream, 'center')
  text('@' + uid, 958, 138, 32, 490, teal, 'right')
  text(r.year + tr(' 年度游戏总结'), 110, 239, 64, 860)
  text(
    (r.platform ? labels[r.platform] : tr('全平台')) +
      ' · ' +
      r.played.length +
      tr(' 款游戏留下了记录'),
    113,
    314,
    33,
    850,
    teal,
  )
  const stats = [
    [tr('首次游玩'), r.firstKnown ? r.fresh.length + tr(' 款', r.fresh.length) : tr('未知')],
    [
      tr('跨年再玩'),
      r.firstKnown ? r.returning.length + tr(' 款', r.returning.length) : tr('未知'),
    ],
    [tr('可确认时长'), r.timed.length ? duration(r.minutes, tr.en) : tr('暂无')],
  ]
  stats.forEach(([name, value], i) => {
    const x = 110 + i * 293
    box(x, 369, 272, 132, ['#dbf3de', '#ffedbe', '#fce1d9'][i])
    text(name, x + 136, 405, 24, 240, brown, 'center')
    text(value, x + 136, 457, 39, 234, teal, 'center')
  })
  text(tr('年度游戏回顾'), 115, 572, 36, 760)
  const count = r.highlights.length
  r.highlights.forEach((p, i) => {
    const x = 540 + 292 * (i - (count - 1) / 2)
    ctx.save()
    ctx.translate(x, 777)
    ctx.rotate([-0.052, 0.023, -0.03][i])
    box(-132, -151, 264, 339, '#e6dac2')
    box(-132, -158, 264, 339, '#fff')
    ctx.strokeStyle = '#efdebe'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.save()
    box(-119, -144, 238, 210, '#dcf0da', 15)
    ctx.clip()
    const photo = art[i]
    if (photo) cover(ctx, photo, -119, -144, 238, 210)
    else text(labels[p.game.platform], 0, -40, 45, 220, teal, 'center')
    ctx.restore()
    box(-47, -167, 94, 23, '#ace0cabb', 3)
    const title = displayTitle(p.game)
    ctx.font = '900 25px Nunito, "Noto Sans SC",sans-serif'
    if (ctx.measureText(title).width > 236) {
      const [a, b] = titleLines(title)
      text(a, 0, 93, 23, 238, brown, 'center')
      text(b, 0, 120, 23, 238, brown, 'center')
    } else text(title, 0, 105, 25, 236, brown, 'center')
    text(
      labels[p.game.platform] +
        ' · ' +
        (p.minutes != null ? duration(p.minutes, tr.en) : shortDay(p.dates.at(-1)!, tr.en)),
      0,
      153,
      19,
      236,
      teal,
      'center',
    )
    ctx.restore()
  })
  text(tr('每月游戏足迹'), 115, 1020, 36, 600)
  text(tr('有记录的游戏数'), 955, 1020, 23, 275, teal, 'right')
  const peak = r.peak!.items.length
  r.groups.forEach((g, i) => {
    const x = 148 + i * 71,
      n = g.items.length,
      h = (114 * n) / peak
    box(x - 20, 1199 - h, 40, h || 3, n === peak ? '#ffb456' : n ? '#48b59d' : '#ebdabc', 12)
    if (n) text(String(n), x, 1180 - h, 22, 63, teal, 'center')
    text(groupLabel(g.name, tr), x, 1231, 19, 65, brown, 'center')
  })
  text(
    tr('按首次、最近及逐日记录统计，时长仅含可确认归入本年的部分。'),
    540,
    1312,
    22,
    840,
    '#917154',
    'center',
  )
  await saveImage(cv, 'PNG', 'Playlog-' + r.year)
  return tr('已生成 1080 × 1440 图片')
}
