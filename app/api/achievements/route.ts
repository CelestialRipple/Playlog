import { demoMode, demoActivity } from '../../../lib/demo'
import { achievements, gameDetails } from '../../../lib/achievements'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const headers = { 'Cache-Control': 'private, no-store' }
  const id = params.get('detail')
  if (demoMode) {
    const games = demoActivity().feeds.flatMap((feed) => feed.history)
    if (id != null)
      return Response.json({ progress: games.find((g) => g.id === id)?.progress }, { headers })
    return Response.json(
      Object.fromEntries(games.filter((g) => g.progress).map((g) => [g.id, g.progress])),
      { headers },
    )
  }
  if (id != null) {
    const result = await gameDetails(id)
    return Response.json(result ?? {}, { headers, status: result ? 200 : 404 })
  }
  const ids = params.get('ids')?.split(',')
  if (ids && ids.length > 24) return Response.json({}, { headers, status: 400 })
  return Response.json(await achievements(ids), { headers })
}
