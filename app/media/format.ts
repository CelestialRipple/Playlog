import { siteTimeZone } from '../../lib/site-config.ts'
import { browserText } from '../../lib/i18n'
import type { Progress, Grades } from '../../lib/types'

const chineseDate = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric',
  day: 'numeric',
  timeZone: siteTimeZone,
  year: 'numeric',
})

const englishShort = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: siteTimeZone,
})

const englishFull = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: siteTimeZone,
})

export function day(date?: string, full = false) {
  if (!date) return ''
  if (browserText().en) return (full ? englishFull : englishShort).format(new Date(date))
  const {
    year,
    month,
    day: d,
  } = Object.fromEntries(chineseDate.formatToParts(new Date(date)).map((p) => [p.type, p.value]))
  return (full ? year + '年' : '') + month + '月' + d + '日'
}

export function playtime(minutes: number, precise = false) {
  const tr = browserText()

  if (precise && minutes >= 60)
    return (
      Math.floor(minutes / 60) +
      tr(' 小时') +
      (minutes % 60 ? ' ' + (minutes % 60) + tr(' 分钟') : '')
    )
  if (minutes < 60) return minutes + tr(' 分钟')
  return (Math.round(minutes / 6) / 10).toFixed(1).replace(/\.0$/, '') + tr(' 小时')
}

export function percentage(progress?: Progress) {
  if (!progress) return null
  const ratio =
    progress.percent ?? (progress.total ? (100 * progress.unlocked) / progress.total : null)
  return ratio == null ? null : Math.max(0, Math.min(100, Math.round(ratio)))
}

export const gradeNames: Record<keyof Grades, string> = {
  platinum: '白金',
  gold: '金',
  silver: '银',
  bronze: '铜',
}

export function timestamp(value: string) {
  const tr = browserText()

  const time = new Date(value)
  if (!Number.isFinite(time.getTime())) return tr('未知')
  return (
    day(value, true) +
    ' ' +
    time.toLocaleTimeString(browserText().locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: siteTimeZone,
    })
  )
}

export function lengthText(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
