import { type ReactNode, useLayoutEffect } from 'react'

import { DEFAULT_LOCALE, type Locale, SUPPORTED_LOCALES } from './i18n'
import { getLocale, setLocale } from './locale'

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
 * Wraps a route that is OUTSIDE the signed-in shell (the sign-in page, its callbacks, the public pages):
 * it puts the browser's language in force before the first paint. The shell's LocaleBoot owns every
 * route inside it and is not touched: once a person is signed in their own decision replaces this.
 */
export const BrowserLocale = ({ children }: { children: ReactNode }) => {
  useLayoutEffect(() => {
    const wanted = localeFromBrowser(browserPreferences())
    if (wanted !== getLocale()) {
      setLocale(wanted).catch((error: unknown) => { console.error('language: could not apply the browser language:', error) })
    }
  }, [])
  return <>{children}</>
}
