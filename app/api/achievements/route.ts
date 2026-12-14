import { achievements, gameDetails } from '../../../lib/achievements'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const headers = { 'Cache-Control': 'private, no-store' }
  const id = params.get('detail')
  if (id != null) {
    const result = await gameDetails(id)
    return Response.json(result ?? {}, { headers, status: result ? 200 : 404 })
  }
  const ids = params.get('ids')?.split(',')
  if (ids && ids.length > 24) return Response.json({}, { headers, status: 400 })
  return Response.json(await achievements(ids), { headers })
}
