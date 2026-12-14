import { tiles } from './fixtures.ts'

// Small, self-contained vector prints are safe to draw on the export canvas.
function print(i: number) {
  const hue = (i * 47 + 12) % 360
  const sun = 80 + ((i * 83) % 222)
  const h = 124 + (i % 4) * 18
  const ink = (offset: number, s: number, l: number) =>
    'hsl(' + ((hue + offset) % 360) + ',' + s + '%,' + l + '%)'
  return `<rect width="400" height="400" fill="${ink(34, 74, 84)}"/>
 <circle cx="${sun}" cy="${h}" r="72" fill="#fff6c9"/>
 <path fill="${ink(0, 54, 63)}" d="M0 260L${400 - sun} 96L400 246V400H0Z"/>
 <path fill="${ink(160, 30, 42)}" d="M0 243Q86 93 230 215T400 196V400H0Z"/>
 <path fill="${ink(182, 42, 54)}" d="M0 268Q100 232 196 256T400 236V400H0Z"/>
 <path fill="${ink(200, 39, 24)}" d="M0 312Q160 350 272 298T400 275V400H0Z"/>
 <path fill="#fff5da" d="M172 241L199 199V241Z M205 210L227 241H205Z M165 246H236L224 256H178Z"/>
 <g fill="#fff7dd" font-family="sans-serif" font-weight="bold" text-anchor="middle">
 <text x="200" y="55" font-size="17" letter-spacing="6">PLAYLOG</text>
 <text x="200" y="368" font-size="30">Nº ${String(i + 1).padStart(2, '0')}</text></g>`
}
function svg(width: number, height: number, body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>`
}
export const prints = Array.from({ length: tiles }, (_, i) => svg(400, 400, print(i)))
export const atlas = svg(
  64 * tiles,
  64,
  Array.from(
    { length: tiles },
    (_, i) => `<g transform="translate(${64 * i},0) scale(0.16)">${print(i)}</g>`,
  ).join(''),
)
