import type { JSONSchema4 } from 'json-schema'

import { isSecretSchemaNode, spreadWriteOnly } from '../../utils/secretFields'
import { isShortText, type PickState } from '../../utils/sourcePick'

import { ROW } from './fieldDependencies'
import { fieldInputOf, passwordInputOf, takesFieldInput } from './fieldInputs'
import { CHECK_KEY, CHECKBOX_KEY, HELP_KEY, INPUT_KEY, INTERNAL_KEYS, LAYOUT_KEY, LIST_ROWS_KEY, OPTIONS_KEY, PATTERN_MESSAGE_KEY, REQUIRED_MESSAGE_KEY, ROW_TITLE_KEY, SUGGESTIONS_KEY, TEXTAREA_KEY, VISIBLE_WHEN_KEY } from './fieldKeys'
import { normalizeNullableTypes } from './nullableTypes'

/**
 * The field configuration of a schema form, as `widgetData` carries it — the format of the
 * previous frontend, typed in Form.schema.json so the CRD and snowplow validate it:
 *
 * ```yaml
 * autocomplete:            # options from a RESTAction; typed text is kept unless closed
 *   - { name: region, resourceRefId: regions, closed: true }
 *   - { name: owner, resourceRefId: users, extra: { key: q }, minChars: 2 }
 * checkboxes:              # a boolean drawn as a Checkbox labelled by its title (checkboxField.tsx)
 *   - { name: consent, link: { text: privacy policy, href: https://example.com/privacy }, requiredMessage: Please agree. }
 * dependencies:            # options that depend on another field's value; a closed list unless closed: false
 *   - { name: zone, dependsOn: { name: region }, resourceRefId: zones, extra: { key: region } }
 * displayingDependencies:  # shown only while the condition holds
 *   - { name: service.nodePort, dependsOn: { name: service.type, conditionType: value, value: { type: string, stringValue: NodePort } } }
 * objectFields:            # a list of objects, its rows titled by one of their fields
 *   - { path: hosts, displayField: host }
 *   - { path: sections, displayField: label, reorderable: true, fixedRows: true, hiddenFields: [id, label] }
 * suggestions:             # a static, open catalogue
 *   - { name: logLevel, options: [{ value: info }, { value: warn, label: Warning }] }
 * fieldHelp:               # help text under the input (antd Form.Item `extra`)
 *   - { name: phone, text: Start with + and your country code. }
 * fieldChecks:             # a check against an allow-listed endpoint while typing (fieldCheck.tsx)
 *   - { name: username, path: /intake/checks, answers: [...], otherwise: {...} }
 * fieldInputs:             # a field's placeholder, input type and autocomplete token (fieldInputs.ts)
 *   - { name: email, type: email, autoComplete: email, placeholder: jane@example.com }
 * fieldLayout:             # rows that override the automatic pairing of short fields (fieldLayout.ts)
 *   - { fields: [cpu, memory] }      # these side by side
 *   - { fields: [description] }      # this one alone, full width
 * optionLabels:           # the words a closed choice shows for its values; the value stays what is sent (below)
 *   - { name: target, options: [{ value: hub, label: This platform (hub) }] }
 * textareas:               # a string drawn as a multi-line TextArea
 *   - { name: description, rows: 4 }   # grows with its text, with no limit
 *   - { name: notes, rows: 3, maxRows: 10 }   # grows to 10 rows, then scrolls
 *   - { name: body, rows: 6, fill: true }   # in a drawer: takes the height left, never under 6 rows
 * validationMessages:      # the message a required field shows when left empty
 *   - { name: email, requiredMessage: Enter your email address. }
 * ```
 *
 * `name`, `path` and `dependsOn.name` are dotted paths from the root of the form. A path goes
 * through a list without an index: `hosts.zone` is the `zone` of every `hosts` row, and a
 * `dependsOn.name` inside the same list (`hosts.region`) reads the same row.
 *
 * `applyFieldConfig` writes each entry on the schema node it names (fieldKeys.ts), where the
 * form's controls read it. An entry naming no field, or malformed, is skipped: a mistake in the
 * configuration never blanks the form.
 */

