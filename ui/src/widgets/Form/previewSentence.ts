import { IntlMessageFormat } from 'intl-messageformat'

import { DEFAULT_LOCALE, i18n, type Locale } from '../../i18n'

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

/**
 * The form's values as ICU arguments: a nested field `spec.threshold` is the argument `spec_threshold`
 * (an ICU argument name cannot hold a dot), and only what a sentence can say is kept: text, numbers and
 * booleans. A list or an object is not a value to put in a sentence.
 */
export const previewArguments = (values: Record<string, unknown> | undefined): Record<string, string | number> => {
  const out: Record<string, string | number> = {}
  const walk = (node: unknown, path: string): void => {
    if (typeof node === 'string') { if (node.trim() !== '') { out[path] = node } return }
    if (typeof node === 'number') { if (Number.isFinite(node)) { out[path] = node } return }
    if (typeof node === 'boolean') { out[path] = String(node); return }
    if (typeof node === 'object' && node !== null && !Array.isArray(node)) {
      for (const [key, child] of Object.entries(node)) { walk(child, path ? `${path}_${key}` : key) }
    }
  }
  walk(values ?? {}, '')
  return Object.fromEntries(Object.entries(out).map(([name, value]) => [name.replace(/\W/g, '_'), value]))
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
const filled = (elements: Element[], held: Record<string, string | number>): Element[] =>
  elements.map((element): Element => {
    const name = element.value
    if ([ARGUMENT, NUMBER, DATE, TIME, SELECT, PLURAL].includes(element.type) && name !== undefined) {
      const value = held[name]
      const numeric = element.type === PLURAL || element.type === NUMBER || element.type === DATE || element.type === TIME
      if (value === undefined || (numeric && typeof value !== 'number' && Number.isNaN(Number(value)))) {
        return { type: LITERAL, value: PREVIEW_PLACEHOLDER }
      }
      if (element.options) {
        return { ...element, options: Object.fromEntries(Object.entries(element.options).map(([option, branch]) => [option, { ...branch, value: filled(branch.value, held) }])) }
      }
    }
    return element
  })

/**
 * The sentence a Form's `preview` says now, as plain text: the message (catalog entry in the viewer's
 * language, else English's, else the CR's own sentence) with the form's values in it, select and plural
 * included. Missing values read as "…". Never HTML: the result is a string the page draws as text, and a
 * message that carries markup, or that does not parse, gives no sentence at all (`undefined`), never a
 * half-filled one.
 */
export const previewSentence = ({ catalogKey, locale, sentence, values }: { catalogKey?: string | undefined; locale: Locale; sentence?: string | undefined; values: Record<string, unknown> | undefined }): string | undefined => {
  const message = sourceOf(catalogKey, sentence, locale)
  if (!message) { return undefined }
  try {
    const ast = new IntlMessageFormat(message, locale).getAst() as unknown as Element[]
    if (JSON.stringify(ast).includes(`"type":${TAG}`)) { return undefined }
    const held = previewArguments(values)
    const text = new IntlMessageFormat(filled(ast, held) as never, locale).format(held) as string
    return text.trim() === '' ? undefined : text
  } catch {
    return undefined
  }
}
