import type { AwardReport, ConnectionInfo } from '../../lib/types'
import type { AnalyticsSetting } from '../../lib/web-analytics'

type Access = 'on' | 'off' | 'pending'

export type User = {
  id: string
  role: 'admin' | 'user'
  email?: string
  created: number
  last_login: number
  setup?: boolean
  hasPassword: boolean
  recovered: boolean
  published: number
  disabled: number
  api: Access
  embed: Access
}

export type Device = 'iPhone' | 'Mac'

export type AccountInfo = {
  avatar?: string
  weatherEnabled?: boolean
  devices: Record<Device, 'off' | 'shared' | 'personal'>
  method: 'email' | 'password' | 'both'
  open: boolean
  invite: boolean
  inviteUrl?: string
  mailReady: boolean
  user?: User
  connections: (ConnectionInfo & { online?: boolean })[]
  admin?: {
    inviteUrl?: string
    analytics: AnalyticsSetting
    list: User[]
    counts: { total: number; pending: number }
    offset: number
    keyCount: number
    fileCount: number
    usedCount: number
    reusable: boolean
    smtp: { port: number; username: string; from: string; host: string } | null
  }
}

export type Result = {
  report?: AwardReport
  receipt?: string
  queued?: boolean
  setup?: boolean
  at?: string | null
  ok?: boolean
  url?: string
  id?: string
  token?: string
}

export type Send = (
  input: Record<string, unknown>,
  success?: string,
  refresh?: boolean,
) => Promise<Result | undefined>
