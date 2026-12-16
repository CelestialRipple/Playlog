import { gameActive } from '../../../lib/types'
import { recentApp } from '../../../lib/recent-apps'
import { localSettings } from '../../../lib/local'
import { after } from 'next/server'
import { accounts } from '../../../lib/accounts'
import { syncDouban } from '../../../lib/douban'
import { getActivity, readPlatform } from '../../../lib/activity'
import { liveTrailer } from '../../../lib/trailers'

export async function GET(request: Request) {
  const config = await accounts()
  const params = new URL(request.url).searchParams
  if (params.has('trailer')) {
    const clip = await liveTrailer(params, (p) => readPlatform(p, config[p], true))
    return Response.json(clip ?? {}, { headers: { 'Cache-Control': 'private, no-store' } })
  }
  const activity = await getActivity(false, config)
  const apps = await recentApp(localSettings(request.headers), gameActive(activity.feeds))
  const id = config.douban?.id
  if (id)
    after(async () => {
      if ((await accounts()).douban?.id === id) await syncDouban(id)
    })
  return Response.json(
    { ...activity, ...apps },
    {
      headers: { 'Cache-Control': 'private, no-store' },
    },
  )
}
