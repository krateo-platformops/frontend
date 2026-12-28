/**
 * THE SUPPORTED LANGUAGES, and nothing else: no import, so that `startHint.ts` can use them at the first line of the program without
 * pulling the translation library in ahead of the first requests. `i18n.ts` re-exports these.
 */
export const SUPPORTED_LOCALES = ['en', 'it'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/** The language whose catalog is the complete one, and the second step of the fallback order. */
export const DEFAULT_LOCALE: Locale = 'en'

/** Every supported language but the default: the ones whose catalog is a file of its own (catalogFiles.ts). */
export type NonDefaultLocale = Exclude<Locale, 'en'>

export const isSupportedLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value)
