import { demoMode, demoTitles } from '../../../lib/demo'

const palettes = [
  ['#162561', '#4dbbbb', '#ffe397', '#234281', '#102052'],
  ['#e89085', '#ffd495', '#fff8c9', '#c04961', '#672448'],
  ['#3c6eaa', '#c1e6fa', '#fff5ae', '#168b8a', '#14546e'],
  ['#652b69', '#ed8c99', '#ffbb76', '#91305c', '#402451'],
  ['#9e3621', '#faac53', '#ffedab', '#a13b23', '#501f2c'],
  ['#164554', '#aae4ba', '#fff4bd', '#277477', '#182f41'],
]
export function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id') || ''
  if (!demoMode || !/^\d{1,2}$/.test(id) || !demoTitles[Number(id)])
    return new Response(null, { status: 404 })
  const index = Number(id),
    [sky, glow, sun, mid, ink] = palettes[index % palettes.length]
  const [title, sub] = demoTitles[index].split(' ')
  const motif = [
    '<path d="M0 362H600V600H0Z"/><path d="M358 390L435 390L401 326V386H358Z" fill="#fff7dc"/><path d="M100 414h264m-306 19h343m-200 18h232" stroke="#fff1d0" stroke-width="5" opacity=".45"/>',
    '<path d="M0 422l185-178 139 119 93-70 183 124v183H0z"/><path d="M129 298l56-54 73 62-65-22-15 16-17-13z" fill="#fff7dc"/>',
    '<circle cx="300" cy="300" r="110"/><ellipse cx="300" cy="300" rx="224" ry="26" stroke="#fff1ce" stroke-width="9" transform="rotate(-19 300 300)" fill="none"/>',
    '<path d="M0 391H90V311H151V371H204V240H230V185H248V234H278V382H341V339H428V266H459V358H600V600H0Z"/><path d="M214 272v23m30-23v23m-30 26v23m30-23v23m172 8v14" stroke="#ffde9a" stroke-width="12"/>',
    '<path d="M0 410Q60 260 280 341T600 319V600H0Z"/><path d="M20 463Q90 301 292 365T585 358" fill="none" stroke="#ffefb8" stroke-width="7"/>',
  ][index % 5]
  const trees = Array.from(
    { length: 8 },
    (_, i) =>
      '<path transform="translate(' +
      (i < 4 ? i * 44 : 600 - (i - 4) * 44) +
      ' ' +
      (230 + (((i + index) * 71) % 185)) +
      ') scale(' +
      (0.7 + (i % 3) * 0.25) +
      ')" d="M0 0l-49 94h19l-39 80h138L30 94h20Z"/>',
  ).join('')
  // The label comes from the fixed catalog, never from a request string.
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="' +
    sky +
    '"/><stop offset=".7" stop-color="' +
    glow +
    '"/></linearGradient></defs><rect width="600" height="600" fill="url(#s)"/><circle cx="' +
    (index % 2 ? 400 : 209) +
    '" cy="316" r="112" fill="' +
    sun +
    '"/><g fill="' +
    mid +
    '">' +
    motif +
    '</g><g fill="' +
    ink +
    '"><path d="M0 397Q113 526 312 470T600 406V600H0Z"/>' +
    trees +
    '</g><g font-family="Georgia,serif" fill="#fff9e5" text-anchor="middle"><text x="300" y="141" font-size="67" font-weight="bold">' +
    title +
    '</text><text x="300" y="193" font-size="33" letter-spacing="8">' +
    (sub || '').toUpperCase() +
    '</text><text x="300" y="499" letter-spacing="5" font-size="15">✦ PLAYLOG   /   ' +
    (index + 1) +
    ' ✦</text></g></svg>'
  return new Response(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Content-Security-Policy': "default-src 'none'",
      'Cache-Control': 'public,max-age=3600',
    },
  })
}
