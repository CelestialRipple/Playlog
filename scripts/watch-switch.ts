import { setTimeout as sleep } from 'node:timers/promises'
import { nintendo } from '../lib/nintendo.ts'

import { accounts } from '../lib/accounts.ts'

do {
  const endpoint = (await accounts()).switch?.id
  if (!endpoint) {
    console.error('Switch 未连接，采集已停止。')
    process.exitCode = 1
    break
  }
  const feed = await nintendo(endpoint)
  console.log(
    new Date().toISOString(),
    feed.failed ? '同步失败' : feed.presence.state,
    feed.history.length,
    '条记录',
  )
  if (process.argv.includes('--once')) {
    if (feed.failed) process.exitCode = 1
    break
  }
  await sleep(65000)
} while (true)
