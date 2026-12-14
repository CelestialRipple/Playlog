'use client'
import { useEffect } from 'react'
import { publicView, type PageCounter } from '../lib/web-analytics'

// The Worker supplies this meta tag only on public documents. No external
// script runs in the page, and raw hashes, queries and player IDs stay local.
export function PageViews() {
  useEffect(() => {
    const config = document.querySelector<HTMLMetaElement>('meta[name="playlog-counter"]')?.content
    if (
      !config ||
      navigator.doNotTrack === '1' ||
      (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl
    )
      return
    let counter: PageCounter
    try {
      counter = JSON.parse(decodeURIComponent(config))
    } catch {
      return
    }
    if (counter.domains && !counter.domains.includes(location.hostname)) return
    let last = ''
    function send() {
      const view = publicView(location.pathname, location.hash)
      if (!view || last === view.url) return
      last = view.url
      const umami = counter.provider === 'Umami'
      const data = umami
        ? {
            type: 'event',
            payload: {
              website: counter.site,
              hostname: location.hostname,
              url: view.url,
              title: 'Playlog · ' + view.title,
              language: navigator.language,
              screen: screen.width + 'x' + screen.height,
              referrer: '',
            },
          }
        : { domain: counter.site, name: 'pageview', url: location.origin + view.url }
      void fetch(counter.endpoint, {
        method: 'POST',
        body: JSON.stringify(data),
        headers: { 'Content-Type': umami ? 'application/json' : 'text/plain' },
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        keepalive: true,
        credentials: 'omit',
      }).catch(() => {})
    }
    const timer = setTimeout(send, 0)
    window.addEventListener('hashchange', send)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('hashchange', send)
    }
  }, [])
  return null
}
