'use client'
import dynamic from 'next/dynamic'
import { AccountLoading } from './account/loading'
import './portal.css'
import type { Activity, MusicLibrary } from '../lib/types'
import { type ReactNode, useState, useEffect } from 'react'
import { useT } from './language'
import { usePath, island, apiPath } from './space'
import Dashboard from './dashboard'
const Account = dynamic(() => import('./account/panel').then((module) => module.Account), {
  loading: AccountLoading,
})

const empty: Activity = {
  feeds: [],
  douban: { configured: false, movies: [], stale: false, degraded: false },
}

export default function Portal({ overview }: { overview?: ReactNode }) {
  const tr = useT()

  const [intro, setIntro] = useState<{ initial: Activity; music: MusicLibrary }>()
  const path = usePath()
  const uid = island(path)
  const account = path === '/account' || path === '/account/'
  useEffect(() => {
    if (!path || account) return
    const ctrl = new AbortController()
    fetch(apiPath('opening'), { signal: ctrl.signal, cache: 'no-store' })
      .then((r) => {
        if (!r.ok) throw Error()
        return r.json()
      })
      .then(setIntro)
      .catch(() => {})
    return () => ctrl.abort()
  }, [path, account])
  useEffect(() => {
    if (uid) document.title = uid + tr(' 的娱乐室 · Playlog')
  }, [uid, tr])
  if (!path && !overview) return null
  if (account) return <Account />
  return (
    <Dashboard
      overview={overview}
      key={uid}
      initial={intro?.initial ?? empty}
      music={intro?.music ?? { tracks: [] }}
      canEdit={false}
    />
  )
}
