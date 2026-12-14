import type { NextConfig } from 'next'

const config: NextConfig = {
  ...(process.env.PLAYLOG_STANDALONE === '1' ? { output: 'standalone' as const } : {}),
  outputFileTracingExcludes: {
    '/*': ['./.data/**/*', './.playlog.key', './.env*', './out/**/*', './backups/**/*'],
  },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/settings',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; form-action 'self'; base-uri 'self'",
          },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
    ]
  },
  serverExternalPackages: ['cheerio', 'psn-api'],
}

export default config
