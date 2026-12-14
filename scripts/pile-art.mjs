import { siteOrigin } from '../lib/site-config.ts'
// Pack only already published covers. Never read local accounts or pass
// credentials, query strings or source URLs on to the browser.
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { recentGames } from '../lib/types.ts'

const hosts = new Set([
  'shared.akamai.steamstatic.com',
  'cdn.cloudflare.steamstatic.com',
  'image.api.playstation.com',
  'atum-img-lp1.cdn.nintendo.net',
  'store-images.s-microsoft.com',
  'images-eds-ssl.xboxlive.com',
  'cdn1.epicgames.com',
])
const size = 64
const columns = 32
const cache = '.data/pile-art'
await mkdir(cache, { recursive: true })
const res = await fetch(siteOrigin + '/api/activity', {
  redirect: 'error',
  signal: AbortSignal.timeout(18000),
})
if (!res.ok) throw Error('Public catalog unavailable')
const games = recentGames((await res.json()).feeds)
const indices = {}
const tiles = []
const jobs = new Map()
async function cover(url, wide) {
  const key = createHash('sha256').update(url.href).digest('hex')
  const file = cache + '/' + key + '.png'
  try {
    return await readFile(file)
  } catch {}
  if (
    url.hostname === 'image.api.playstation.com' ||
    url.hostname === 'store-images.s-microsoft.com'
  )
    url.search = '?w=128&h=128'
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) })
  if (!response.ok || !response.body) return
  const chunks = []
  let bytes = 0
  for await (const part of response.body) {
    if ((bytes += part.byteLength) > 4000000) return
    chunks.push(part)
  }
  const pix = await sharp(Buffer.concat(chunks), { limitInputPixels: 16000000 })
    .resize(size, wide ? 32 : size, { fit: 'cover' })
    .png()
    .toBuffer()
  await writeFile(file, pix)
  return pix
}
let next = 0
async function work() {
  while (next < games.length) {
    const game = games[next++]
    for (const src of [game.cover, game.banner]) {
      if (!src || !URL.canParse(src)) continue
      const url = new URL(src)
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.port ||
        !hosts.has(url.hostname)
      )
        continue
      const imageId =
        url.hostname === 'images-eds-ssl.xboxlive.com' ? url.searchParams.get('url') : null
      url.search = url.hash = ''
      if (imageId && /^[\w.~-]+$/.test(imageId)) url.searchParams.set('url', imageId)
      const key = url.href
      if (!jobs.has(key))
        jobs.set(
          key,
          cover(url, game.platform === 'steam').catch(() => null),
        )
      const input = await jobs.get(key)
      if (!input) continue
      const i = tiles.length
      tiles.push({ input, left: (i % columns) * size, top: Math.floor(i / columns) * size })
      indices[game.id] = i
      break
    }
  }
}
await Promise.all(Array.from({ length: 6 }, work))
if (tiles.length < games.length / 2)
  throw Error('Too few public covers, keeping the previous sheet')
const sheet = await sharp({
  create: {
    width: columns * size,
    height: Math.ceil(tiles.length / columns) * size,
    channels: 3,
    background: '#294257',
  },
})
  .composite(tiles)
  .webp({ quality: 78 })
  .toBuffer()
const hash = createHash('sha256').update(sheet).digest('hex').slice(0, 16)
await writeFile('public/pile.webp', sheet)
await writeFile(cache + '/pile.json', JSON.stringify({ hash, indices }))
await rename(cache + '/pile.json', 'public/pile.json')
console.log('Cover sheet', tiles.length, 'of', games.length, 'entries,', sheet.byteLength, 'bytes')
