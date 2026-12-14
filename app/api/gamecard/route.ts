import { buildCard, initialProfile } from '../../../lib/gamecard'
import { getActivity } from '../../../lib/activity'

// The single-user server only reads its own catalog. Card editing stays in the browser.
export async function GET() {
  return Response.json(buildCard(initialProfile, (await getActivity(true)).feeds), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}
