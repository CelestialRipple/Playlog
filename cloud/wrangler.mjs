import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

export function wrangler(
  args,
  { folder, capture = false, input, cwd = folder, interactive = false },
) {
  return execFileSync(
    process.execPath,
    [resolve('node_modules/wrangler/bin/wrangler.js'), ...args],
    {
      cwd,
      encoding: 'utf8',
      input,
      stdio: interactive
        ? 'inherit'
        : [input ? 'pipe' : 'ignore', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
      env: {
        ...Object.fromEntries(
          Object.entries(process.env).filter(([name]) =>
            /^(?:PATH|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|SystemRoot|TEMP|TMP|TMPDIR|LANG|LC_ALL|SHELL|XDG_CONFIG_HOME|CLOUDFLARE_[A-Z_]+|CF_API_TOKEN|CF_ACCOUNT_ID|HTTPS?_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS)$/i.test(
              name,
            ),
          ),
        ),
        ...(interactive ? {} : { CI: '1' }),
        WRANGLER_SEND_METRICS: 'false',
        WRANGLER_HIDE_BANNER: 'true',
        WRANGLER_LOG_SANITIZE: 'true',
        WRANGLER_LOG_PATH: resolve(folder, 'wrangler.log'),
      },
    },
  )
}
