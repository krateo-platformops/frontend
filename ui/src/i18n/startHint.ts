import { DEFAULT_LOCALE, isSupportedLocale, type Locale, SUPPORTED_LOCALES } from './locales'

/**
 * WHICH LANGUAGE A VISITOR WILL MOST LIKELY NEED, known from the browser alone (no import beyond `locales.ts`: it runs at the first line of
 * the program, startup.ts). The browser's preference list (`navigator.languages`, in order, else `navigator.language`) is matched against
 * the supported locales by PRIMARY subtag (`it-IT` is `it`, `en-GB` is `en`); the first that matches wins, a list with none (`fr`) is English.
 * Nothing is stored: the next visit asks the browser again. A visitor's own choice on a public page (`VISITOR_LOCALE_KEY`) wins over the list.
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
 * A visitor can also CHOOSE (the switch on the sign-in and public pages). The choice is kept in this browser only, in `localStorage`: no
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

/** The language a person who is not signed in gets, and the best guess for one who is (LocaleBoot decides later). */
export const likelyLocale = (): Locale => readVisitorLocale() ?? localeFromBrowser(browserPreferences())
