import { siteOwner } from '../../../../lib/site-config.ts'
import { getActivity } from '../../../../lib/activity'
import { printCover } from '../../../../lib/designer'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  if (params.get('player') !== siteOwner || !params.get('game'))
    return new Response(null, { status: 404 })
  return printCover((await getActivity(true)).feeds, params.get('game')!)
}
