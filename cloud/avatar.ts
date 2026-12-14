import { Buffer } from 'node:buffer'
import { db, limit, one, Problem } from './secure.ts'
import type { Env } from './runtime.ts'

// Accept only the fixed-size JPEG thumbnail produced by the account editor.
function thumbnail(value: unknown) {
  const bad = new Problem('请选择有效的头像图片。')
  if (
    typeof value !== 'string' ||
    value.length > 15400 ||
    !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  )
    throw bad
  const bytes = Buffer.from(value.slice('data:image/jpeg;base64,'.length), 'base64')
  if (
    bytes.length < 100 ||
    bytes.readUInt16BE(0) !== 0xffd8 ||
    bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
  )
    throw bad
  let sized = false
  for (let offset = 2; offset + 4 <= bytes.length; ) {
    const marker = bytes.readUInt16BE(offset)
    const length = bytes.readUInt16BE(offset + 2)
    if (length < 2 || offset + length + 2 > bytes.length) throw bad
    if (marker === 0xffc0) {
      if (
        sized ||
        length !== 17 ||
        bytes[offset + 4] !== 8 ||
        bytes.readUInt16BE(offset + 5) !== 160 ||
        bytes.readUInt16BE(offset + 7) !== 160
      )
        throw bad
      sized = true
    } else if (marker === 0xffda && sized && length === 12) {
      return bytes.toString('base64')
    } else if (
      marker !== 0xffdb &&
      marker !== 0xffc4 &&
      marker !== 0xffdd &&
      !(marker >= 0xffe0 && marker <= 0xffef)
    )
      throw bad
    offset += length + 2
  }
  throw bad
}

export async function saveAvatar(env: Env, uid: string, image: unknown) {
  await limit(env, 'avatar:' + uid, 10, 600000)
  const key = 'avatar:' + uid
  if (image === null) await db(env, 'DELETE FROM site WHERE k=?', key).run()
  else await db(env, 'INSERT OR REPLACE INTO site(k,v) VALUES(?,?)', key, thumbnail(image)).run()
}

export async function readAvatar(env: Env, uid: string) {
  const row = await one<{ v: string }>(env, 'SELECT v FROM site WHERE k=?', 'avatar:' + uid)
  if (!row?.v) return
  // Existing site artwork may be imported directly by the operator. Browser uploads remain JPEG thumbnails.
  if (row.v.startsWith('avif:')) return { type: 'image/avif', base64: row.v.slice(5) }
  return { type: 'image/jpeg', base64: row.v }
}

export async function avatarResponse(env: Env, uid: string, head: boolean) {
  const data = await readAvatar(env, uid)
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  }
  if (!data)
    return new Response(null, {
      status: 302,
      headers: { ...headers, Location: '/sprout.svg' },
    })
  return new Response(head ? null : Buffer.from(data.base64, 'base64'), {
    headers: { ...headers, 'Content-Type': data.type },
  })
}
