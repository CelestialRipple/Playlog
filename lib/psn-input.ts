import 'server-only'

export class InvalidConnection extends Error {}

// Only the local save endpoint consumes login material. Persisted PSN accounts always use refresh tokens.
export function psnInput(input: unknown, method: unknown) {
  if (typeof input !== 'string') throw new InvalidConnection('请填写 PSN 授权信息。')
  if (method !== undefined && method !== 'npsso' && method !== 'refresh')
    throw new InvalidConnection('请选择 PSN 授权方式。')
  let value = input.trim()
  const formatError = '请粘贴索尼返回的 64 位 NPSSO 值，或包含 npsso 字段的完整 JSON。'
  const wrapped = value.startsWith('{')
  if (wrapped) {
    let data: unknown
    try {
      data = JSON.parse(value)
    } catch {
      throw new InvalidConnection(formatError)
    }
    if (!data || typeof data !== 'object' || !('npsso' in data) || typeof data.npsso !== 'string')
      throw new InvalidConnection(
        '没有找到 npsso 字段。请先在同一浏览器登录 PlayStation，再打开索尼授权页。',
      )
    value = data.npsso.trim()
  }
  if (method === 'refresh' && wrapped)
    throw new InvalidConnection('这是 NPSSO 数据，请切换到 NPSSO 授权。')
  // The previous form omitted the method. Keep already-open forms working.
  const isNpsso = method === 'npsso' || (method === undefined && (wrapped || value.length === 64))
  if (isNpsso && !/^[a-zA-Z0-9._~+/=-]{64}$/.test(value)) throw new InvalidConnection(formatError)
  if (
    !isNpsso &&
    (!/^[\x21-\x7e]{8,4096}$/.test(value) || (value.startsWith('eyJ') && value.split('.').length === 3))
  )
    throw new InvalidConnection('请输入 Refresh Token。请勿使用短期访问令牌或密码。')
  return { npsso: isNpsso, value }
}
