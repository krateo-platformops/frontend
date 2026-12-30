import type { JSONSchema4, JSONSchema4TypeName } from 'json-schema'
import { get } from 'lodash'

import { getLocale, resolveMessage, resolveRowMessageKeys, t } from '../../i18n'
import { RESERVED_PARAM_NAMES } from '../../i18n/reservedParams'
import type { RestActionConfirmation, WidgetAction } from '../../types/Widget'
import { isSecretArrayNode, isSecretBlockNode, isSecretSchemaNode, SECRET_MASK, secretFieldPaths, type SecretPath } from '../../utils/secretFields'

import type { OptionRegistry } from './fieldOptions'
import { goneText, isGone, schemaChoices } from './goneChoice'
import { labelledOptionsOf, optionLabelFor } from './labelledOptions'

/**
 * `confirmation.fields` on a Form's rest action: the form's own answers, said in the words of the write confirmation.
 *
 * A confirmation's `title` and `message` are widget data, written before anyone has typed. This is the one block that reads the answers: each
 * entry names a placeholder (`param`) of the chart's catalog message and the Form field (`field`) whose answer fills it, and the Form fills
 * them as the person submits, so "Share with {who}?" reads "Share with maria.verdi?". The sentence stays the chart's catalog message; the
 * Form supplies only the words for its placeholders. It never opens a second dialog.
 *
 * What a field gives (one rule per kind, nothing guessed from the text):
 *   text            the trimmed text, cut to `maxLength` (80) with an ellipsis
 *   choice          the option's TITLE in the viewer's language, never the const; `as: 'value'` asks for the const
 *   list            the titles, the first `maxItems` (3, at most 10) in the language's list format; when more, `moreKey` says "and N more"
 *   nothing entered the catalog word `emptyKey` (default "none"), never an empty hole in the sentence
 *   date, number    in the viewer's language
 *   boolean         the catalog's yes and no
 *   SECRET          NEVER the value: the mask. A field the schema marks secret (`format: password`, `writeOnly`, at any depth, a list's items
 *                   or a map's values) is masked whatever the chart asked for. A chart test should refuse the pairing (secretFieldsNamedBy).
 *   a group, an object, a list of objects: refused, name a leaf.
 *
 * ALL OR NOTHING: when any entry cannot be filled (the field is not in the form, its kind is refused, a name is taken or reserved), no
 * parameter is filled and the dialog shows the literal `title` and `message` the chart always writes beside the keys, the cause on the console.
 * Never a placeholder on screen (resolveMessage refuses a message it cannot fill and falls to the literal).
 */
type RestAction = WidgetAction & { type: 'rest' | 'service' }
type Field = NonNullable<RestActionConfirmation['fields']>[number]

const DEFAULT_MAX_LENGTH = 80
const DEFAULT_MAX_ITEMS = 3
const TOP_ITEMS = 10
const NO_VALUE_KEY = 'app.common.action-confirmation.no-value'
const MORE_KEY = 'app.common.action-confirmation.list-more'
const PARAM_NAME = /^[A-Za-z_]\w*$/
/** At most this many entries in one confirmation: a sentence with more holes than this is not one a person reads. */
const MAX_FIELDS = 8

/**
 * A choice whose list could not be read has no name to say. A title or message that needs it is not written around the phrase
 * "Couldn’t check this choice": it gives way to a general sentence, and one line names the field.
 */
const UNREAD = '⟦unread⟧'
const GENERAL_KEY = 'app.common.action-confirmation.unread-general'

/** The words a filled confirmation adds for the dialog (confirmModalProps.ts): not a field a chart writes. */
export type FilledConfirmation = RestActionConfirmation & { uncheckedLine?: string }

/** The reason an entry cannot be filled; thrown inside and turned into one console line with the entry's name. */
class Refused extends Error {}

/** A form value by its field name: the whole name as one key first (a composable Form's `token.colorPrimary`), else as a path. */
const valueOf = (values: Record<string, unknown>, name: string): unknown => (name in values ? values[name] : get(values, name))

