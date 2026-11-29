import { useTranslation } from 'react-i18next'

import { DEFAULT_LOCALE, i18n, type Locale, SUPPORTED_LOCALES } from './i18n'

/**
 * THE LOCALE, THROUGH ONE API.
 *
 * STEP 1: THE LOCALE IS FIXED TO EN. Nothing here reads `navigator.language`, a stored preference
 * or a URL, and nothing outside tests calls `setLocale`. The language switcher is new UI that needs
 * an approved mockup, and antd's and dayjs's locale follow the same value in a later step. When both
 * exist they plug in HERE: the switcher calls `setLocale`, `useLocale` re-renders what depends on it,
 * and no widget, resolver or catalog changes.
 */
export const isSupportedLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value)

/** The locale in force now. Always a supported one. */
export const getLocale = (): Locale => {
  const current = i18n.language
  return isSupportedLocale(current) ? current : DEFAULT_LOCALE
}

/** Change the locale. An unsupported value is refused rather than coerced, so a typo is visible. */
export const setLocale = async (locale: Locale): Promise<void> => {
  if (!isSupportedLocale(locale)) {
    throw new Error(`unsupported locale "${String(locale)}"; supported: ${SUPPORTED_LOCALES.join(', ')}`)
  }
  await i18n.changeLanguage(locale)
}

/** The locale as React state: components that format text re-render when it changes. */
export const useLocale = (): Locale => {
  // Subscribing is the point; the value is read through getLocale so there is one definition of it.
  useTranslation(undefined, { i18n })
  return getLocale()
}
