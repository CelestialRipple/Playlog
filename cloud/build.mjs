import { execFileSync } from 'node:child_process'
import {
  mkdtempSync,
  mkdirSync,
  cpSync,
  symlinkSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  renameSync,
  existsSync,
  rmSync,
} from 'node:fs'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { bundle } from './bundle.ts'
import { validate } from './validate.mjs'
import { deploymentConfig, publicSettings, migrationSQL } from './project.ts'

process.umask(0o077)
const { name, database, id } = deploymentConfig()
const work = mkdtempSync(join(tmpdir(), 'playlog-next-'))
mkdirSync('out', { recursive: true })
const target = mkdtempSync(resolve('out', 'release-'))
try {
  for (const dir of ['app', 'app/gamecard', 'public', 'lib', 'public/music'])
    mkdirSync(join(work, dir))
  for (const src of [
    'app/site.tsx',
    'app/page-copy.ts',
    'app/about.tsx',
    'app/language.tsx',
    'app/language.css',
    'lib/locale.ts',
    'lib/area.ts',
    'lib/site-config.ts',
    'lib/registration.ts',
    'lib/i18n.ts',
    'lib/en.ts',
    'app/playlog-seo.tsx',
    'app/playlog-seo.css',
    'app/page-views.tsx',
    'lib/web-analytics.ts',
    'app/robots.ts',
    'app/sitemap.ts',
    'app/globals.css',
    'app/music.css',
    'app/dashboard.tsx',
    'app/analysis.tsx',
    'app/analysis.css',
    'app/annual-print.ts',
    'lib/analysis.ts',
    'lib/library.ts',
    'app/library.css',
    'app/portal.tsx',
    'app/local-import.tsx',
    'app/read-files.ts',
    'lib/steam-files.ts',
    'lib/steam-import.ts',
    'lib/epic-files.ts',
    'lib/local-records.ts',
    'lib/music-xml.ts',
    'lib/games.ts',
    'app/portal.css',
    'app/space.ts',
    'app/footer.tsx',
    'app/footer.css',
    'app/library.tsx',
    'app/ui.tsx',
    'app/music.tsx',
    'app/page-list.tsx',
    'lib/types.ts',
    'lib/sync-policy.ts',
    'lib/gamecard.ts',
    'lib/designer.ts',
    'lib/password-proof.ts',
    'app/gamecard/studio.tsx',
    'app/gamecard/library.tsx',
    'app/gamecard/rank.tsx',
    'app/gamecard/rank.css',
    'app/gamecard/studio.css',
    'app/gamecard/print.ts',
    'app/gamecard/view.tsx',
    'app/gamecard/card.css',
    'app/island.css',
    'app/island-arrival.tsx',
    'app/wallpaper.tsx',
    'app/navigation.tsx',
    'public/sprout.svg',
    'public/island.svg',
    ...['', '-phone', '-mac', '-psn', '-steam', '-xbox', '-switch'].flatMap((mode) =>
      ['', '-tall'].flatMap((view) =>
        ['', '-night'].map((light) => 'public/lounge' + mode + view + light + '.webp'),
      ),
    ),
    'public/turntable.webp',
    'public/solar-pq.avif',
    'tsconfig.json',
    'package.json',
  ])
    cpSync(src, join(work, src))
  for (const dir of ['app/collection', 'app/room', 'app/account', 'app/media'])
    cpSync(dir, join(work, dir), { recursive: true })
  symlinkSync(resolve('node_modules'), join(work, 'node_modules'), 'dir')
  // The Worker chooses the prerendered language without changing public URLs.
  // Neither variant includes personal snapshots or account state.
  for (const lang of ['zh', 'en']) {
    const group = join(work, 'app', '(' + lang + ')')
    mkdirSync(group)
    writeFileSync(
      join(group, 'layout.tsx'),
      `import Site, {metadata} from '../site'
export {metadata}
export default function Layout({children}:{children:React.ReactNode}){
  return <Site lang="${lang}">{children}</Site>
}`,
    )
    for (const [slug, title] of [
      ['home', ''],
      ['gamecard', ''],
      ['account', lang === 'en' ? 'Account settings' : '账号与设置'],
      ['player', lang === 'en' ? 'Player profile' : '玩家主页'],
      ['player-card', lang === 'en' ? 'Player card' : '玩家名片'],
    ]) {
      const route = lang === 'en' ? 'lang-en-' + slug : slug === 'home' ? '' : slug
      const dir = join(group, route)
      mkdirSync(dir, { recursive: true })
      const base = route ? '../..' : '..'
      const markup = {
        home: `<><SiteIdentity lang="${lang}"/><Portal overview={<Overview/>}/></>`,
        gamecard: '<CardPage intro={<CardIntro/>}/>',
        account: '<Portal/>',
        player: '<Portal/>',
        'player-card': '<CardPage/>',
      }[slug]
      const meta = title
        ? `{title:'${title} · Playlog',robots:{index:false,follow:false}}`
        : `pageMetadata('${lang}',${slug === 'gamecard'})`
      writeFileSync(
        join(dir, 'page.tsx'),
        `import Portal from '${base}/portal'
import { CardPage } from '${base}/gamecard/studio'
import { Overview, SiteIdentity, CardIntro, pageMetadata } from '${base}/playlog-seo'
export const metadata = ${meta}
export default function Page() {return ${markup}}`,
      )
    }
  }
  writeFileSync(
    join(work, 'next.config.mjs'),
    "export default {output:'export',images:{unoptimized:true},poweredByHeader:false,devIndicators:false}",
  )
  execFileSync(
    process.execPath,
    [resolve('node_modules/next/dist/bin/next'), 'build', '--webpack'],
    {
      cwd: work,
      stdio: 'inherit',
      env: {
        PATH: process.env.PATH,
        HOME: work,
        TMPDIR: tmpdir(),
        NEXT_TELEMETRY_DISABLED: '1',
        ...publicSettings,
        NEXT_PUBLIC_PLAYLOG_PORTAL: '1',
        NODE_ENV: 'production',
      },
    },
  )
  cpSync(join(work, 'out'), join(target, 'assets'), { recursive: true })
  writeFileSync(
    join(target, 'assets', '_headers'),
    `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' https://video.akamai.steamstatic.com; img-src 'self' https: data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'
`,
  )
  // Always start from an empty catalog. Connect accounts via /account.
  await bundle(
    {
      feeds: [],
      douban: { movies: [], configured: false, degraded: false, stale: false },
      music: { tracks: [] },
    },
    join(target, 'worker.mjs'),
  )
  mkdirSync(join(target, 'migrations'))
  for (const file of readdirSync('cloud/migrations')
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    const sql = readFileSync(join('cloud/migrations', file), 'utf8')
    writeFileSync(join(target, 'migrations', file), migrationSQL(file, sql))
  }
  const settings = {
    name,
    main: 'worker.mjs',
    compatibility_date: '2025-06-01',
    compatibility_flags: ['nodejs_compat'],
    workers_dev: true,
    preview_urls: false,
    observability: { enabled: false },
    upload_source_maps: false,
    assets: {
      run_worker_first: ['/*', '!/_next/*'],
      directory: 'assets',
      binding: 'ASSETS',
      not_found_handling: 'none',
    },
    d1_databases: [
      { binding: 'DB', database_name: database, database_id: id, migrations_dir: 'migrations' },
    ],
    triggers: { crons: ['17 3 * * *', '* * * * *'] },
    durable_objects: { bindings: [{ name: 'CURRENT', class_name: 'CurrentApp' }] },
    migrations: [{ tag: 'v1', new_sqlite_classes: ['CurrentApp'] }],
  }
  writeFileSync(join(target, 'wrangler.json'), JSON.stringify(settings, null, 2))
  validate(target)
  const previous = target + '-previous'
  if (existsSync('out/cloud')) renameSync('out/cloud', previous)
  try {
    renameSync(target, 'out/cloud')
  } catch (error) {
    if (existsSync(previous)) renameSync(previous, 'out/cloud')
    throw error
  }
  // Remove the replaced, generated build only.
  if (existsSync(previous)) rmSync(previous, { recursive: true, force: true })
  console.log('Built empty Playlog site for', publicSettings.NEXT_PUBLIC_SITE_URL)
} finally {
  rmSync(work, { recursive: true, force: true })
}