type Raw = Record<string, unknown>

/** What an `objectFields` entry sets beyond the row title; read back by SchemaFields. */
export interface ListRows {
  /** Move up / Move down on each row, every row open */
  reorderable?: true
  /** the rows the list started with, no Add and no Remove */
  fixedRows?: true
  /** fields of a row that are carried with it and not drawn */
  hiddenFields?: string[]
}

const isRecord = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value)

const text = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() ? value.trim() : undefined)

/** The schema template path a dotted `name` names (lists crossed as ROW), or undefined. */
export const templatePathOf = (schema: JSONSchema4, name: string): string[] | undefined => {
  const keys = name.split('.').map((key) => key.trim())
  if (!keys.length || keys.some((key) => !key)) { return undefined }
  const path: string[] = []
  let node: JSONSchema4 | undefined = schema
  for (const key of keys) {
    while (node && !node.properties?.[key] && node.items && !Array.isArray(node.items)) {
      node = node.items
      path.push(ROW)
    }
    node = node?.properties?.[key]
    if (!node) { return undefined }
    path.push(key)
  }
  return path
}

const nodeAtTemplate = (schema: JSONSchema4, path: string[]): JSONSchema4 | undefined =>
  path.reduce<JSONSchema4 | undefined>((node, key) => {
    if (!node) { return undefined }
    if (key === ROW) { return Array.isArray(node.items) ? undefined : node.items }
    return node.properties?.[key]
  }, schema)

/**
 * The field reference the form resolves (see `resolveFieldPath`): the template path from the
 * root, so a reference into the list the field lives in reads the field's own row.
 */
const reference = (schema: JSONSchema4, name: unknown): string | undefined => {
  const dotted = text(name)
  const path = dotted ? templatePathOf(schema, dotted) : undefined
  return path ? `/${path.join('.')}` : undefined
}

/** A deep copy without the internal keys an incoming schema must not carry. */
const cleanCopy = (value: unknown): unknown => {
  if (Array.isArray(value)) { return value.map(cleanCopy) }
  if (!isRecord(value)) { return value }
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !INTERNAL_KEYS.includes(key))
    .map(([key, child]) => [key, cleanCopy(child)]))
}

const entries = (list: unknown): Raw[] => (Array.isArray(list) ? list.filter(isRecord) : [])

/** An object with fields or a list: drawn as a group, not as one input. */
const isGroupish = (node: JSONSchema4): boolean => node.type === 'object' || node.type === 'array'

const optionsOf = (schema: JSONSchema4, entry: Raw, closedByDefault: boolean, withDependsOn: boolean): Raw | undefined => {
  const ref = text(entry.resourceRefId)
  if (!ref) { return undefined }
  const key = isRecord(entry.extra) ? entry.extra.key : undefined
  const options: Raw = { closed: typeof entry.closed === 'boolean' ? entry.closed : closedByDefault, ref }
  if (entry.fallback !== undefined) { options.fallback = entry.fallback }
  if (withDependsOn) {
    const field = isRecord(entry.dependsOn) ? reference(schema, entry.dependsOn.name) : undefined
    // A dependency naming no field still reaches the field, which then says why it cannot load.
    options.dependsOn = { field: field ?? '', param: key }
  } else if (key !== undefined) {
    options.search = { minChars: entry.minChars, param: key }
  }
  return options
}

/** The value a `conditionType: value` condition expects, as the previous frontend typed it. */
const expectedValue = (value: unknown): { value: unknown } | undefined => {
  if (!isRecord(value)) { return undefined }
  switch (value.type) {
    case 'string': return { value: value.stringValue }
    case 'integer': return { value: value.integerValue }
    case 'boolean': return { value: value.booleanValue }
    case 'array': return { value: value.arrayValue }
    case 'option': return isRecord(value.optionValue) ? { value: value.optionValue.value } : undefined
    case 'null': return { value: null }
    default: return undefined
  }
}

