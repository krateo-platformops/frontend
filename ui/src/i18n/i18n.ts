import i18next from 'i18next'
import ICU from 'i18next-icu'
import { initReactI18next } from 'react-i18next'

import en from './en.json'
import it from './it.json'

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
export const SUPPORTED_LOCALES = ['en', 'it'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]

/** The language whose catalog is the complete one, and the second step of the fallback order. */
export const DEFAULT_LOCALE: Locale = 'en'

export const i18n = i18next.createInstance()

void i18n
  .use(ICU)
  .use(initReactI18next)
  .init({
    defaultNS: 'translation',
    // Synchronous: the catalogs are bundled, and a first render must already have them.
    initAsync: false,
    interpolation: { escapeValue: false },
    keySeparator: false,
    lng: DEFAULT_LOCALE,
    nsSeparator: false,
    resources: {
      en: { translation: en },
      it: { translation: it },
    },
    supportedLngs: [...SUPPORTED_LOCALES],
  })
