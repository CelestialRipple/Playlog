// Inspect the Git index, including files staged with --force. Do not print matched values.
import { execFileSync } from 'node:child_process'
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
const entries = git('ls-files', '--stage', '-z').split('\0').filter(Boolean)
if (!entries.length) throw Error('Stage the files before checking the release.')
const forbidden =
  /(?:^|\/)(?:\.git|\.data|node_modules|coverage|backups|out|\.next|\.wrangler|\.dev\.vars[^/]*|\.env[^/]*|admin-login\.txt|keys\.json|target\.json|wrangler\.jsonc?|wrangler\.toml|[^/]*\.(?:sqlite\d*|db|key|enc|log|pem|vdf|item|xml|har)|(?:.*invite.*|.*invitation.*)\.txt)(?:\/|$)/i
const sensitive =
  /(?:-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|egk_live_)[\w-]{20,}|https:\/\/[^/\s:]+:[^/@\s]+@|(?:SESSION_KEY|READ_KEY|WRITE_KEY|PSN_REFRESH_TOKEN|OPENXBL_API_KEY|EGDATA_API_KEY|STEAM_WEB_API_KEY)[ \t]*=[ \t]*['"]?[a-zA-Z0-9_.-]{18,})/
const problems = []
for (const entry of entries) {
  const [info, ...rest] = entry.split('\t')
  const path = rest.join('\t')
  const [mode, oid, stage] = info.split(' ')
  if (
    !['100644', '100755'].includes(mode) ||
    stage !== '0' ||
    (path !== '.env.example' && forbidden.test(path))
  ) {
    problems.push(path)
    continue
  }
  const text = git('cat-file', 'blob', oid)
  if (sensitive.test(text)) problems.push(path)
}
if (problems.length)
  throw Error('Review private or unexpected files in the index: ' + problems.join(', '))
const env = git('show', ':.env.example')
if (/^[A-Z0-9_]*(?:SECRET|TOKEN|KEY|PASSWORD|D1_ID)=.+$/m.test(env))
  throw Error('Remove private defaults from the environment template.')
console.log('Checked', entries.length, 'staged files. Review new assets and diffs manually too.')
