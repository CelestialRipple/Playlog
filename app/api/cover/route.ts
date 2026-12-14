import { accounts } from '../../../lib/accounts'
import { douban } from '../../../lib/douban'
import { withPoster } from '../../../lib/posters'
import { getActivity } from '../../../lib/activity'
import { https } from '../../../lib/games'
import { info } from '../../../lib/steam'

// Some Steam games have a versioned store banner instead of the standard header.jpg.
export async function GET(request: Request) {
  if (process.env.NEXT_PUBLIC_PLAYLOG_DEMO === '1') return Response.json({}, { status: 404 })
  const id = new URL(request.url).searchParams.get('id') || ''
  const headers = { 'Cache-Control': 'private, no-store' }
  if (/^steam-\d+$/.test(id)) {
    const steam = (await getActivity(true)).feeds.find((f) => f.platform === 'steam')
    if (steam?.history.some((g) => g.id === id)) {
      const store = await info(Number(id.slice(6)))
      return Response.json({ cover: https(store.value?.header_image) }, { headers })
    }
  }
  if (/^douban-[0-9]+$/.test(id)) {
    const films = await douban((await accounts()).douban?.id, true)
    const film = films.movies.find((m) => m.id === id)
    if (film) return Response.json({ cover: (await withPoster(film, false)).cover }, { headers })
  }
  return Response.json({}, { headers, status: 404 })
}
