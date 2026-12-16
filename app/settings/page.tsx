import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { localSettings } from '../../lib/local'
import { connectionInfo, localArea } from '../../lib/accounts'
import Panel from './panel'
import './settings.css'

export const metadata = { title: '平台连接 · Playlog', robots: { index: false, follow: false } }
export default async function SettingsPage() {
  if (!localSettings(await headers())) notFound()
  return <Panel initial={await connectionInfo()} weatherEnabled={!!(await localArea())} />
}
