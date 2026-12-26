import { DEFAULT_LOCALE } from './i18n'
import { getLocale } from './locale'
import { resolveMessage, type MessageParams } from './resolve'
import { TRANSLATABLE_FIELD_NAMES } from './translatableFields.generated'

/**
 * THE SIBLING-KEY RULE, applied to a whole tree.
 *
 * Shape A of issue #317: a translatable field `foo` may have an optional sibling `fooKey` naming a
 * catalog key, and the literal `foo` stays as the fallback. For every object at any depth (arrays and
 * nested objects included) that carries `fooKey` as a string:
 *
 *   - `foo` is replaced by the resolved text, and
 *   - `fooKey` is REMOVED, so a widget never sees a field it did not declare.
 *
 * A message with a number or a name in it takes a second sibling, `fooParams`: an object of scalar
 * values (`{ "count": 46 }`) that is handed to the catalog message as its ICU arguments, so the plural
 * (`{count, plural, one {# kind} other {# kinds}}`) and the number format are the catalog's, per
 * language. `fooParams` is consumed only beside a `fooKey` that resolved (it is removed with it);
 * beside a literal alone it is left as it is, since it may be a real field. The literal `foo` is the
 * English fallback, written out in full: it is shown as written when the catalog has no entry.
 *
 * A TEXT THAT IS NOT IN THE CATALOG takes a third sibling, `fooLocales`: an object of locale to text
 * (`{ "en": "...", "it": "..." }`), for words an installation must give verbatim in each language (its own
 * legal copy) and so cannot be a catalog entry. `foo` becomes the viewer's locale's entry, else English's,
 * else the literal `foo` beside it, and `fooLocales` is removed. Like `fooKey` it applies only where `foo` is
 * translatable. A `fooKey` and a `fooLocales` on one field is a mistake; the key wins.
 *
 * A `fooKeyVerify: true` beside the `fooKey` says the catalog text was written for exactly the literal `foo`
 * (a description read from a CRD on the cluster): when the English catalog's text for the key is not that sentence
 * any more, `foo` is shown as it is in every language (resolveMessage, `verifyLiteral`). It is removed with the key.
 * Without it nothing is compared.
 *
 * It is generic on purpose. 148 fields across 37 widget kinds are translatable, and a per-widget
 * resolver would be 37 places that can each forget one. The rule needs no schema at runtime: the
 * schemas (and so the CRDs) declare each `fooKey` beside the field it names, generated from one
 * annotation (`x-krateo-translatable`, see scripts/i18n-schema.ts).
 *
 * IT RETURNS THE SAME REFERENCE when nothing resolved. A widget with no `*Key` is therefore handed
 * the exact object it always was: no new identity for a memo or an effect to react to, which is what
 * "renders exactly as before" means for a tree that has not adopted keys.
 *
 * A name that merely ends in `Key` is NOT a message key. `valueKey` is a Table column's data path,
 * `bodyKey` a form field's request-body name, `parentKey` and `selectedKey` a Tree's: all real fields of
 * existing widgets, and `titleKey` looks exactly like them. What tells them apart is the stem: `<x>Key`
 * is a message key only when `<x>` is the name of a field some schema marks translatable
 * (TRANSLATABLE_FIELD_NAMES, generated from the `x-krateo-translatable` marks). `value` is marked (a Descriptions
 * item's text) and `valueKey` is also a Table column's data path, so `valueKey` is a message key only beside a string
 * `value` (LITERAL_REQUIRED): a column has none. `body` and
 * `parent` are not, so those fields are left alone, and a schema check refuses a node where a
 * `<x>Key` that is not generated sits beside a non-translatable `<x>`.
 */
const SUFFIX = 'Key'
const PARAMS_SUFFIX = 'Params'
const LOCALES_SUFFIX = 'Locales'
/**
 * A LIST of texts takes a list of keys: the keys list names the catalog message for each position of the texts list, which stays the
 * fallback for that one position. Only the pairs named here, keys field -> texts field (a Descriptions item's `tagKeys` for its `tags`):
 * the rule is not guessed from a name that ends in `Keys`.
 */
