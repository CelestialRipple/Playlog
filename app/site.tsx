import { siteOrigin } from '../lib/site-config.ts'
import type { Metadata } from 'next'
import 'animal-island-ui/style'
import './globals.css'
import './island.css'
import { BackTop, Cursor } from 'animal-island-ui'
import { Wallpaper } from './wallpaper'
import IslandArrival from './island-arrival'
import { LanguageProvider } from './language'
import { PageViews } from './page-views'

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: 'Playlog',
  icons: { icon: '/sprout.svg' },
}

export default function Site({
  children,
  lang = 'zh',
}: {
  children: React.ReactNode
  lang?: 'zh' | 'en'
}) {
  return (
    <html lang={lang === 'en' ? 'en-US' : 'zh-CN'}>
      <body>
        <PageViews />
        <LanguageProvider initial={lang}>
          <Cursor forceAll>
            <IslandArrival />
            <div className="island-page">
              <Wallpaper />
              {children}
              <BackTop className="island-top" visibilityHeight={580} />
            </div>
          </Cursor>
        </LanguageProvider>
      </body>
    </html>
  )
}