/** The schema node of a field, by the whole name as one key first, else down the path of `properties`. */
const nodeOf = (schema: JSONSchema4 | undefined, name: string): { node: JSONSchema4 | undefined; path: string[] } => {
  const whole = schema?.properties?.[name]
  if (whole) { return { node: whole, path: [name] } }
  const path = name.split('.')
  let node: JSONSchema4 | undefined = schema
  for (const segment of path) { node = node?.properties?.[segment] }
  return { node, path }
}

/** The types a node declares, without `null`. */
const typesOf = (node: JSONSchema4): string[] => {
  const declared: Array<JSONSchema4TypeName | undefined> = Array.isArray(node.type) ? node.type : [node.type]
  return declared.filter((each): each is JSONSchema4TypeName => each !== undefined && each !== 'null')
}

const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)

/**
 * Whether the answer at `path` is a secret: the node says so, or a secret path of the form covers it (itself, an ancestor, or a wildcard
 * item or value). Never decided from the text of the answer.
 */
export const isSecretAnswer = (node: JSONSchema4 | undefined, path: readonly string[], secretPaths: readonly SecretPath[]): boolean => {
  if (isSecretSchemaNode(node) || isSecretArrayNode(node) || isSecretBlockNode(node)) { return true }
  return secretPaths.some((secret) => secret.length <= path.length && secret.every((segment, at) => segment === '*' || segment === '{*}' || segment === path[at]))
}

/** The fields a confirmation names that are secret in `schema`: what a chart test refuses. */
export const secretFieldsNamedBy = (schema: JSONSchema4 | undefined, fields: readonly Pick<Field, 'field'>[]): string[] => {
  const secrets = secretFieldPaths(schema)
  const secretField = (field: string): boolean => {
    const { node, path } = nodeOf(schema, field)
    return isSecretAnswer(node, path, secrets)
  }
  return fields.map(({ field }) => field).filter(secretField)
}

interface Context {
  locale: string
  optionLabels: OptionRegistry | undefined
  path: string[]
  secretPaths: readonly SecretPath[]
  /** Set when an item of this answer could not be named. */
  unread: { found: boolean }
}

const clip = (text: string, limit: number): string => {
  const letters = Array.from(text.trim())
  return letters.length > limit ? `${letters.slice(0, Math.max(1, limit - 1)).join('')}…` : letters.join('')
}

/** An item of a choice or a list as words: its option title, else what the options a RESTAction listed said, else the value itself. */
const itemWords = (node: JSONSchema4 | undefined, ctx: Context, entry: unknown): string => {
  const offered = optionLabelFor(node, entry)
  const known = ctx.optionLabels?.labelFor(ctx.path, entry)
  // A choice that is no longer offered keeps the name it was shown by, marked, as its field does.
  if (offered === undefined && (isGone(schemaChoices(node), entry) || ctx.optionLabels?.allows(ctx.path, entry) === false)) { return goneText(known) }
  const title = offered ?? known
  if (title === undefined && ctx.optionLabels?.unchecked(ctx.path, entry)) {
    ctx.unread.found = true
    return t('app.widgets.options.unchecked')
  }
  return title ?? (typeof entry === 'string' ? entry.trim() : String(entry))
}

const emptyWord = (field: Field): string => (field.emptyKey ? resolveMessage(field.emptyKey, { literal: t(NO_VALUE_KEY), source: 'confirmation.fields' }) : t(NO_VALUE_KEY))

const count = (value: unknown, low: number, high: number, fallback: number): number =>
  (typeof value === 'number' && Number.isInteger(value) ? Math.min(high, Math.max(low, value)) : fallback)

/** The locale's plain separator between list entries ("a, b, c"), which a list that is cut and followed by "and N more" must use between ALL its entries: the "and" of a full list would otherwise stand twice. Read from a three-entry list, whose first literal is the separator and not the last joiner. */
const listSeparator = (locale: string): string =>
  new Intl.ListFormat(locale, { style: 'long', type: 'unit' }).formatToParts(['a', 'b', 'c']).find((part) => part.type === 'literal')?.value ?? ', '