const LIST_FIELDS: ReadonlyMap<string, string> = new Map([['tagKeys', 'tags']])
const VERIFY_SUFFIX = 'Verify'

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The scalar entries of a `fooParams` object: what an ICU message can take. Anything nested is dropped. */
const paramsOf = (value: unknown): MessageParams | undefined => {
  if (!isPlainObject(value)) { return undefined }
  const out: MessageParams = {}
  for (const [name, entry] of Object.entries(value)) {
    if (typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean' || entry === null) { out[name] = entry }
  }
  return out
}

/** The entry for a locale, else English; `undefined` when the map has neither as a non-empty string. */
const localizedOf = (map: Record<string, unknown>): string | undefined => {
  for (const locale of [getLocale(), DEFAULT_LOCALE]) {
    const text = map[locale]
    if (typeof text === 'string' && text !== '') { return text }
  }
  return undefined
}

/** Translatable fields whose `<x>Key` is a message key only beside a string literal `<x>`, because `<x>Key` is also a real field elsewhere. */
const LITERAL_REQUIRED: ReadonlySet<string> = new Set(['value'])

const DEFAULT_NAMES: ReadonlySet<string> = new Set(TRANSLATABLE_FIELD_NAMES)

/**
 * The text a field had BEFORE its `fooKey` replaced it, kept off to the side. Resolving writes the
 * viewer's language into `foo`, so a widget that has to decide something from the stable word (the
 * status glyph of a pill is chosen by the Kubernetes token "Ready", not by "Pronta") reads the
 * literal here instead of guessing from translated text. Keyed by the resolved object, so no field is
 * added to the widget's data and a tree that carries no key has no entry.
 */
const LITERALS = new WeakMap<object, Map<string, unknown>>()

/** The literal beside `field`'s message key before it was resolved; the value itself when it was never keyed. */
export const literalOf = (node: unknown, field: string): unknown => {
  if (typeof node !== 'object' || node === null) { return undefined }
  const literals = LITERALS.get(node)
  return literals?.has(field) ? literals.get(field) : (node as Record<string, unknown>)[field]
}

/** A `${field}` placeholder in a text: a row's value that is filled in when the action is clicked. */
const ROW_PLACEHOLDER = /\$\{[^}]+\}/

/** True when a `fooParams` object hands a message a row's value, by placeholder, that is not there until a click. */
const holdsRowPlaceholder = (params: unknown): boolean =>
  isPlainObject(params) && Object.values(params).some((value) => typeof value === 'string' && ROW_PLACEHOLDER.test(value))

/**
 * 'draw': the page is being drawn. A message inside a `confirmation` (or a rest action's `readFirst.mustHold`, or an `ops` entry's `await`, whose words name what was just read) whose parameters hold a row placeholder, or the title and message of a
 * confirmation that has `fields` (the answers of the Form, read at the submit), is NOT resolved: its key, its
 * parameters and its literal stay as they are, because an ICU `select` or `plural` on a value that is not there yet would take its
 * `other` branch and the click, which fills the value in, comes too late to choose another.
 * 'click': the confirmation has been filled from the row; every key is resolved now, in the viewer's language of this moment, and the
 * key, its parameters and its verify flag stay beside the text (nothing else reads them).
 */
type Mode = 'draw' | 'click'

