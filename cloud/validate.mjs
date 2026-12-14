import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export function validate(dir) {
  const protectedValues = Object.entries(process.env)
    .filter(([key]) =>
      /^(?:PLAYLOG_APPS_READ_KEY|SESSION_KEY|READ_KEY|WRITE_KEY|STEAM_WEB_API_KEY|EGDATA_API_KEY|OPENXBL_API_KEY|PSN_REFRESH_TOKEN)$/.test(
        key,
      ),
    )
    .map(([, value]) => value)
  let count = 0
  const visit = (folder) => {
    for (const item of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, item.name)
      if (
        item.name.startsWith('.') ||
        item.name.endsWith('.map') ||
        item.name === 'settings' ||
        item.isSymbolicLink()
      )
        throw Error('Unexpected artifact')
      if (item.isDirectory()) {
        visit(path)
        continue
      }
      const data = readFileSync(path)
      if (
        protectedValues.some(
          (v) =>
            typeof v === 'string' &&
            v.length >= 8 &&
            (data.includes(v) || data.includes(encodeURIComponent(v))),
        )
      )
        throw Error('Credential detected in deployment output')
      if (
        data.includes('playlog_mock_view') ||
        data.includes('mock-dock') ||
        data.includes('connections.enc') ||
        data.includes('.playlog.key') ||
        data.includes('STEAM_WEB_API_KEY') ||
        data.includes('本机客户端')
      )
        throw Error('Unexpected private source in deployment output')
      count++
    }
  }
  visit(dir)
  console.log('Verified deployment files:', count)
}
