import { siteOrigin as base } from '../lib/site-config.ts'
import type { Metadata } from 'next'
import type { Locale } from '../lib/locale'
import { pageCopy } from './page-copy'
export { Overview, CardIntro } from './about'
export function pageMetadata(lang: Locale, card = false): Metadata {
  const copy = pageCopy[lang]
  const title = card ? copy.card : copy.home
  const description = card ? copy.cardDescription : copy.description
  const path = card ? '/gamecard' : '/'
  const url = new URL(path, base).href
  const image = base + '/lounge.webp'
  return {
    title,
    description,
    applicationName: 'Playlog',
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: 'Playlog',
      locale: copy.lang.replace('-', '_'),
      type: 'website',
      images: [{ url: image, width: 1440, height: 900, alt: copy.alt }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
  }
}
export const homeMetadata = pageMetadata('zh')
export const cardMetadata = pageMetadata('zh', true)
export function SiteIdentity({ lang = 'zh' }: { lang?: Locale }) {
  const { description, lang: inLanguage, features } = pageCopy[lang]
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': base + '/#website',
        name: 'Playlog',
        url: base + '/',
        description,
        inLanguage,
      },
      {
        '@type': 'WebApplication',
        '@id': base + '/#application',
        name: 'Playlog',
        url: base + '/',
        description,
        applicationCategory: 'EntertainmentApplication',
        operatingSystem: 'Web',
        inLanguage,
        isPartOf: { '@id': base + '/#website' },
        image: base + '/lounge.webp',
        featureList: features,
      },
    ],
  }
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  )
}
