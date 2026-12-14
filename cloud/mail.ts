import { siteOrigin } from '../lib/site-config.ts'
import { connect, type Socket } from 'cloudflare:sockets'
import { Buffer } from 'node:buffer'
import { field, Problem } from './secure.ts'

export type SMTP = {
  host: string
  port: 465 | 587
  username: string
  password: string
  from: string
}
export function email(v: unknown) {
  const value = field(v, 254).toLowerCase()
  if (!/^[a-z0-9_.+'%-]{1,64}@[a-z0-9.-]+\.[a-z]{2,63}$/.test(value) || value.includes('..'))
    throw new Problem('请填写有效的邮箱。')
  return value
}
export function smtpConfig(body: Record<string, unknown>, last?: SMTP): SMTP {
  const host = field(body.host).toLowerCase(),
    port = Number(body.port),
    username = field(body.username)
  const password =
    field(body.password, 1024) ||
    (last?.host === host && last.username === username && last.port === port ? last.password : '')
  if (
    !/^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(host) ||
    /\.(local|internal|localhost|invalid|test)$/.test(host) ||
    !username ||
    !password ||
    (port !== 465 && port !== 587)
  )
    throw new Problem('请检查 SMTP 域名、端口、账号与授权码。更换服务器或账号时请重新填写授权码。')
  return { host, port, username, password, from: email(body.from) }
}
const b64 = (v: string) => Buffer.from(v, 'utf8').toString('base64')
export function mail(config: SMTP, to: string, subject: string, message: string) {
  return execute(config, { recipient: email(to), subject, message })
}
export function testSMTP(config: SMTP) {
  return execute(config)
}
const issues = {
  connect: 'SMTP 连接失败，请核对数据中心对应的服务器、端口与 TLS 设置。',
  hello: 'SMTP 握手失败，请检查端口或服务商的访问限制。',
  tls: '无法建立加密连接，请确认 587 支持 STARTTLS，或改用 465。',
  login: 'SMTP 登录失败，请核对服务器、完整邮箱和应用专用密码，并确认账号允许 SMTP。',
  sender: '发件地址被拒绝，请先使用登录邮箱，或确认该地址是此账号可用的发件别名。',
  recipient: '收件地址被拒绝，请核对收件地址和邮箱的外发策略。',
  delivery: '邮件提交失败，请检查发件别名、发送限额与邮件服务商的外发策略。',
}
async function execute(
  config: SMTP,
  data?: { recipient: string; subject: string; message: string },
) {
  let stage: keyof typeof issues = 'connect'
  let status = ''
  const { host: hostname, port, from, username, password } = config
  const encoder = new TextEncoder(),
    decoder = new TextDecoder()
  let sock: Socket | undefined,
    reader: ReadableStreamDefaultReader<Uint8Array>,
    writer: WritableStreamDefaultWriter<Uint8Array>
  let buffer = ''
  function attachSocket(s: Socket) {
    sock = s
    reader = s.readable.getReader()
    writer = s.writable.getWriter()
  }
  async function reply(code: number) {
    let text = ''
    for (;;) {
      while (!buffer.includes('\r\n')) {
        const chunk = await reader.read()
        if (chunk.done) throw Error()
        buffer += decoder.decode(chunk.value)
        if (buffer.length + text.length > 16384) throw Error()
      }
      const i = buffer.indexOf('\r\n')
      const line = buffer.slice(0, i)
      buffer = buffer.slice(i + 2)
      if (line.slice(0, 3) !== String(code) || ![' ', '-'].includes(line[3])) {
        // Server greetings, addresses and echoed command text must never leave the Worker.
        status = /^[45]\d\d[ -]/.test(line) ? line.slice(0, 3) : ''
        throw Error()
      }
      text += line + '\n'
      if (line[3] === ' ') return text
    }
  }
  async function command(value: string, code: number) {
    await writer.write(encoder.encode(value + '\r\n'))
    return reply(code)
  }
  async function send() {
    attachSocket(connect({ hostname, port }, { secureTransport: port === 465 ? 'on' : 'starttls' }))
    await reply(220)
    stage = 'hello'
    let capabilities = await command('EHLO ' + new URL(siteOrigin).hostname, 250)
    if (port === 587) {
      stage = 'tls'
      if (!/\bSTARTTLS\b/i.test(capabilities)) throw Error()
      await command('STARTTLS', 220)
      if (buffer) throw Error()
      reader.releaseLock()
      writer.releaseLock()
      attachSocket(sock!.startTls())
      capabilities = await command('EHLO ' + new URL(siteOrigin).hostname, 250)
    }
    stage = 'login'
    if (/AUTH[^\n]*\bPLAIN\b/i.test(capabilities))
      await command('AUTH PLAIN ' + b64('\0' + username + '\0' + password), 235)
    else {
      await command('AUTH LOGIN', 334)
      await command(b64(username), 334)
      await command(b64(password), 235)
    }
    stage = 'sender'
    await command('MAIL FROM:<' + from + '>', 250)
    if (!data) {
      // Stop at the envelope. Never submit a recipient or a message during a settings test.
      await command('RSET', 250)
      return
    }
    const { recipient, subject, message } = data
    stage = 'recipient'
    await command('RCPT TO:<' + recipient + '>', 250)
    stage = 'delivery'
    await command('DATA', 354)
    await command(
      [
        'From: Playlog <' + from + '>',
        'To: <' + recipient + '>',
        'Date: ' + new Date().toUTCString(),
        'Subject: =?UTF-8?B?' + b64(subject) + '?=',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        ...(b64(message).match(/.{1,76}/g) || []),
        '.',
      ].join('\r\n'),
      250,
    )
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      send(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error()), 15000)
      }),
    ])
  } catch {
    throw new Problem(issues[stage] + (status ? '（SMTP ' + status + '）' : ''), 503)
  } finally {
    clearTimeout(timer)
    void sock?.close().catch(() => {})
  }
}
