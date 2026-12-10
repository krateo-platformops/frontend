import { DEFAULT_LOCALE, i18n, type Locale } from './i18n'
import { getLocale } from './locale'

export type MessageParams = Record<string, string | number | boolean | Date | null | undefined>

export interface ResolveOptions {
  /** The CR's own literal (`title`, beside `titleKey`): the third step of the fallback order. */
  literal?: unknown
  /** ICU arguments. A key with no placeholders ignores them. */
  params?: MessageParams
  /** Locale override; defaults to the one in force. */
  locale?: Locale
  /** Names the widget in the console warning, e.g. `Card @ name=x&namespace=y`. */
  source?: string
}

const warned = new Set<string>()

/** Test seam: the warning is once per (source, key), and a test needs it again. */
export const resetMissingKeyWarnings = (): void => { warned.clear() }

const has = (locale: Locale, key: string): boolean => typeof i18n.getResource(locale, 'translation', key) === 'string'

const format = (locale: Locale, key: string, params: MessageParams | undefined): string =>
  i18n.t(key, { ...params, lng: locale })

/**
 * The catalog text with its params, or `undefined` when the message needs an argument `params` does not
 * carry. i18next-icu answers a message it cannot fill with the template itself (`Hello {name}`), and a
 * viewer must never read that; the caller falls through to the next step of the order. Only a call
 * WITH params is judged: a message with no params is the long-standing "return the entry as written".
 */
const fill = (locale: Locale, key: string, params: MessageParams | undefined, source: string | undefined): string | undefined => {
  const text = format(locale, key, params)
  if (params === undefined) { return text }
  const template: unknown = i18n.getResource(locale, 'translation', key)
  if (typeof template !== 'string' || text !== template || !/\{[^}]+\}/.test(template)) { return text }

  const tag = `${source ?? 'unknown widget'}|${key}|params`
  if (!warned.has(tag)) {
    warned.add(tag)

    console.warn(`i18n: "${key}" in ${source ?? 'an unnamed widget'} needs a param it was not given; showing the literal.`)
  }
  return undefined
}

/**
 * Resolve a message key to text. The fallback order is the product rule from issue #317 §4:
 *
 *   1. the current locale's catalog
 *   2. the EN catalog
 *   3. the CR's literal
 *   4. the key itself, VISIBLY, plus a console.warn naming the widget
 *
 * A missing key is never blank. Step 4 is the only one that warns: a literal that stands in for an
 * untranslated key is the designed rollout state (every chart ships its English first), while a key
 * with no catalog entry AND no literal is a defect somebody must be told about.
 *
 * The "is there an entry" test reads the resource bundle for ONE locale (`getResource`) rather than
 * asking i18next's `exists`, because `exists` consults the library's own fallback chain, and the order
 * here has a step (the literal) that chain cannot express.
 */
export const resolveMessage = (key: string, options: ResolveOptions = {}): string => {
  const { literal, params, source } = options
  const locale = options.locale ?? getLocale()

  if (has(locale, key)) {
    const text = fill(locale, key, params, source)
    if (text !== undefined) { return text }
  }
  if (locale !== DEFAULT_LOCALE && has(DEFAULT_LOCALE, key)) {
    const text = fill(DEFAULT_LOCALE, key, params, source)
    if (text !== undefined) { return text }
  }
  if (typeof literal === 'string') { return literal }

  const tag = `${source ?? 'unknown widget'}|${key}`
  if (!warned.has(tag)) {
    warned.add(tag)

    console.warn(`i18n: no catalog entry and no literal for "${key}" in ${source ?? 'an unnamed widget'}; showing the key.`)
  }
  return key
}