const conditionOf = (schema: JSONSchema4, entry: Raw): Raw | undefined => {
  if (!isRecord(entry.dependsOn)) { return undefined }
  const field = reference(schema, entry.dependsOn.name)
  if (!field) { return undefined }
  if (entry.dependsOn.conditionType === 'notEmpty') { return { field, notEmpty: true } }
  if (entry.dependsOn.conditionType === 'value') {
    const expected = expectedValue(entry.dependsOn.value)
    return expected ? { equals: expected.value, field } : undefined
  }
  return undefined
}

/**
 * `schema` with the `widgetData` field configuration written on the nodes it names. The input is
 * not changed.
 */
/** Whether some field of the schema (at any depth) is a TextArea that `fill`s the height it is given. */
export const hasFillTextarea = (node: JSONSchema4 | undefined): boolean => {
  if (!node || typeof node !== 'object') { return false }
  const textarea: unknown = node[TEXTAREA_KEY]
  if (textarea && typeof textarea === 'object' && (textarea as { fill?: unknown }).fill === true) { return true }
  const children = [...Object.values(node.properties ?? {}), ...(node.items && !Array.isArray(node.items) ? [node.items] : [])]
  return children.some(hasFillTextarea)
}

/** An address the form may draw as a link to somewhere else: https only. */
const httpsOnly = (value: unknown): string | undefined => (typeof value === 'string' && /^https:\/\//i.test(value) ? value : undefined)

/**
 * The link a checkbox is finally drawn with, or undefined when it has none. `sourceLink` (with a text a pick chose): the link that goes with
 * that text, from the SAME entry as the text: its `from` field is the address (https only; a field that is there but is not https draws no
 * link), else `href`, the entry's own address, when the entry has no such field. Otherwise the plain `link`, when it has an address and a phrase.
 * One function for what is drawn and for `withoutLinkResult`, so the two can never disagree about whether a link is there.
 */
export const checkboxLink = (entry: Raw, picked: PickState | undefined): { href: string; text: string } | undefined => {
  if (picked?.state === 'picked' && isRecord(entry.sourceLink)) {
    const field = text(entry.sourceLink.from)
    const given = field ? picked.entry[field] : undefined
    const href = httpsOnly(given === undefined ? text(entry.sourceLink.href) : given)
    const phrase = text(entry.sourceLink.text)
    return href && phrase ? { href, text: phrase } : undefined
  }
  const plain = isRecord(entry.link) ? { href: text(entry.link.href), text: text(entry.link.text) } : undefined
  return plain?.href && plain.text ? { href: plain.href, text: plain.text } : undefined
}

export const applyFieldConfig = (schema: JSONSchema4 | undefined, config: Raw): JSONSchema4 | undefined => {
  if (!schema) { return schema }
  const root = cleanCopy(schema) as JSONSchema4
  // A type of one kind plus "null" becomes that kind and a mark, at every depth, before anything below reads a `type` (nullableTypes.ts).
  normalizeNullableTypes(root)
  spreadWriteOnly(root)
  const at = (name: unknown): JSONSchema4 | undefined => {
    const dotted = text(name)
    const path = dotted ? templatePathOf(root, dotted) : undefined
    return path ? nodeAtTemplate(root, path) : undefined
  }

  for (const entry of entries(config.autocomplete)) {
    const node = at(entry.name)
    const options = node && optionsOf(root, entry, false, false)
    if (node && options) { node[OPTIONS_KEY] = options }
  }
  // After autocomplete: a field in both lists depends on another, as the previous frontend had it.
  for (const entry of entries(config.dependencies)) {
    const node = at(entry.name)
    const options = node && optionsOf(root, entry, true, true)
    if (node && options) { node[OPTIONS_KEY] = options }
  }

  const conditions = new Map<JSONSchema4, Raw[]>()
  for (const entry of entries(config.displayingDependencies)) {
    const node = at(entry.name)
    const condition = node && conditionOf(root, entry)
    if (node && condition) { conditions.set(node, [...(conditions.get(node) ?? []), condition]) }
  }
  for (const [node, all] of conditions) {
    node[VISIBLE_WHEN_KEY] = all.length === 1 ? all[0] : { all }
  }

  for (const entry of entries(config.objectFields)) {
    const node = at(entry.path)
    const displayField = text(entry.displayField)
    if (node && displayField) { node[ROW_TITLE_KEY] = displayField }
    // How the rows of the list behave (SchemaFields.tsx `listRowsOf`): only what the entry sets.
    const rows: ListRows = {}
    if (entry.reorderable === true) { rows.reorderable = true }
    if (entry.fixedRows === true) { rows.fixedRows = true }
    const hidden = Array.isArray(entry.hiddenFields) ? entry.hiddenFields.flatMap((name) => text(name) ?? []) : []
    if (hidden.length) { rows.hiddenFields = hidden }
    if (node && Object.keys(rows).length) { node[LIST_ROWS_KEY] = rows }
  }

  // A checkbox is a way to draw a boolean: an entry naming any other field is skipped.
  const picks = isRecord(config.picks) ? (config.picks as Record<string, PickState>) : undefined
  for (const entry of entries(config.checkboxes)) {
    const node = at(entry.name)
    if (node?.type !== 'boolean') { continue }
    const spec: Raw = {}
    // `fromPick`: the text comes from the entry a `sourcePicks` pick chose (sourcePicks.ts). A pick that is off (its block is not in the
    // source) leaves the checkbox as written; one that is on but has no list for it means the thing is not offered: the field goes. So does
    // a field whose source gave nothing at all (`unavailable`): a form never draws a sentence the source did not give.
    const pickName = text(entry.fromPick)
    const picked = pickName ? picks?.[pickName] : undefined
    if (picked?.state === 'absent' || picked?.state === 'unavailable') {
      const name = text(entry.name)
      if (name && root.properties?.[name] === node) {
        root.properties = Object.fromEntries(Object.entries(root.properties).filter(([key]) => key !== name))
        if (Array.isArray(root.required)) { root.required = root.required.filter((each) => each !== name) }
      }
      continue
    }
    if (picked?.state === 'picked' && typeof picked.entry.text === 'string') {
      const long = !isShortText(picked.entry.text)
      spec.source = { language: picked.language, long, text: picked.entry.text, usedFallback: picked.usedFallback }
      // A short text IS the label; for a long one the label is the neutral sentence the checkbox component draws.
      if (!long) { node.title = picked.entry.text }
    }
    const link = checkboxLink(entry, picked)
    if (link) { spec.link = link }
    const requiredMessage = text(entry.requiredMessage)
    if (requiredMessage) { spec.requiredMessage = requiredMessage }
    if (entry.hideOptionalMark === true) { spec.hideOptionalMark = true }
    node[CHECKBOX_KEY] = spec
  }

  for (const entry of entries(config.suggestions)) {
    const node = at(entry.name)
    if (node && Array.isArray(entry.options)) { node[SUGGESTIONS_KEY] = entry.options }
  }

  // Help under a field's input: a leaf's, so an entry naming a group or a list is skipped.
  for (const entry of entries(config.fieldHelp)) {
    const node = at(entry.name)
    const help = text(entry.text)
    if (node && help && !isGroupish(node)) { node[HELP_KEY] = help }
  }

  // A check runs on a typed leaf: a group, a list or a boolean has no text to check.
  for (const entry of entries(config.fieldChecks)) {
    const dotted = text(entry.name)
    const node = at(entry.name)
    const path = text(entry.path)
    if (!dotted || !node || !path || isGroupish(node) || node.type === 'boolean') { continue }
    const spec: Raw = {
      answers: entries(entry.answers),
      bodyKey: text(entry.bodyKey) ?? dotted.split('.').pop(),
      path,
    }
    if (isRecord(entry.bodyExtras)) { spec.bodyExtras = entry.bodyExtras }
    if (typeof entry.debounceMs === 'number') { spec.debounceMs = entry.debounceMs }
    if (typeof entry.timeoutMs === 'number') { spec.timeoutMs = entry.timeoutMs }
    if (isRecord(entry.otherwise)) { spec.otherwise = entry.otherwise }
    node[CHECK_KEY] = spec
  }

  // The words a closed choice shows for its values, while the value posted stays the raw one. The field's
  // `enum` stays as it was and `oneOf` (the labelled options every control already reads) is written beside it
  // naming the same values, so the two agree; a value the entry gives no label for shows itself. Only a string
  // `enum` with no `oneOf` of its own is labelled, and so is the `items` of an array whose items carry one (a
  // multi-select): any other entry is skipped.
  for (const entry of entries(config.optionLabels)) {
    // `clusters.items` names the same thing as `clusters`: the items of the array.
    const field = at(typeof entry.name === 'string' ? entry.name.replace(/\.items$/, '') : entry.name)
    const node = field?.type === 'array' && field.items && !Array.isArray(field.items) ? field.items : field
    if (node?.type !== 'string' || Array.isArray(node.oneOf) || !Array.isArray(node.enum) || !node.enum.every((value) => typeof value === 'string')) { continue }
    const labels = new Map(entries(entry.options).flatMap((option) => (text(option.value) && text(option.label) ? [[text(option.value)!, { description: text(option.description), disabled: option.disabled === true, disabledReason: text(option.disabledReason), group: text(option.group), label: text(option.label)!, warning: text(option.warning) }] as const] : [])))
    if (labels.size === 0) { continue }
    node.oneOf = (node.enum).map((value) => {
      const named = labels.get(value)
      return { const: value, title: named?.label ?? value, ...(named?.description ? { description: named.description } : {}), ...(named?.group ? { group: named.group } : {}), ...(named?.warning ? { warning: named.warning } : {}), ...(named?.disabled ? { disabled: true, ...(named.disabledReason ? { disabledReason: named.disabledReason } : {}) } : {}) }
    })
  }

  // A textarea is a way to draw free text: a string with no list of values. Any other is skipped.
  for (const entry of entries(config.textareas)) {
    const node = at(entry.name)
    if (node?.type !== 'string' || Array.isArray(node.enum) || Array.isArray(node.oneOf)) { continue }
    node[TEXTAREA_KEY] = { ...(typeof entry.maxRows === 'number' ? { maxRows: entry.maxRows } : {}), ...(typeof entry.rows === 'number' ? { rows: entry.rows } : {}), ...(entry.fill === true ? { fill: true } : {}) }
  }

  // A field's input: a string-valued leaf that is not a secret takes its placeholder, type and typing
  // attributes; a secret takes `generate` and `confirm` and nothing else. Any other entry is skipped.
  for (const entry of entries(config.fieldInputs)) {
    const node = at(entry.name)
    let input: object | undefined
    if (node && isSecretSchemaNode(node)) {
      input = passwordInputOf(entry)
    } else if (node && takesFieldInput(node)) {
      input = fieldInputOf(entry)
    }
    if (node && input) { node[INPUT_KEY] = input }
  }

  // A forced row: each field it names remembers its row (fieldLayout.ts). A field already in an
  // earlier row stays there; a name that is no field is skipped.
  entries(config.fieldLayout).forEach((entry, row) => {
    const names = Array.isArray(entry.fields) ? entry.fields : []
    for (const name of names) {
      const node = at(name)
      if (node && node[LAYOUT_KEY] === undefined) { node[LAYOUT_KEY] = row }
    }
  })

  // The message a required field shows when it is left empty, in place of "<Label> is required".
  for (const entry of entries(config.validationMessages)) {
    const node = at(entry.name)
    const requiredMessage = text(entry.requiredMessage)
    if (node && requiredMessage) { node[REQUIRED_MESSAGE_KEY] = requiredMessage }
    // What a value that does not match the field's `pattern` is told, in words, in place of the expression itself.
    const patternMessage = text(entry.patternMessage)
    if (node && patternMessage) { node[PATTERN_MESSAGE_KEY] = patternMessage }
  }

  return root
}
