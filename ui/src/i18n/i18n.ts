import i18next from 'i18next'
import ICU from 'i18next-icu'
import { initReactI18next } from 'react-i18next'

import { CATALOG_FILES } from './catalogFiles'
import en from './en.json'
import { DEFAULT_LOCALE, type Locale, type NonDefaultLocale, SUPPORTED_LOCALES } from './locales'

/**
 * THE i18n INSTANCE (issue #317, step 1).
 *
 * One catalog per language, in this directory: `en.json`, `it.json`. Keys are FLAT
 * (`blueprints.grid.create`, `app.shell.search`), so `keySeparator` and `nsSeparator` are off and a
 * translator edits one level of `"key": "text"`. A single namespace (`translation`) holds chrome and
 * portal keys alike, which is what "one place per language" means.
 *
 * Messages are ICU MessageFormat (i18next-icu), so the later `{key, params}` text a RESTAction
 * emits gets plurals and the locale's number and date formats from the same catalog.
 *
 * THE INSTANCE IS PRIVATE (`createInstance`), not the global `i18next`: the module that owns the
 * catalogs is the only one that can change its language, so nothing else in the bundle can move the
 * locale by importing the library. Callers use `./locale` and `./resolve`.
 *
 * `fallbackLng` is deliberately NOT set. The portal's fallback order is a product rule with a step
 * the library does not have (the CR's literal sits between the EN catalog and the visible key), so
 * `./resolve` walks it explicitly rather than leaving two of its steps to the library.
 */
export { DEFAULT_LOCALE, type Locale, SUPPORTED_LOCALES } from './locales'

export const i18n = i18next.createInstance()

/**
 * The last message the ICU formatter could not format. i18next-icu SWALLOWS the error and returns the raw pattern
 * (`{month, date, ::yyyyMMMM}`) for a value of the wrong kind (a text where a number belongs), which a viewer must never read:
 * `resolve.ts` takes the error right after a call and treats the message as unfillable. The return value is left as the library gives it,
 * so any other caller of `i18n.t` sees what it always saw.
 */
let lastFormatError: Error | undefined

/** The formatting error of the call just made, if any; reading it clears it. */
export const takeFormatError = (): Error | undefined => {
  const error = lastFormatError
  lastFormatError = undefined
  return error
}

/**
 * The named number styles the catalog uses beside ICU's skeletons. Italian writes 3412 for a plain `{n, number}` (its minimum grouping is two
 * digits) and 4.100 through the portal's own count formatter, so "3412 of 4.100" could stand on one tile. A text that is a COUNT therefore
 * names the style that always groups, `{n, number, grouped}`: 3.412 in Italian, 3,412 in English (English groups from four digits anyway, so its
 * output is the same character for character). `integer` is ICU's own style for a whole number and takes the same rule. A plain `{n, number}`
 * cannot be given a default here (the formatter has no option for it), so `groupedNumbers.test.ts` refuses one in the catalog.
 * Skeletons (`::.00`, `::scale/0.1`) are a different route and keep the locale's own grouping.
 * Every place that builds an ICU formatter from catalog text passes these (the i18n instance, the Form preview sentence).
 */
export const ICU_FORMATS = {
  number: {
    grouped: { useGrouping: 'always' },
    integer: { maximumFractionDigits: 0, useGrouping: 'always' },
    // A unit price: as many decimals as it has, up to six, none added.
    upToSix: { maximumFractionDigits: 6, useGrouping: 'always' },
  },
} as unknown as Record<string, Record<string, Intl.NumberFormatOptions>>

void i18n
  .use(new ICU({
    formats: ICU_FORMATS,
    parseErrorHandler: (error: Error, _key: string, template: string) => {
      lastFormatError = error
      return template
    },
  }))
  .use(initReactI18next)
  .init({
    defaultNS: 'translation',
    // Synchronous: the catalogs are bundled, and a first render must already have them.
    initAsync: false,
    interpolation: { escapeValue: false },
    keySeparator: false,
    lng: DEFAULT_LOCALE,
    nsSeparator: false,
    // ONLY the default language's catalog is in the program (it is the fallback and the language of the first paint). Every other
    // catalog is a file of its own, fetched when its language is first wanted (`loadCatalog`, called by `setLocale` and, ahead of time,
    // for the language the browser asks for, by startup.ts).
    resources: { en: { translation: en } },
    supportedLngs: [...SUPPORTED_LOCALES],
  })

const loading = new Map<Locale, Promise<void>>()
const loaded = new Set<Locale>([DEFAULT_LOCALE])

/** Whether a language's whole catalog has been registered (not just some keys of it: a test or a tool may add a few). */
export const catalogLoaded = (locale: Locale): boolean => loaded.has(locale)

/** Makes sure a locale's catalog is registered. Resolves at once for the default language and for one already loaded. A failed fetch is not remembered, so the next ask tries again. */
export const loadCatalog = (locale: Locale): Promise<void> => {
  if (loaded.has(locale)) { return Promise.resolve() }
  const pending = loading.get(locale) ?? CATALOG_FILES[locale as NonDefaultLocale]()
    // Merged, never overwriting what is already there: nothing but this file adds a language's keys in the program (a test that puts its own strings
    // in first keeps them).
    .then((catalog) => { i18n.addResourceBundle(locale, 'translation', catalog.default, true, false); loaded.add(locale) })
    .finally(() => { loading.delete(locale) })
  loading.set(locale, pending)

  return pending
}
