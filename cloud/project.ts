import {
  blogUrl,
  ownerName,
  shortcutUrl,
  siteOrigin,
  siteOwner,
  sourceUrl,
  siteTimeZone,
} from '../lib/site-config.ts'

export const localDb = '00000000-0000-4000-8000-000000000000'
export function deploymentConfig(env: Record<string, string | undefined> = process.env) {
  const name = env.PLAYLOG_WORKER || 'playlog'
  const database = env.PLAYLOG_DATABASE || name + '-db'
  const id = env.PLAYLOG_D1_ID || localDb
  if (![name, database].every((s) => /^[a-z][a-z0-9-]{1,61}[a-z0-9]$/.test(s)))
    throw Error('Use 3–63 lowercase letters, digits and hyphens for Worker and database names.')
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))
    throw Error('Invalid PLAYLOG_D1_ID')
  return { name, database, id }
}

// Explicit allowlist shared by the Worker bundle and both language builds.
export const publicSettings = {
  NEXT_PUBLIC_SITE_URL: siteOrigin,
  NEXT_PUBLIC_ADMIN_USERNAME: siteOwner,
  NEXT_PUBLIC_PROFILE_NAME: ownerName,
  NEXT_PUBLIC_BLOG_URL: blogUrl,
  NEXT_PUBLIC_SOURCE_URL: sourceUrl,
  NEXT_PUBLIC_SHORTCUT_URL: shortcutUrl,
  NEXT_PUBLIC_TIME_ZONE: siteTimeZone,
}
export function migrationSQL(name: string, sql: string, username = siteOwner) {
  if (!/^[a-z][a-z0-9_-]{2,29}$/.test(username)) throw Error('Invalid site owner')
  return name === '0002_members.sql' ? sql.replaceAll("'owner'", "'" + username + "'") : sql
}
