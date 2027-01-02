import { IntlMessageFormat } from 'intl-messageformat'

import { formatNumber } from '../utils/numberSeparators'

import { DEFAULT_LOCALE, i18n, ICU_FORMATS, takeFormatError, type Locale } from './i18n'
import { getLocale } from './locale'
import { RESERVED_PARAM_NAMES } from './reservedParams'

export type MessageParams = Record<string, string | number | boolean | Date | null | undefined>

export interface ResolveOptions {
  /** The CR's own literal (`title`, beside `titleKey`): the third step of the fallback order. */
  literal?: unknown
  /** ICU arguments. A key with no placeholders ignores them. */
  params?: MessageParams
  /** Locale override; defaults to the one in force. */
  locale?: Locale
  /**
   * The catalog was written for one exact English sentence: when the English catalog's text for the key differs
   * from `literal` (the text on the cluster has moved on), `literal` is shown in every language, instead of a
   * translation of a sentence nobody reads any more. Whitespace is not a difference. With no literal, or no English
   * entry to compare with, nothing changes.
   */
  verifyLiteral?: boolean
  /** Names the widget in the console warning, e.g. `Card @ name=x&namespace=y`. */
  source?: string
}

const warned = new Set<string>()
const reservedWarned = new Set<string>()

/** Test seam: the warning is once per (source, key), and a test needs it again. */
export const resetMissingKeyWarnings = (): void => {
  warned.clear()
  reservedWarned.clear()
}

/** A text with its whitespace runs folded: line wrapping in a CRD or a YAML file is not a change of words. */
/** Whitespace and the typographic apostrophe fold, so a catalog text written with ’ equals the stored text written with '. */
const squash = (text: string): string => text.replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim()

const has = (locale: Locale, key: string): boolean => typeof i18n.getResource(locale, 'translation', key) === 'string'

/** Whether the catalog (the current language, else English) has an entry for `key`: a caller that must add nothing for a missing one asks first. */
export const hasMessage = (key: string, locale: Locale = getLocale()): boolean => has(locale, key) || (locale !== DEFAULT_LOCALE && has(DEFAULT_LOCALE, key))

/**
 * The params without i18next's own option names (reservedParams.ts): `{ns}` would be read as the namespace option
 * and the message would show as its raw key. They are dropped, with ONE warning per name, so the message falls to its
 * literal for a missing argument (see `fill`) instead of a wrong value; the fix is a different param name.
 */
const safeParams = (params: MessageParams | undefined, key: string): MessageParams | undefined => {
  if (!params) { return params }
  const bad = Object.keys(params).filter((name) => RESERVED_PARAM_NAMES.has(name))
  if (bad.length === 0) { return params }
  for (const name of bad) {
    if (!reservedWarned.has(`${key}|${name}`)) {
      reservedWarned.add(`${key}|${name}`)
      console.warn(`i18n: "${key}" was given a param named "${name}", which i18next reads as its own option; it is ignored. Rename the param.`)
    }
  }
  return Object.fromEntries(Object.entries(params).filter(([name]) => !RESERVED_PARAM_NAMES.has(name)))
}

/**
 * A DECIMAL number a message takes as a plain `{name}` is written with the viewer's decimal mark (13.3 reads "13,3" in Italian): ICU formats
 * only `{name, number}`, and a plain argument would keep its point. Whole numbers are left alone (an id, a port, a year), and so is a text
 * (a version "1.8") and an argument the message formats or selects on itself.
 */
const localized = (locale: Locale, key: string, params: MessageParams | undefined): MessageParams | undefined => {
  const template: unknown = i18n.getResource(locale, 'translation', key)
  if (!params || typeof template !== 'string') { return params }
  return Object.fromEntries(Object.entries(params).map(([name, value]) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || Number.isInteger(value)) { return [name, value] }
    // The name comes from the chart: any character in it is a character, never a pattern.
    const typed = new RegExp(`\\{\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*,`).test(template)
    return [name, typed ? value : String(formatNumber(value, locale))]
  }))
}

const format = (locale: Locale, key: string, params: MessageParams | undefined): string =>
  i18n.t(key, { ...localized(locale, key, params), lng: locale })

/** The argument names an ICU message takes (`{operator}`, `{count, plural, ...}`), in order, each once. */
const argumentsOf = (template: string): string[] => [...new Set([...template.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)].map((match) => match[1]))]

type IcuNode = { type: number; value?: string; options?: Record<string, { value: IcuNode[] }>; children?: IcuNode[] }

