export type Locale = 'zh' | 'en'
export type Preference = Locale | 'auto'
export const localeCookie = 'playlog-lang'
export function preference(cookies: string): Preference {
  const setting = cookies
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(localeCookie + '='))
    ?.split('=')[1]
  return setting === 'en' || setting === 'zh' ? setting : 'auto'
}

// Keep the same order for equal preferences. Unsupported browsers get English.
export function resolveLocale(choice: Preference, languages: string): Locale {
  if (choice !== 'auto') return choice
  const ordered = languages
    .toLowerCase()
    .split(',')
    .map((entry) => {
      const [tag, weight] = entry.trim().split(/\s*;\s*q=/)
      return { lang: tag.split('-')[0], q: Number(weight ?? 1) }
    })
    .filter((item) => item.lang && item.lang !== '*' && item.q > 0 && item.q <= 1)
    .sort((a, b) => b.q - a.q)
  const match = ordered.find((item) => item.lang === 'zh' || item.lang === 'en')
  return match?.lang === 'zh' || !ordered.length ? 'zh' : 'en'
}

export function requestLocale(req: Request) {
  return resolveLocale(
    preference(req.headers.get('cookie') || ''),
    req.headers.get('accept-language') || '',
  )
}
