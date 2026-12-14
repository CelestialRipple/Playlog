import { messages } from './en.ts'
import type { Locale } from './locale.ts'

const singular: Readonly<Record<string, string>> = {
  首: 'track',
  件: 'item',
  项: 'item',
  条记录: 'record',
  款: 'game',
  ' 款': ' game',
  ' 款游戏': ' game',
  款游戏: 'game',
  项筛选: 'filter',
  ' 次游玩': ' session',
  '款。': 'game.',
  '款，其中': 'game,',
  '个月、': 'month and ',
  '个平台。': 'platform. ',
  ' 款有成就或奖杯记录': ' game with progress data',
}
function translator(lang: Locale) {
  const en = lang === 'en'
  return Object.assign(
    (text: string, count?: number) => {
      if (!en) return text
      if (count === 1 && Object.hasOwn(singular, text)) return singular[text]
      return Object.hasOwn(messages, text) ? messages[text] : text
    },
    { en, locale: en ? 'en-US' : 'zh-CN', lang },
  )
}
export const translations = { zh: translator('zh'), en: translator('en') }

// For browser-only work outside React, such as drawing an exported image.
export function browserText() {
  return translations[
    typeof document !== 'undefined' && document.documentElement.lang.startsWith('en') ? 'en' : 'zh'
  ]
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function groupLabel(name: string, tr: typeof translations.zh) {
  if (!tr.en) return name
  const month = /^(\d{1,2})月$/.exec(name)
  return month ? (months[Number(month[1]) - 1] ?? name) : tr(name)
}
