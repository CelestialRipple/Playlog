import { getActivity } from '../../../lib/activity'
import { designerData } from '../../../lib/designer'
import { initialProfile } from '../../../lib/gamecard'
import { siteOwner } from '../../../lib/site-config'

export async function GET() {
  return Response.json(
    designerData(siteOwner, false, initialProfile, (await getActivity(true)).feeds),
    {
      headers: { 'Cache-Control': 'private, no-store' },
    },
  )
}
