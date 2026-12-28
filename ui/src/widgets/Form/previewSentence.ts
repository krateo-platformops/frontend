import { IntlMessageFormat } from 'intl-messageformat'

import { DEFAULT_LOCALE, i18n, ICU_FORMATS, type Locale } from '../../i18n'

/** What a value that is not there yet reads as, in place of "undefined" or an empty gap. */
export const PREVIEW_PLACEHOLDER = '…'

/** The element kinds of an ICU message AST (intl-messageformat's `TYPE`, which it does not export). */
const LITERAL = 0
const ARGUMENT = 1
const NUMBER = 2
const DATE = 3
const TIME = 4
const SELECT = 5
const PLURAL = 6
const TAG = 8

interface Element { options?: Record<string, { value: Element[] }>; type: number; value?: string }

/** The units of a Go or Prometheus duration (`5m`, `1h30m`, `500ms`, `2d`, `1w`, `1y`), as the unit Intl names them. */
const DURATION_UNITS: Record<string, string> = { d: 'day', h: 'hour', m: 'minute', ms: 'millisecond', ns: 'nanosecond', s: 'second', us: 'microsecond', w: 'week', y: 'year', µs: 'microsecond' }
const DURATION_PART = /(\d+(?:\.\d+)?)(ns|us|µs|ms|s|m|h|d|w|y)/g
const DURATION = /^(?:\d+(?:\.\d+)?(?:ns|us|µs|ms|s|m|h|d|w|y))+$/

/**
 * A duration as words in the viewer's language: `5m` is "5 minutes" / "5 minuti", `1h30m` is "1 hour, 30
 * minutes" / "1 ora, 30 minuti". Undefined for text that is not a duration (so the sentence shows its
 * placeholder rather than the raw text).
 */
export const durationWords = (text: string, locale: string): string | undefined => {
  const value = text.trim()
  if (!DURATION.test(value)) { return undefined }
  const parts = [...value.matchAll(DURATION_PART)].map(([, amount, unit]) =>
    new Intl.NumberFormat(locale, { style: 'unit', unit: DURATION_UNITS[unit], unitDisplay: 'long' }).format(Number(amount)))
  return new Intl.ListFormat(locale, { style: 'narrow', type: 'unit' }).format(parts)
}

/**
 * The form's values as ICU arguments: a nested field `spec.threshold` is the argument `spec_threshold`
 * (an ICU argument name cannot hold a dot), and only what a sentence can say is kept: text, numbers and
 * booleans. A list or an object is not a value to put in a sentence. A text that is a duration (`5m`) also
 * gives `<name>_duration`, the same in words (durationWords) for the viewer's `locale`.
 */
export const previewArguments = (values: Record<string, unknown> | undefined, locale: string = DEFAULT_LOCALE): Record<string, string | number> => {
  const out: Record<string, string | number> = {}
  const walk = (node: unknown, path: string): void => {
    if (typeof node === 'string') {
      if (node.trim() !== '') { out[path] = node }
      return
    }
    if (typeof node === 'number') {
      if (Number.isFinite(node)) { out[path] = node }
      return
    }
    if (typeof node === 'boolean') {
      out[path] = String(node)
      return
    }
    if (typeof node === 'object' && node !== null && !Array.isArray(node)) {
      for (const [key, child] of Object.entries(node)) { walk(child, path ? `${path}_${key}` : key) }
    }
  }
  walk(values ?? {}, '')
  const named = Object.entries(out).map(([name, value]): [string, string | number] => [name.replace(/\W/g, '_'), value])
  const words = named.flatMap(([name, value]): Array<[string, string]> => {
    const said = typeof value === 'string' ? durationWords(value, locale) : undefined
    return said ? [[`${name}_duration`, said]] : []
  })
  return Object.fromEntries([...named, ...words])
}

/** The message as the viewer's language has it, else English's, else the literal the CR wrote beside the key. */
const sourceOf = (catalogKey: string | undefined, sentence: string | undefined, locale: Locale): string | undefined => {
  if (catalogKey) {
    for (const each of [locale, DEFAULT_LOCALE]) {
      const entry: unknown = i18n.getResource(each, 'translation', catalogKey)
      if (typeof entry === 'string') { return entry }
    }
  }
  return sentence
}

/**
 * The message with every argument it names but the form does not (yet) hold turned into the placeholder:
 * a plain argument, a number or a date AND a select or a plural (whose branch cannot be chosen without
 * its value). A plural fed a value that is not a number is such a missing one too.
 */
const filled = (elements: Element[], held: Record<string, string | number>, placeholder: string): Element[] =>
  elements.map((element): Element => {
    const name = element.value
    if ([ARGUMENT, NUMBER, DATE, TIME, SELECT, PLURAL].includes(element.type) && name !== undefined) {
      const value = held[name]
      const numeric = element.type === PLURAL || element.type === NUMBER || element.type === DATE || element.type === TIME
      if (value === undefined || (numeric && typeof value !== 'number' && Number.isNaN(Number(value)))) {
        return { type: LITERAL, value: placeholder }
      }
      if (element.options) {
        return { ...element, options: Object.fromEntries(Object.entries(element.options).map(([option, branch]) => [option, { ...branch, value: filled(branch.value, held, placeholder) }])) }
      }
    }
    return element
  })

/**
 * The sentence a Form's `preview` says now, as plain text: the message (catalog entry in the viewer's
 * language, else English's, else the CR's own sentence) with the form's values in it, select and plural
 * included. Missing values read as "…", or, with `whenComplete`, the sentence waits until none is missing. Never HTML: the result is a string the page draws as text, and a
 * message that carries markup, or that does not parse, gives no sentence at all (`undefined`), never a
 * half-filled one.
 */
export const previewSentence = ({ catalogKey, locale, sentence, values, whenComplete }: { catalogKey?: string | undefined; locale: Locale; sentence?: string | undefined; values: Record<string, unknown> | undefined; whenComplete?: boolean | undefined }): string | undefined => {
  const message = sourceOf(catalogKey, sentence, locale)
  if (!message) { return undefined }
  try {
    const ast = new IntlMessageFormat(message, locale, ICU_FORMATS).getAst() as unknown as Element[]
    if (JSON.stringify(ast).includes(`"type":${TAG}`)) { return undefined }
    const held = previewArguments(values, locale)
    // A marker no value can hold stands for a missing one while the sentence is built, so a missing value in the
    // branch the message chooses (not in one it skips) is known: with `whenComplete` the sentence then waits.
    const marker = '\u0000missing\u0000'
    const built = new IntlMessageFormat(filled(ast, held, marker) as never, locale, ICU_FORMATS as never).format(held) as string
    if (whenComplete && built.includes(marker)) { return undefined }
    const text = built.split(marker).join(PREVIEW_PLACEHOLDER)
    return text.trim() === '' ? undefined : text
  } catch {
    return undefined
  }
}
