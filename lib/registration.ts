// Change this version when the terms a registrant accepts change.
export const registrationNoticeVersion = '2026-12-14'

export const invitationFileLimit = 4 * 1024 * 1024
export const invitationBlockLimit = 96 * 1024
export const invitationCountLimit = 300_000

export function invitationFile(text: string) {
  const codes = Array.from(
    new Set(
      text
        .split(/\r\n?|\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ).sort()
  if (
    !codes.length ||
    codes.length > invitationCountLimit ||
    codes.some((code) => code.length < 6 || code.length > 256 || /[\p{Cc}]/u.test(code))
  ) {
    throw Error('请提供 1 至 300,000 个注册码，每行一个，每个 6 至 256 个字符。')
  }
  const blocks: string[] = []
  const encoder = new TextEncoder()
  let lines: string[] = []
  let bytes = 0
  for (const code of codes) {
    const size = encoder.encode(code).length + 1
    if (bytes + size > invitationBlockLimit) {
      blocks.push(lines.join('\n'))
      lines = []
      bytes = 0
    }
    lines.push(code)
    bytes += size
  }
  blocks.push(lines.join('\n'))
  return { blocks, count: codes.length }
}
