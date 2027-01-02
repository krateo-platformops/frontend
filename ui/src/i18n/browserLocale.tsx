import { Select } from 'antd'
import { createContext, type ReactNode, useContext, useLayoutEffect } from 'react'

import styles from './browserLocale.module.css'
import { useTranslation } from './chrome'
import { type Locale } from './i18n'
import { LANGUAGE_NAMES, LANGUAGE_ORDER } from './languageNames'
import { getLocale, isSupportedLocale, setLocale, useLocale } from './locale'
import { browserPreferences, localeFromBrowser, readVisitorLocale, VISITOR_LOCALE_KEY } from './startHint'

/**
 * THE LANGUAGE OF A VISITOR WHO IS NOT SIGNED IN: their browser's (see startHint.ts, where the matching lives so that the first line of the
 * program can use it). A signed-in session never reads this (LocaleBoot decides there).
 */
export { browserPreferences, localeFromBrowser, readVisitorLocale, VISITOR_LOCALE_KEY }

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
    // The page's own header, a landmark: a screen reader's list of the page's parts includes it (WCAG 1.3.1).
    <header className={styles.switch}>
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
    </header>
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
