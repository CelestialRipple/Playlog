import { siteOrigin } from '../lib/site-config.ts'
import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/v1/', '/api/import', '/api/account', '/api/status'],
    },
    sitemap: siteOrigin+'/sitemap.xml',
  }
}
