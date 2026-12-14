import { siteOrigin } from '../lib/site-config.ts'
import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: siteOrigin+'/' }, { url: siteOrigin+'/gamecard' }]
}