/** The arguments ICU will write as numbers for these params: `{name, number}` in the branches that are taken, not in the ones passed over. */
const writtenAsNumbers = (nodes: IcuNode[], params: MessageParams, locale: Locale): string[] => nodes.flatMap((node) => {
  // IntlMessageFormat's AST: 2 a number argument, 5 select, 6 plural, 8 a tag.
  if (node.type === 2) { return [String(node.value)] }
  if (node.type === 8) { return writtenAsNumbers(node.children ?? [], params, locale) }
  if (node.type !== 5 && node.type !== 6) { return [] }
  const given = params[String(node.value)]
  const options = node.options ?? {}
  const branch = node.type === 5
    ? options[String(given)]
    : options[`=${String(given)}`] ?? options[new Intl.PluralRules(locale).select(Number(given))]
  return writtenAsNumbers((branch ?? options.other)?.value ?? [], params, locale)
})

/** Each message with a number, parsed once: a table resolves the same key on every row. */
const parsed = new Map<string, IcuNode[]>()

/** True when an argument the message writes as a number was given something that is not one: ICU would print "NaN", or 0 for an empty one. */
const givenNotANumber = (locale: Locale, key: string, params: MessageParams | undefined): boolean => {
  const template: unknown = i18n.getResource(locale, 'translation', key)
  if (!params || typeof template !== 'string' || !/,\s*number\b/.test(template)) { return false }
  const cached = `${locale}\n${template}`
  let nodes = parsed.get(cached)
  if (!nodes) {
    try {
      nodes = new IntlMessageFormat(template, locale, ICU_FORMATS).getAst()
    } catch {
      // A message that does not parse is the formatter's to refuse.
      return false
    }
    parsed.set(cached, nodes)
  }
  return writtenAsNumbers(nodes, params, locale).some((name) => {
    const value = params[name]
    const read = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    return value !== undefined && !Number.isFinite(read)
  })
}

/**
 * The catalog text with its params, or `undefined` when the message needs an argument `params` does not
 * carry. i18next-icu answers a message it cannot fill with the template itself (`Hello {name}`), and a
 * viewer must never read that; the caller falls through to the next step of the order.
 *
 * `judge` says whether a message that cannot be filled is refused. It is on when the caller gave params
 * (a call that meant to fill it) or has a literal to fall back to (a CR that sends `titleKey` and no
 * `titleParams`, beside the sentence it wrote out). With neither, there is nothing to fall back to, and the
 * entry is returned as written: the long-standing behaviour.
 */
const fill = (locale: Locale, key: string, params: MessageParams | undefined, source: string | undefined, judge: boolean): string | undefined => {
  if (givenNotANumber(locale, key, params)) { return undefined }
  takeFormatError()
  const text = format(locale, key, params)
  // The formatter swallows a failure (a text where a number or a date belongs) and answers the raw pattern: never shown, whatever the argument.
  const failure = takeFormatError()
  const entry: unknown = i18n.getResource(locale, 'translation', key)
  if (failure && argumentsOf(typeof entry === 'string' ? entry : '').every((name) => params?.[name] !== undefined)) {
    const tag = `${source ?? 'unknown widget'}|${key}|format`
    if (!warned.has(tag)) {
      warned.add(tag)

      console.warn(`i18n: "${key}" in ${source ?? 'an unnamed widget'} could not be formatted with ${params ? Object.keys(params).map((name) => `{${name}}`).join(', ') : 'no params'} (${failure.message}); showing the next step of the fallback order.`)
    }
    return undefined
  }
  if (!judge) { return text }
  const template = entry
  if (typeof template !== 'string' || text !== template) { return text }
  const missing = argumentsOf(template).filter((name) => params?.[name] === undefined)
  if (missing.length === 0) { return text }

  const tag = `${source ?? 'unknown widget'}|${key}|params`
  if (!warned.has(tag)) {
    warned.add(tag)

    console.warn(`i18n: "${key}" in ${source ?? 'an unnamed widget'} needs ${missing.map((name) => `{${name}}`).join(', ')} and was not given ${missing.length === 1 ? 'it' : 'them'}; showing the literal.`)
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
  const { literal, source } = options
  const params = safeParams(options.params, key)
  const locale = options.locale ?? getLocale()
  const judge = params !== undefined || typeof literal === 'string'

  if (options.verifyLiteral === true && typeof literal === 'string') {
    const written: unknown = i18n.getResource(DEFAULT_LOCALE, 'translation', key)
    if (typeof written === 'string' && squash(written) !== squash(literal)) { return literal }
  }

  if (has(locale, key)) {
    const text = fill(locale, key, params, source, judge)
    if (text !== undefined) { return text }
  }
  if (locale !== DEFAULT_LOCALE && has(DEFAULT_LOCALE, key)) {
    const text = fill(DEFAULT_LOCALE, key, params, source, judge)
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