/** The words for one answer, by the kind of field. Throws `Refused` for a kind that is not a leaf. */
const wordsFor = (field: Field, node: JSONSchema4, value: unknown, ctx: Context): string => {
  const types = typesOf(node)
  if (types.includes('object') || node.properties) { throw new Refused(`"${field.field}" is a group; name one of its fields`) }
  if (types.includes('array')) {
    const items = node.items && !Array.isArray(node.items) ? node.items : undefined
    if (items && (typesOf(items).includes('object') || items.properties)) { throw new Refused(`"${field.field}" is a list of objects; name a leaf`) }
    const entries = (Array.isArray(value) ? value : [value]).map((entry) => (field.as === 'value' ? String(entry) : itemWords(items, ctx, entry)))
    const shown = entries.slice(0, count(field.maxItems, 1, TOP_ITEMS, DEFAULT_MAX_ITEMS))
    if (entries.length === shown.length) { return new Intl.ListFormat(ctx.locale, { style: 'long', type: 'conjunction' }).format(shown) }
    const head = shown.join(listSeparator(ctx.locale))
    const hidden = entries.length - shown.length
    return resolveMessage(field.moreKey ?? MORE_KEY, { literal: `${head}, +${hidden}`, params: { count: hidden, head, shown: head }, source: 'confirmation.fields' })
  }
  if (types.includes('boolean')) { return value === true || value === 'true' ? t('app.common.action-confirmation.yes') : t('app.common.action-confirmation.no') }
  if (types.includes('number') || types.includes('integer')) {
    const number = Number(value)
    if (!Number.isFinite(number)) { throw new Refused(`"${field.field}" holds ${String(value)}, not a number`) }
    return new Intl.NumberFormat(ctx.locale).format(number)
  }
  if (node.format === 'date' || node.format === 'date-time') {
    const date = new Date(String(value))
    if (Number.isNaN(date.getTime())) { throw new Refused(`"${field.field}" holds ${String(value)}, not a date`) }
    return node.format === 'date'
      ? new Intl.DateTimeFormat(ctx.locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date)
      : new Intl.DateTimeFormat(ctx.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  }
  if (field.as === 'value') { return clip(String(value), field.maxLength ?? DEFAULT_MAX_LENGTH) }
  const isChoice = !!labelledOptionsOf(node) || Array.isArray(node.enum) || ctx.optionLabels?.labelFor(ctx.path, value) !== undefined || !!ctx.optionLabels?.unchecked(ctx.path, value) || ctx.optionLabels?.allows(ctx.path, value) === false
  return clip(isChoice ? itemWords(node, ctx, value) : String(value), count(field.maxLength, 1, 200, DEFAULT_MAX_LENGTH))
}

/** One entry's words: the secret mask, the empty word, or the kind's words. */
const entryWords = (field: Field, schema: JSONSchema4 | undefined, values: Record<string, unknown>, secrets: readonly SecretPath[], optionLabels: OptionRegistry | undefined, unread: { found: boolean }): string => {
  const { node, path } = nodeOf(schema, field.field)
  if (!node) { throw new Refused(`"${field.field}" is not a field of this form`) }
  const value = valueOf(values, field.field)
  // THE GUARD, before anything is read of the answer: a secret is masked whatever the chart asked for, never its value.
  if (isSecretAnswer(node, path, secrets)) { return isEmpty(value) ? emptyWord(field) : SECRET_MASK }
  if (isEmpty(value)) { return emptyWord(field) }
  return wordsFor(field, node, value, { locale: getLocale(), optionLabels, path, secretPaths: secrets, unread })
}

/** A field as the form names it on screen. */
const labelOf = (schema: JSONSchema4 | undefined, name: string): string => nodeOf(schema, name).node?.title?.trim() || name

/**
 * The confirmation after the names that could not be read: the title and the message that needed one give way to the general
 * sentence (said once, when both did), the other stays; `uncheckedLine` names the fields.
 */
const withoutUnread = (confirmation: RestActionConfirmation, labels: string[], phrase: string): FilledConfirmation => {
  const needs = (text: unknown): boolean => typeof text === 'string' && text.includes(UNREAD)
  const said = (params: unknown) => (params ? Object.fromEntries(Object.entries(params as Record<string, unknown>).map(([name, value]) => [name, value === UNREAD ? phrase : value])) : params) as FilledConfirmation['titleParams']
  const next = { ...confirmation } as FilledConfirmation & Record<string, unknown>
  // A list that holds one unread item among named ones carries the mark inside its words.
  const titleNeeded = needs(next.title)
  if (titleNeeded) { next.title = t(GENERAL_KEY) }
  if (needs(next.message)) {
    if (titleNeeded) {
      delete (next as { message?: string }).message
    } else {
      next.message = t(GENERAL_KEY)
    }
  }
  if (next['titleParams']) { next['titleParams'] = said(next['titleParams']) }
  if (next['messageParams']) { next['messageParams'] = said(next['messageParams']) }
  const fields = new Intl.ListFormat(getLocale(), { style: 'long', type: 'conjunction' }).format(labels)
  next.uncheckedLine = labels.length === 1 ? t('app.common.action-confirmation.unread-field', { field: fields }) : t('app.common.action-confirmation.unread-fields', { fields })
  return next
}

/**
 * The action with its `confirmation.fields` read into the parameters of its title and message, and the held-back keys resolved. An action
 * with no `fields` is returned as it came: nothing about it is touched.
 */
export const withResolvedFields = (action: RestAction, values: Record<string, unknown>, form: { optionLabels?: OptionRegistry | undefined; schema?: JSONSchema4 | undefined; secretPaths?: readonly SecretPath[] | undefined }): RestAction => {
  const { confirmation } = action
  const fields = confirmation?.fields
  if (!confirmation || !fields?.length) { return action }
  const secrets = [...(form.secretPaths ?? []), ...secretFieldPaths(form.schema)]
  let filled: Record<string, string> | undefined
  const unreadFields: string[] = []
  try {
    if (fields.length > MAX_FIELDS) { throw new Refused(`at most ${MAX_FIELDS} fields, this names ${fields.length}`) }
    const taken = new Set([...Object.keys(confirmation.titleParams ?? {}), ...Object.keys(confirmation.messageParams ?? {})])
    const out: Record<string, string> = {}
    for (const field of fields) {
      if (!PARAM_NAME.test(field.param) || RESERVED_PARAM_NAMES.has(field.param)) { throw new Refused(`"${field.param}" cannot be a placeholder name`) }
      if (taken.has(field.param) || field.param in out) { throw new Refused(`"${field.param}" is given twice`) }
      const unread = { found: false }
      const words = entryWords(field, form.schema, values, secrets, form.optionLabels, unread)
      // The mark stands where the words would, until the sentences are written and it is known which of them needed the name.
      out[field.param] = unread.found ? UNREAD : words
      if (unread.found) { unreadFields.push(labelOf(form.schema, field.field)) }
    }
    filled = out
  } catch (error) {
    if (!(error instanceof Refused)) { throw error }
    console.error(`[confirmation.fields] the dialog keeps its written title and message: ${error.message}`)
  }
  const { fields: named, ...rest } = confirmation
  void named
  const next = filled
    ? { ...rest, messageParams: { ...confirmation.messageParams, ...filled }, titleParams: { ...confirmation.titleParams, ...filled } }
    : rest
  const written = resolveRowMessageKeys(next as RestActionConfirmation)
  return { ...action, confirmation: unreadFields.length > 0 ? withoutUnread(written, unreadFields, t('app.widgets.options.unchecked')) : written }
}
