import type { Locale } from './i18n'

/**
 * Each language, written in its own language, and NEVER translated: a person who cannot read the
 * page's language must still be able to find theirs. Deliberately not in the catalog, which holds
 * what changes with the locale; these do not. Order is the order the switcher lists them in.
 */
export const LANGUAGE_NAMES: Readonly<Record<Locale, string>> = { en: 'English', it: 'Italiano' }

export const LANGUAGE_ORDER: readonly Locale[] = ['en', 'it']
