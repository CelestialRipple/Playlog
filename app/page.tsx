import { headers } from 'next/headers'
import { localSettings } from '../lib/local'
import { connection } from 'next/server'
import { readMusic } from '../lib/music'
import { getActivity } from '../lib/activity'
import Dashboard from './dashboard'
import { Overview, SiteIdentity, homeMetadata } from './playlog-seo'
export const metadata = homeMetadata

export default async function Home() {
  await connection()
  const canEdit = localSettings(await headers())
  const [initial, music] = await Promise.all([getActivity(true), readMusic(canEdit)])
  return (
    <>
      <SiteIdentity />
      <Dashboard overview={<Overview />} canEdit={canEdit} initial={initial} music={music} />
    </>
  )
}
