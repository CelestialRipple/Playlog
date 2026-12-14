import { readLibrary } from '../../../lib/activity'
import { platforms } from '../../../lib/types'
import { accounts, connectionInfo } from '../../../lib/accounts'
import { startHistory } from '../../../lib/nintendo-history'
import { localWrite } from '../../../lib/local'
import { connect, InvalidConnection } from '../../../lib/connections'

function reply(body: object, status: number) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(request: Request) {
  if (!localWrite(request.headers)) return reply({ error: '仅限本机设置页。' }, 403)
  const length = Number(request.headers.get('content-length'))
  if (!Number.isSafeInteger(length) || length < 1 || length > 2 * 1024 * 1024)
    return reply({ error: '请求长度无效。' }, 413)
  try {
    const data = await request.json()
    if (length > 8192 && data?.action !== 'import-history')
      return reply({ error: '请求长度无效。' }, 413)
    if (data?.source === 'switch' && data.action === 'start-history')
      return reply({ url: startHistory() }, 200)
    if (data?.action === 'refresh-history' && data.source !== 'switch') {
      const source = platforms.find((platform) => platform === data.source)
      if (!source) return reply({ error: '未知平台。' }, 400)
      const account = (await accounts())[source]
      if (!account) return reply({ error: '请先配置连接。' }, 400)
      const library = await readLibrary(source, account, false, true)
      if (library.failed || library.stale)
        return reply({ error: '本次同步未完成，已保留上次记录。请稍后重试。' }, 502)
      return reply({ connections: await connectionInfo() }, 200)
    }
    return reply({ connections: await connect(data) }, 200)
  } catch (e) {
    if (e instanceof InvalidConnection) return reply({ error: e.message }, 400)
    return reply({ error: '无法读取或保存配置，请检查本机文件权限与加密密钥。' }, 500)
  }
}
