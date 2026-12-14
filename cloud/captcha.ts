import { Buffer } from 'node:buffer'
import { randomBytes } from 'node:crypto'
import { deflateSync } from 'node:zlib'
import type { Env } from './runtime.ts'
import { mac, one, Problem, random } from './secure.ts'

// Small rounded strokes on a 6 × 8 grid. Render server-side, never send a text or SVG answer.
const strokes: Record<string, string> = {
  '2': '01105061630868',
  '3': '01105061635434 546567581807',
  '4': '400565 5058',
  '5': '60000343546567581807',
  '6': '5010020718586765541405',
  '7': '006028',
  '8': '145463615010010314051758676554',
  '9': '1858676150100103145463',
  A: '083068 1555',
  C: '6150100107185867',
  E: '60000868 0454',
  F: '600008 0454',
  H: '0008 6068 0464',
  J: '106067581807',
  K: '0008 600468',
  L: '000868',
  M: '0800346068',
  N: '08006860',
  P: '08005061635404',
  R: '08005061635404 3468',
  T: '0060 3038',
  U: '000718586760',
  X: '0068 6008',
  Y: '003460 3438',
}
const alphabet = Object.keys(strokes)
const ttl = 3 * 60000
const width = 180,
  height = 56

function chunk(tag: string, data: Buffer) {
  const bytes = Buffer.alloc(data.length + 12)
  bytes.writeUInt32BE(data.length)
  bytes.write(tag, 4)
  data.copy(bytes, 8)
  let crc = 0xffffffff
  for (const value of bytes.subarray(4, -4)) {
    crc ^= value
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  bytes.writeUInt32BE(~crc >>> 0, bytes.length - 4)
  return bytes
}
function picture(answer: string) {
  const pixels = Buffer.alloc((width + 1) * height)
  const entropy = randomBytes(512)
  let offset = 0
  const jitter = (span: number) => (entropy[offset++] / 255 - 0.5) * span
  function dot(x: number, y: number, r: number, color: number) {
    for (let a = Math.floor(x - r); a <= x + r; a++)
      for (let b = Math.floor(y - r); b <= y + r; b++) {
        if (a >= 0 && a < width && b >= 0 && b < height && (a - x) ** 2 + (b - y) ** 2 <= r * r)
          pixels[b * (width + 1) + 1 + a] = color
      }
  }
  for (let i = 0; i < 110; i++)
    dot(width / 2 + jitter(width), height / 2 + jitter(height), 1.3 + jitter(1), (i % 2) + 1)
  for (let i = 0; i < 3; i++) {
    const phase = jitter(6)
    for (let x = 0; x < width; x++)
      dot(x, 12 + i * 16 + Math.sin(x / 18 + phase) * 9, 1.2, (i % 2) + 1)
  }
  for (const [i, c] of [...answer].entries()) {
    const angle = jitter(0.46),
      cx = 18 + 36 * i + jitter(4),
      cy = 28 + jitter(8)
    const scale = 3.6 + jitter(0.65),
      phase = jitter(6)
    for (const path of strokes[c].split(' ')) {
      for (let k = 2; k < path.length; k += 2) {
        for (let t = 0; t <= 40; t++) {
          const x = (+path[k - 2] + ((+path[k] - +path[k - 2]) * t) / 40 - 3) * scale
          const y = (+path[k - 1] + ((+path[k + 1] - +path[k - 1]) * t) / 40 - 4) * scale
          dot(
            cx + x * Math.cos(angle) - y * Math.sin(angle) + 1.5 * Math.sin(phase + y / 8),
            cy + x * Math.sin(angle) + y * Math.cos(angle),
            2.35,
            3 + (i % 3),
          )
        }
      }
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 3
  return (
    'data:image/png;base64,' +
    Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', header),
      chunk('PLTE', Buffer.from('fff8e6a3dacaefcb9422645a7043302b5479', 'hex')),
      chunk('IDAT', deflateSync(pixels)),
      chunk('IEND', Buffer.alloc(0)),
    ]).toString('base64')
  )
}
export function captchaAnswer(env: Env, challenge: string) {
  const bytes = Buffer.from(mac(env, 'mail-answer:' + challenge), 'hex')
  return Array.from(bytes.subarray(0, 5), (n) => alphabet[n % alphabet.length]).join('')
}
function sign(env: Env, mode: string, ip: string, id: string) {
  return mac(env, JSON.stringify(['mail-picture', mode, ip, id]))
}
// Rendering and rotating pictures requires no database writes.
export function issuePicture(env: Env, mode: string, ip: string) {
  if (
    !['login', 'register', 'recover', 'bind', 'password-login', 'password-register'].includes(mode)
  )
    throw new Problem('无效的验证方式。')
  const id = Date.now() + '.' + random()
  const challenge = id + '.' + sign(env, mode, ip, id)
  return { challenge, image: picture(captchaAnswer(env, challenge)) }
}
export async function checkPicture(
  env: Env,
  mode: string,
  ip: string,
  body: Record<string, unknown>,
) {
  const { challenge, answer } = body
  const bad = new Problem('图形验证码有误或已过期，请按新图片重新填写。', 400)
  if (typeof challenge !== 'string' || !/^\d{13}\.[\w-]{43}\.[0-9a-f]{64}$/.test(challenge))
    throw bad
  const [time, nonce, proof] = challenge.split('.')
  const expires = Number(time) + ttl
  if (expires <= Date.now() || proof !== sign(env, mode, ip, time + '.' + nonce)) throw bad
  // Consume atomically before comparison, including wrong guesses and concurrent submissions.
  const used = await one(
    env,
    "INSERT OR IGNORE INTO tickets(k,v,expires) VALUES(?,'',?) RETURNING k",
    'picture:' + proof,
    expires,
  )
  if (
    !used ||
    typeof answer !== 'string' ||
    answer.trim().toUpperCase() !== captchaAnswer(env, challenge)
  )
    throw bad
}