const resolveWith = <T>(tree: T, source: string | undefined, translatable: ReadonlySet<string>, mode: Mode): T => {
  const isMessageKeyField = (name: string, value: unknown, owner: Record<string, unknown>): boolean => {
    if (!name.endsWith(SUFFIX) || name.length === SUFFIX.length) { return false }
    if (typeof value !== 'string' || value === '') { return false }
    const stem = name.slice(0, -SUFFIX.length)
    if (!translatable.has(stem)) { return false }
    const literal = owner[stem]
    // `valueKey` is also a Table column's data path, which never sits beside a `value`: only a string `value` makes it a message key.
    if (LITERAL_REQUIRED.has(stem)) { return typeof literal === 'string' }
    return literal === undefined || typeof literal === 'string'
  }

  // `fooParams` beside a `fooKey` that is a message key: it belongs to the key, so it is consumed with it.
  const isParamsOfKey = (name: string, value: unknown, owner: Record<string, unknown>): boolean => {
    if (!name.endsWith(PARAMS_SUFFIX) || name.length === PARAMS_SUFFIX.length) { return false }
    if (!isPlainObject(value)) { return false }
    const stem = name.slice(0, -PARAMS_SUFFIX.length)
    const key = owner[`${stem}${SUFFIX}`]
    return isMessageKeyField(`${stem}${SUFFIX}`, key, owner)
  }

  // `fooKeyVerify` beside a `fooKey` that is a message key: consumed with it.
  const isVerifyOfKey = (name: string, value: unknown, owner: Record<string, unknown>): boolean => {
    if (!name.endsWith(`${SUFFIX}${VERIFY_SUFFIX}`) || typeof value !== 'boolean') { return false }
    const keyName = name.slice(0, -VERIFY_SUFFIX.length)
    return isMessageKeyField(keyName, owner[keyName], owner)
  }

  // `fooLocales` beside a translatable `foo`: a per-locale literal an installation gave verbatim.
  const isLocalesOf = (name: string, value: unknown, owner: Record<string, unknown>): boolean => {
    if (!name.endsWith(LOCALES_SUFFIX) || name.length === LOCALES_SUFFIX.length || !isPlainObject(value)) { return false }
    const stem = name.slice(0, -LOCALES_SUFFIX.length)
    if (!translatable.has(stem) || isMessageKeyField(`${stem}${SUFFIX}`, owner[`${stem}${SUFFIX}`], owner)) { return false }
    return owner[stem] === undefined || typeof owner[stem] === 'string'
  }

  // A keys list beside the list of texts it is for: a list of strings (or nothing at all) beside a list of keys.
  const isKeysOfList = (name: string, value: unknown, owner: Record<string, unknown>): boolean => {
    const stem = LIST_FIELDS.get(name)
    if (stem === undefined || !Array.isArray(value)) { return false }
    const literal = owner[stem]
    return literal === undefined || (Array.isArray(literal) && literal.every((entry) => typeof entry === 'string'))
  }

  /** Each position of the list: its key when it has a non-empty string one, else its literal. The literals decide how many there are: a key past the last one is ignored. */
  const resolveList = (literals: unknown, keys: unknown[]): string[] => (Array.isArray(literals) ? literals as string[] : []).map((literal, index) => {
    const key = keys[index]
    return typeof key === 'string' && key !== '' ? resolveMessage(key, { literal, source }) : literal
  })

  const walk = (node: unknown, inConfirmation = false): unknown => {
    if (Array.isArray(node)) {
      let changed = false
      const next = node.map((item) => {
        const resolved = walk(item, inConfirmation)
        if (resolved !== item) { changed = true }
        return resolved
      })
      return changed ? next : node
    }
    if (!isPlainObject(node)) { return node }

    // The fields that have a key, found first so the literal is not copied over its own resolution
    // when it happens to come after `fooKey` in the object.
    const keyed = new Map<string, string>()
    for (const [name, value] of Object.entries(node)) {
      if (isMessageKeyField(name, value, node)) { keyed.set(name.slice(0, -SUFFIX.length), value as string) }
    }

    const localized = new Map<string, Record<string, unknown>>()
    for (const [name, value] of Object.entries(node)) {
      if (isLocalesOf(name, value, node)) { localized.set(name.slice(0, -LOCALES_SUFFIX.length), value as Record<string, unknown>) }
    }

    const listKeyed = new Map<string, unknown[]>()
    for (const [name, value] of Object.entries(node)) {
      if (isKeysOfList(name, value, node)) { listKeyed.set(LIST_FIELDS.get(name) ?? name, value as unknown[]) }
    }
    // The fields that wait for the click (see Mode), and the key, parameters and verify names that go with them or stay beside a resolved text.
    const waiting = new Set<string>()
    if (mode === 'draw' && inConfirmation) {
      // `fields` (a Form's answers said in the confirmation, widgets/Form/confirmationFields.ts): the title and the message wait for the submit.
      const answersWait = Array.isArray(node.fields) && node.fields.length > 0
      for (const field of keyed.keys()) {
        if (holdsRowPlaceholder(node[`${field}${PARAMS_SUFFIX}`]) || (answersWait && (field === 'title' || field === 'message'))) { waiting.add(field) }
      }
    }
    const kept = new Set<string>()
    for (const field of mode === 'click' ? keyed.keys() : waiting) { kept.add(`${field}${SUFFIX}`).add(`${field}${PARAMS_SUFFIX}`).add(`${field}${SUFFIX}${VERIFY_SUFFIX}`) }
    let changed = keyed.size > 0 || localized.size > 0 || listKeyed.size > 0
    const next: Record<string, unknown> = {}
    if (keyed.size > 0 && mode === 'draw') { LITERALS.set(next, new Map([...keyed.keys()].filter((field) => !waiting.has(field)).map((field) => [field, node[field]]))) }
    for (const [name, value] of Object.entries(node)) {
      if (kept.has(name)) {
        next[name] = value
        continue
      }
      if (isMessageKeyField(name, value, node) || isParamsOfKey(name, value, node) || isVerifyOfKey(name, value, node) || isLocalesOf(name, value, node) || isKeysOfList(name, value, node)) { continue }
      if (listKeyed.has(name)) {
        next[name] = resolveList(value, listKeyed.get(name)!)
        continue
      }
      if (localized.has(name)) {
        next[name] = localizedOf(localized.get(name)!) ?? value
        continue
      }
      if (waiting.has(name)) {
        next[name] = value
        continue
      }
      if (keyed.has(name)) {
        next[name] = resolveMessage(keyed.get(name)!, { literal: value, params: paramsOf(node[`${name}${PARAMS_SUFFIX}`]), source, verifyLiteral: node[`${name}${SUFFIX}${VERIFY_SUFFIX}`] === true })
        continue
      }
      const resolved = walk(value, inConfirmation || name === 'confirmation' || name === 'mustHold' || name === 'await')
      if (resolved !== value) { changed = true }
      next[name] = resolved
    }
    // `fooKey` with no literal `foo` at all: the resolved text still has to land somewhere.
    for (const [field, map] of localized) {
      const text = localizedOf(map)
      if (!(field in next) && text !== undefined) { next[field] = text }
    }
    for (const [field, key] of keyed) {
      if (!(field in next) && !waiting.has(field)) { next[field] = resolveMessage(key, { literal: undefined, params: paramsOf(node[`${field}${PARAMS_SUFFIX}`]), source }) }
    }
    return changed ? next : node
  }
  return walk(tree) as T
}

/** The sibling-key rule for a page being drawn (see the comment above `ROW_PLACEHOLDER`'s `Mode`, and the one at the top of this file). */
export const resolveMessageKeys = <T>(tree: T, source?: string, translatable: ReadonlySet<string> = DEFAULT_NAMES): T => resolveWith(tree, source, translatable, 'draw')

/** The messages a confirmation held back for the click, resolved now that the row's values are in their parameters (see Mode). */
export const resolveRowMessageKeys = <T>(tree: T, source?: string): T => resolveWith(tree, source, DEFAULT_NAMES, 'click')
