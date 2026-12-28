import enUS from 'antd/locale/en_US'
import itIT from 'antd/locale/it_IT'
import dayjs from 'dayjs'
import 'dayjs/locale/en'
import 'dayjs/locale/it'
import { useTranslation } from 'react-i18next'

import { catalogLoaded, DEFAULT_LOCALE, i18n, loadCatalog, type Locale, SUPPORTED_LOCALES } from './i18n'
import { isSupportedLocale } from './locales'

/**
 * THE LOCALE, THROUGH ONE API.
 *
 * `setLocale` is the only thing that moves it, and everything that follows the locale follows HERE:
 * the catalog (i18next), dayjs's locale (every date a widget formats), the document's `lang`, and, by
 * `useLocale`, antd's locale pack (ThemeModeContext hands `antdLocaleOf(useLocale())` to the
 * ConfigProvider, so a Table's empty text and a DatePicker's placeholder follow). Which locale applies
 * is decided in two places, by who is looking. INSIDE the signed-in shell, at sign-in, from the person's
 * choice, else the Platform's default, else English (./personalLocale, ./LocaleBoot); the account menu's
 * switcher calls `setLocale` once its write has landed. OUTSIDE it (the sign-in page, its callbacks, the
 * public pages) the visitor has no account, so it is the BROWSER's language: `navigator.languages`,
 * matched by primary subtag, else English (./browserLocale), never stored. Nothing reads a URL. No
 * widget, resolver or catalog changes.
 */
export { isSupportedLocale }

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
  // The language's catalog first (a file of its own, i18n.ts), so the language is never shown half-loaded. When it is already there (the
  // browser's language, fetched at the first line: startup.ts) nothing is awaited, so the switch happens in this very call, as it always did.
  if (!catalogLoaded(locale)) { await loadCatalog(locale) }
  // dayjs and `lang` next: changeLanguage notifies useLocale's subscribers, which re-render straight
  // away and must already format dates in the new locale.
  dayjs.locale(locale)
  if (typeof document !== 'undefined') { document.documentElement.lang = locale }
  await i18n.changeLanguage(locale)
}

// antd's Italian pack, in our words. Its "(opzionale)" is our "facoltativo" (26 places in the catalogue say so),
// and the words below contradict our rules (the imperative with "tu", one word for one thing, no "si prega di").
// Only these are overridden; every other word of the pack stays antd's. locale.antdWords.test.ts pins both
// lists. Some can never be seen on our pages (a Table's own filter menu, a Transfer, an expandable Typography),
// and are overridden anyway so they cannot come back through a new page.
//
// antd's locale files are CommonJS (`module.exports = require('../lib/locale/it_IT')`). Under the test runner the default import is the pack;
// in the built program it can be the module object that holds the pack as its `default`, and spreading THAT puts our words beside a
// `default` that antd's ConfigProvider unwraps, so every override was lost. `packOf` takes the pack out first, whichever shape the import has.
export const packOf = <Pack extends object>(imported: Pack): Pack => {
  const inner = (imported as { default?: unknown }).default
  return typeof inner === 'object' && inner !== null ? inner as Pack : imported
}
const itITPack = packOf(itIT)
const itITOurWords = {
  ...itITPack,
  Form: {
    ...itITPack.Form,
    defaultValidateMessages: {
      ...itITPack.Form?.defaultValidateMessages,
      // eslint-disable-next-line no-template-curly-in-string -- antd's own placeholder for the field's label
      required: 'Inserisci ${label}',
    },
    optional: '(facoltativo)',
  },
  Table: {
    ...itITPack.Table,
    emptyText: 'Nessun dato',
    filterEmptyText: 'Nessun filtro',
    filterReset: 'Reimposta',
    filterTitle: 'Menu dei filtri',
  },
  Text: { ...itITPack.Text, collapse: 'Comprimi' },
  Transfer: { ...itITPack.Transfer, remove: 'Rimuovi' },
  global: { ...itITPack.global, placeholder: 'Seleziona…' },
} as typeof itITPack

const ANTD_LOCALES = { en: packOf(enUS), it: itITOurWords } as const satisfies Record<Locale, unknown>

/** antd's locale pack for a locale: what the ConfigProvider is given so antd's own text follows. */
export const antdLocaleOf = (locale: Locale) => ANTD_LOCALES[locale]

/** The locale as React state: components that format text re-render when it changes. */
export const useLocale = (): Locale => {
  // Subscribing is the point; the value is read through getLocale so there is one definition of it.
  useTranslation(undefined, { i18n })
  return getLocale()
}
