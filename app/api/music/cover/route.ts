import { canShowMusic, readArtwork } from '../../../../lib/music'
import { localSettings } from '../../../../lib/local'

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id') || ''
  const bytes = canShowMusic(localSettings(request.headers)) && (await readArtwork(id))
  if (!bytes) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    },
  })
}
