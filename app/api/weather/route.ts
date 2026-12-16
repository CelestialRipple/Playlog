import { localArea, saveLocalArea } from '../../../lib/accounts'
import { readArea } from '../../../lib/area'
import { forecast, publicSky, weatherTTL } from '../../../lib/forecast'
import { localWrite } from '../../../lib/local'
import { sample, keyFor } from '../../../lib/cache'

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(request: Request) {
  if (new URL(request.url).search) return reply({}, 404)
  const area = await localArea()
  if (!area) return reply({})
  const cached = await sample(
    keyFor('weather', JSON.stringify(area)),
    weatherTTL,
    () => forecast(area),
    { disk: false },
  )
  return reply(publicSky(cached.value))
}

export async function POST(request: Request) {
  if (!localWrite(request.headers)) return reply({}, 403)
  const size = Number(request.headers.get('content-length'))
  if (!Number.isSafeInteger(size) || size < 1 || size > 512) return reply({}, 413)
  const input = (await request.json().catch(() => null))?.area
  const area = input === null ? null : readArea(input)
  if (area === undefined) return reply({}, 400)
  await saveLocalArea(area)
  return reply({ ok: true })
}
