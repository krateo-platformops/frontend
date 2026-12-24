import { Select } from 'antd'
import { createContext, type ReactNode, useContext, useLayoutEffect } from 'react'

import styles from './browserLocale.module.css'
import { useTranslation } from './chrome'
import { DEFAULT_LOCALE, type Locale, SUPPORTED_LOCALES } from './i18n'
import { LANGUAGE_NAMES, LANGUAGE_ORDER } from './languageNames'
import { getLocale, isSupportedLocale, setLocale, useLocale } from './locale'

/**
 * THE LANGUAGE OF A VISITOR WHO IS NOT SIGNED IN: their browser's.
 *
 * The browser's preference list (`navigator.languages`, in order, else `navigator.language`) is matched
 * against the supported locales by PRIMARY subtag (`it-IT` is `it`, `en-GB` is `en`); the first one that
 * matches wins, and a list with none (`fr`) is English. Nothing is stored: the next visit asks the
 * browser again, and a signed-in session never reads this (LocaleBoot decides there).
 */
export const localeFromBrowser = (preferred: readonly string[]): Locale => {
  for (const tag of preferred) {
    const [primary] = tag.trim().toLowerCase().split(/[-_]/)
    const match = SUPPORTED_LOCALES.find((locale) => locale === primary)
    if (match) { return match }
  }
  return DEFAULT_LOCALE
}

/** What this browser prefers: its list, else its one language, else nothing (a non-browser). */
export const browserPreferences = (): readonly string[] => {
  if (typeof navigator === 'undefined') { return [] }
  if (navigator.languages?.length > 0) { return navigator.languages }
  return navigator.language ? [navigator.language] : []
}

/**
 * A visitor can also CHOOSE (the switch below). The choice is kept in this browser only, in `localStorage`: no
 * account, no platform data. It wins over the browser's list, which stays the default.
 */
export const VISITOR_LOCALE_KEY = 'krateo-visitor-locale'

/** The language this visitor chose on a public page, or undefined when they never did (or storage is denied). */
export const readVisitorLocale = (): Locale | undefined => {
  try {
    const stored = localStorage.getItem(VISITOR_LOCALE_KEY)
    return isSupportedLocale(stored) ? stored : undefined
  } catch {
    return undefined
  }
}

const rememberVisitorLocale = (locale: Locale): void => {
  try { localStorage.setItem(VISITOR_LOCALE_KEY, locale) } catch { /* storage denied: not remembered */ }
}

/**
 * The language choice on the sign-in and public pages. A select, named by what it does and listing each language
 * in its own name, in the corner of the page; the choice is applied at once and kept in this browser.
 */
const VisitorLanguageSwitch = () => {
  const { t } = useTranslation()
  const locale = useLocale()
  return (
    <div className={styles.switch}>
      <Select
        aria-label={t('app.shell.language-switch.label')}
        onChange={(value: string) => {
          if (!isSupportedLocale(value)) { return }
          rememberVisitorLocale(value)
          setLocale(value).catch((error: unknown) => { console.error('language: could not apply the chosen language:', error) })
        }}
        options={LANGUAGE_ORDER.map((code) => ({ label: LANGUAGE_NAMES[code], value: code }))}
        size='small'
        value={locale}
      />
    </div>
  )
}

/**
 * Whether the page under BrowserLocale draws the switch itself, inside its own scroll container (LanguageSwitchHere). A page that scrolls
 * itself (the sign-in and the public pages: html and body do not scroll) must hold the switch in that container, or the switch stays on the
 * screen over whatever is scrolled under it.
 */
const PageDrawsSwitch = createContext(false)

/** Where a page that scrolls itself puts the language switch: first in its scroll container, which is `position: relative`. Nothing outside BrowserLocale. */
export const LanguageSwitchHere = () => (useContext(PageDrawsSwitch) ? <VisitorLanguageSwitch /> : null)

/**
 * Wraps a route that is OUTSIDE the signed-in shell (the sign-in page, its callbacks, the public pages):
 * it puts the browser's language in force before the first paint. The shell's LocaleBoot owns every
 * route inside it and is not touched: once a person is signed in their own decision replaces this.
 */
export const BrowserLocale = ({ children, pageDrawsSwitch = false }: { children: ReactNode; pageDrawsSwitch?: boolean }) => {
  useLayoutEffect(() => {
    const wanted = readVisitorLocale() ?? localeFromBrowser(browserPreferences())
    if (wanted !== getLocale()) {
      setLocale(wanted).catch((error: unknown) => { console.error('language: could not apply the browser language:', error) })
    }
  }, [])
  return (
    <PageDrawsSwitch.Provider value={pageDrawsSwitch}>
      {pageDrawsSwitch ? null : <VisitorLanguageSwitch />}
      {children}
    </PageDrawsSwitch.Provider>
  )
}
