import { accounts } from '../lib/accounts.ts'
import { syncDouban } from '../lib/douban.ts'
const id = (await accounts()).douban?.id
if (!id) throw new Error('豆瓣未连接')
await syncDouban(id, console.log)
