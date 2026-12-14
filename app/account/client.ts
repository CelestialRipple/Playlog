import type { AccountInfo, Result } from './types'
import type { FormEvent } from 'react'
import { browserText } from '../../lib/i18n'

export function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget))
}

export function call(input?: undefined, offset?: number): Promise<AccountInfo>
export function call(input: {
  action: 'picture'
  mode: string
}): Promise<{ challenge: string; image: string }>
export function call(input: Record<string, unknown>): Promise<Result>
export async function call(input?: Record<string, unknown>, offset = 0) {
  const tr = browserText()

  const res = await fetch('/api/account' + (offset ? '?offset=' + offset : ''), {
    method: input ? 'POST' : 'GET',
    headers: input ? { 'Content-Type': 'application/json', 'X-Playlog': '1' } : {},
    body: input ? JSON.stringify(input) : undefined,
    cache: 'no-store',
    credentials: 'same-origin',
    redirect: 'error',
    signal: AbortSignal.timeout(35000),
  })
  const result = await res.json()
  if (!res.ok) throw Error(result.error || tr('暂时无法操作，请重试。'))
  return result
}
