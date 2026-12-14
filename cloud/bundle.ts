import { publicSettings } from './project.ts'
import { resolve, basename } from 'node:path'
import { build } from 'esbuild'
export async function bundle(snapshot: unknown, outfile: string) {
  const adapters: Record<string, string> = {
    'activity.ts': 'catalog.ts',
    'accounts.ts': 'runtime.ts',
    'steam-client.ts': 'runtime.ts',
    'psn-session.ts': 'psn-session.ts',
    'cache.ts': 'runtime.ts',
  }
  await build({
    entryPoints: ['cloud/worker.ts'],
    bundle: true,
    minify: true,
    target: 'es2022',
    format: 'esm',
    platform: 'neutral',
    conditions: ['react-server', 'import', 'default'],
    mainFields: ['module', 'main'],
    external: ['node:*', 'cloudflare:sockets'],
    inject: [resolve('cloud/fetch.ts')],
    alias: { cheerio: 'cheerio/slim' },
    define: {
      ...Object.fromEntries(
        Object.entries(publicSettings).map(([k, v]) => ['process.env.' + k, JSON.stringify(v)]),
      ),
      __INITIAL__: JSON.stringify(JSON.stringify(snapshot)),
      'process.env.TMDB_POSTERS': '"on"',
    },
    outfile,
    plugins: [
      {
        name: 'cloud-bindings',
        setup(b) {
          b.onResolve(
            { filter: /^\.\/(accounts|activity|steam-client|psn-session|cache)\.ts$/ },
            (args) => {
              if (args.resolveDir === resolve('lib'))
                return { path: resolve('cloud', adapters[basename(args.path)]) }
            },
          )
        },
      },
    ],
  })
}
