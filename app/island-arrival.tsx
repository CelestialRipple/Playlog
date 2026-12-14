'use client'

import { useT } from './language'
import { usePathname } from 'next/navigation'
import { Divider, Loading } from 'animal-island-ui'
import { useEffect, useState } from 'react'

// On the dashboard the loading animation lives inside the television.
export default function IslandArrival() {
  const path = usePathname()?.replace(
    /^\/lang-en-(home|player|account|gamecard|player-card)$/,
    (_, key) => (key === 'home' ? '/' : '/' + key),
  )
  return path === '/' ||
    path === '/player' ||
    path === '/account' ||
    path === '/account/' ||
    (path?.startsWith('/u/') && !path.match(/\/gamecard\/?$/)) ? null : (
    <Arrival />
  )
}

function Arrival() {
  const tr = useT()

  const [active, setActive] = useState(true)

  useEffect(() => {
    const art = new Image()
    const start = performance.now()
    let reveal: number | undefined
    const ready = () => {
      reveal = window.setTimeout(
        () => setActive(false),
        Math.max(0, 460 - (performance.now() - start)),
      )
    }
    const timeout = window.setTimeout(() => setActive(false), 1800)
    art.onload = art.onerror = ready
    art.src = '/island.svg'
    return () => {
      art.onload = art.onerror = null
      window.clearTimeout(reveal)
      window.clearTimeout(timeout)
    }
  }, [])

  return (
    <div className="island-intro">
      <Loading
        type="circle"
        showBoat
        active={active}
        className="island-arrival"
        fadeDuration={0.48}
        tip={
          <>
            <Divider type="ocean-wave" className="arrival-waves" />
            <span className="arrival-message">{tr('Playlog 加载中')}</span>
          </>
        }
      />
    </div>
  )
}
