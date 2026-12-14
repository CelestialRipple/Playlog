'use client'

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Languages, Check, Monitor } from 'lucide-react'
import {
  localeCookie,
  preference,
  resolveLocale,
  type Locale,
  type Preference,
} from '../lib/locale'
import { pageCopy } from './page-copy'
import { translations } from '../lib/i18n'
import './language.css'

const Language = createContext({
  tr: translations.zh,
  choice: 'auto' as Preference,
  choose: (() => {}) as (value: Preference) => void,
})
export const useT = () => useContext(Language).tr

export function LanguageProvider({
  children,
  initial = 'zh',
}: {
  children: ReactNode
  initial?: Locale
}) {
  const [choice, setChoice] = useState<Preference>('auto')
  const [lang, setLang] = useState(initial)
  function apply(value: Preference) {
    const current = resolveLocale(value, navigator.languages?.join(',') || navigator.language)
    document.documentElement.lang = translations[current].locale
    const { pathname } = location
    if (pathname === '/' || /^\/gamecard\/?$/.test(pathname)) {
      const copy = pageCopy[current]
      document.title = pathname === '/' ? copy.home : copy.card
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute('content', pathname === '/' ? copy.description : copy.cardDescription)
    }
    setChoice(value)
    setLang(current)
  }
  useEffect(() => {
    const update = () => apply(preference(document.cookie))
    update()
    window.addEventListener('languagechange', update)
    window.addEventListener('pageshow', update)
    return () => {
      window.removeEventListener('languagechange', update)
      window.removeEventListener('pageshow', update)
    }
  }, [])
  function choose(value: Preference) {
    document.cookie =
      localeCookie +
      '=' +
      value +
      '; Path=/; Max-Age=' +
      (value === 'auto' ? 0 : 31536000) +
      '; SameSite=Lax' +
      (location.protocol === 'https:' ? '; Secure' : '')
    apply(value)
  }
  return (
    <Language.Provider value={{ tr: translations[lang], choice, choose }}>
      {children}
    </Language.Provider>
  )
}

export function LanguagePicker() {
  const { tr, choice, choose } = useContext(Language)
  const id = useId()
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = tr.en ? 'Language' : '语言'
  return (
    <div className="language-picker">
      <button
        type="button"
        className="lang-trigger"
        ref={trigger}
        popoverTarget={id}
        aria-label={label + ' · ' + (tr.en ? 'English' : '简体中文')}
        title={label}
      >
        <Languages size={18} />
        <span>{tr.en ? 'EN' : '中'}</span>
      </button>
      <div
        id={id}
        className="lang-options"
        role="group"
        aria-label={label}
        popover="auto"
        ref={menu}
      >
        {(['auto', 'zh', 'en'] as const).map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={choice === value}
            lang={value === 'auto' ? undefined : translations[value].locale}
            onClick={() => {
              choose(value)
              menu.current?.hidePopover()
              trigger.current?.focus()
            }}
          >
            {value === 'auto' && <Monitor size={16} />}
            {value === 'auto'
              ? tr.en
                ? 'Follow browser'
                : '跟随浏览器'
              : value === 'zh'
                ? '简体中文'
                : 'English'}
            {choice === value && <Check size={17} />}
          </button>
        ))}
      </div>
    </div>
  )
}
