import { demoMode, demoActivity } from '../../../lib/demo'
import { gameActive } from '../../../lib/types'
import { recentApp } from '../../../lib/recent-apps'
import { localSettings } from '../../../lib/local'
import { after } from 'next/server'
import { accounts } from '../../../lib/accounts'
import { syncDouban } from '../../../lib/douban'
import { getActivity } from '../../../lib/activity'

export async function GET(request: Request) {
  if (demoMode) return Response.json(demoActivity(), { headers: { 'Cache-Control': 'no-store' } })
  const config = await accounts()
  const activity = await getActivity(false, config)
  const apps = gameActive(activity.feeds) ? {} : await recentApp(localSettings(request.headers))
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
