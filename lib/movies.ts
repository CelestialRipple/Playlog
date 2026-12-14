import { load } from 'cheerio'
import { newest, type Movie } from './types.ts'

function movie(url: string, name: string, action: Movie['action'], cover?: string): Movie | undefined {
  const id = /^https?:\/\/movie\.douban\.com\/subject\/(\d+)(?:\/|$)/.exec(url)?.[1]
  if (!id || !name.trim()) return
  return {
    id: 'douban-' + id,
    kind: 'movie',
    name: name.trim(),
    action,
    url: `https://movie.douban.com/subject/${id}/`,
    cover: cover && /^https:\/\/[\w.-]+\.doubanio\.com\//.test(cover) ? cover : undefined,
  }
}

export function parseCollection(html: string, action: Movie['action']) {
  return parsePage(html, action).movies
}
export function parsePage(html: string, action: Movie['action']) {
  const $ = load(html)
  if (!$('.grid-view').length && !/(看过|在看|想看).*?[（(]0[）)]/.test($('title').text()))
    throw new Error('Collection unavailable')
  const results: Movie[] = []
  for (const el of $('.grid-view .item')) {
    const row = $(el)
    const [name, originalName] = row.find('.title em').text().trim().split(' / ')
    const item = movie(
      row.find('.title a').attr('href') || '',
      name,
      action,
      row.find('img').attr('src'),
    )
    if (!item) continue
    const marked = row.find('.date').text().trim()
    const score = row
      .find('[class*="rating"]')
      .attr('class')
      ?.match(/rating([1-5])-t/)
    results.push({
      ...item,
      originalName,
      stars: score ? Number(score[1]) : undefined,
      year: row
        .find('.intro')
        .text()
        .trim()
        .match(/^(?:19|20)\d{2}/)?.[0],
      date: /^\d{4}-\d\d-\d\d$/.test(marked) ? marked + 'T00:00:00+08:00' : undefined,
    })
  }
  if (!results.length && !/[（(]0[）)]/.test($('title').text())) throw new Error('Unexpected collection')
  const raw = $('.paginator .next a').attr('href')
  const next = raw
    ? Number(new URL(raw, 'https://movie.douban.com').searchParams.get('start'))
    : undefined
  const count =
    $('.subject-num')
      .first()
      .text()
      .match(/\/\s*(\d+)/)?.[1] ??
    $('title')
      .text()
      .match(/[（(](\d+)[）)]/)?.[1]
  return { movies: results, next, total: count == null ? undefined : Number(count) }
}

const ratings: Record<string, number> = { 很差: 1, 较差: 2, 还行: 3, 推荐: 4, 力荐: 5 }

export function parseRss(xml: string) {
  const $ = load(xml, { xml: true })
  if (!$('rss channel').length) throw new Error('Feed unavailable')
  const results: Movie[] = []
  for (const el of $('item')) {
    const row = $(el)
    const match = row
      .find('title')
      .text()
      .trim()
      .match(/^(看过|在看)\s*(.+)$/)
    if (!match) continue
    const desc = load(row.find('description').text())
    const item = movie(
      row.find('link').text().trim(),
      match[2],
      match[1] === '看过' ? '看过' : '在看',
      desc('img').attr('src'),
    )
    if (!item) continue
    const score = desc('p')
      .text()
      .match(/推荐[:：]\s*(力荐|推荐|还行|较差|很差)/)?.[1]
    const stamp = Date.parse(row.find('pubDate').text())
    results.push({
      ...item,
      stars: score ? ratings[score] : undefined,
      date: Number.isFinite(stamp) ? new Date(stamp).toISOString() : undefined,
    })
  }
  return results
}

export function mergeMovies(...groups: Movie[][]) {
  const entries = new Map<string, Movie>()
  for (const item of newest(groups.flat())) {
    if (!entries.has(item.id)) entries.set(item.id, item)
  }
  return Array.from(entries.values())
}
