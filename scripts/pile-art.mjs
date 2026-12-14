import { siteOrigin, siteOwner } from '../lib/site-config.ts'
// Pack only already published covers. Never read local accounts or pass
// credentials, query strings or source URLs on to the browser.
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
import { recentGames } from '../lib/types.ts'
import { pileSources, titleKey } from '../app/collection/pile-sources.ts'
import { pileKey } from '../cloud/pile-key.ts'

const cloud = process.argv.includes('--cloud')
const hosts = new Set([
  'shared.akamai.steamstatic.com',
  'cdn.cloudflare.steamstatic.com',
  'image.api.playstation.com',
  'atum-img-lp1.cdn.nintendo.net',
  'nxapi-presence.fancy.org.uk',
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
const sources = pileSources(games)
const indices = {}
const tiles = []
const keys = []
const jobs = new Map()
async function cover(url, wide) {
  const squareSteam = !wide && url.hostname.endsWith('.steamstatic.com')
  const key = createHash('sha256')
    .update((squareSteam ? 'square:' : '') + url.href)
    .digest('hex')
  const file = cache + '/' + key + '.png'
  try {
    return await readFile(file)
  } catch {}
  if (
    url.hostname === 'image.api.playstation.com' ||
    url.hostname === 'store-images.s-microsoft.com'
  )
    url.search = '?w=128&h=128'
  if (url.hostname === 'cdn1.epicgames.com') url.search = '?resize=1&w=128&h=160'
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
async function* candidates(game, source) {
  yield source
  yield game.banner
  // Explicitly opt in to looking up missing public titles. Never send a player ID.
  if (!source && process.argv.includes('--search-steam')) {
    try {
      const url = new URL('https://store.steampowered.com/api/storesearch/')
      url.search = new URLSearchParams({ term: game.name, l: 'english', cc: 'us' }).toString()
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) })
      const items = (await response.json()).items
      const matches = items.filter((item) => titleKey(item.name) === titleKey(game.name))
      if (matches.length === 1) yield matches[0].tiny_image
    } catch {}
  }
  // The legacy Steam header URL can return 404 even for a current release.
  if (!/^steam-\d{1,16}$/.test(game.id)) return
  try {
    const response = await fetch(siteOrigin + '/api/cover?id=' + game.id, {
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (response.ok) yield (await response.json()).cover
  } catch {}
}
async function work() {
  while (next < games.length) {
    const index = next++
    const game = games[index]
    for await (const src of candidates(game, sources[index])) {
      if (!src || !URL.canParse(src)) continue
      const url = new URL(src)
      if (
        url.protocol !== 'https:' ||
        url.username ||
        url.password ||
        url.port ||
        !hosts.has(url.hostname) ||
        [...url.searchParams.keys()].some((k) => /key|token|auth|secret|sig/i.test(k))
      )
        continue
      const imageId =
        url.hostname === 'images-eds-ssl.xboxlive.com' ? url.searchParams.get('url') : null
      url.search = url.hash = ''
      if (imageId && /^[\w.~-]+$/.test(imageId)) url.searchParams.set('url', imageId)
      const key = (game.platform === 'steam' ? 'wide:' : 'square:') + url.href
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
      keys.push(pileKey(game))
      break
    }
  }
}
await Promise.all(Array.from({ length: 6 }, work))
if (tiles.length < games.length / 2)
  throw Error('Too few public covers, keeping the previous sheet')
if (cloud) {
  // Each row is a single strip of 32 thumbnails. No account or game IDs,
  // source URLs, or untrusted SQL strings are written to the cache.
  const statements = []
  function save(key, data) {
    const value = JSON.stringify(data)
    if (value.includes("'") || value.length > 96000) throw Error('Invalid thumbnail row')
    statements.push(
      `INSERT OR REPLACE INTO shelf(k,value,updated) VALUES('pile-v1${key}','${value}',${Date.now()});`,
    )
  }
  const count = Math.ceil(tiles.length / columns)
  if (count > 256) throw Error('Too many strips')
  for (let i = 0; i < count; i++) {
    const slice = tiles.slice(i * columns, (i + 1) * columns)
    const image = await sharp({
      create: { width: size * columns, height: size, channels: 3, background: '#294257' },
    })
      .composite(slice.map((tile) => ({ ...tile, top: 0 })))
      .webp({ quality: 74 })
      .toBuffer()
    save('-' + i, {
      keys: keys.slice(i * columns, (i + 1) * columns),
      image: image.toString('base64'),
    })
  }
  save('', count)
  await writeFile(cache + '/covers.sql', statements.join('\n') + '\n', { mode: 0o600 })
  console.log('Prepared', count, 'strips for', siteOwner, tiles.length, 'of', games.length)
  process.exit(0)
}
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
