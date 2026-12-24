import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'

import { type FieldPath, nodeAt, resolveFieldPath } from './fieldDependencies'
import { VISIBLE_WHEN_KEY } from './fieldKeys'
import type { OptionRegistry } from './fieldOptions'
import { optionLabelFor } from './labelledOptions'
import { fieldLabel } from './schemaRules'

/** The field a rule tests, as a path from the form's root. */
const fieldOf = (rule: unknown, scope: FieldPath): FieldPath | undefined => {
  const { field } = (rule ?? {}) as { field?: unknown }
  return typeof field === 'string' ? resolveFieldPath(field.trim(), scope) : undefined
}

/** One `{ field, equals }` rule as the sentence "Service type is NodePort", or undefined for any other rule. */
const clause = (rule: unknown, schema: JSONSchema4 | undefined, scope: FieldPath, registry?: OptionRegistry): string | undefined => {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) { return undefined }
  const { equals, field, notEmpty } = rule as { equals?: unknown; field?: unknown; notEmpty?: unknown }
  if (typeof field !== 'string') { return undefined }
  const path = resolveFieldPath(field.trim(), scope)
  const parent = nodeAt(schema, path)
  const key = String(path[path.length - 1] ?? '')
  const title = parent ? fieldLabel(key, parent) : key
  if (notEmpty === true && !('equals' in rule)) { return t('app.widgets.form.revealed-clause-has-value', { field: title }) }
  if (!('equals' in rule)) { return undefined }
  const shown = optionLabelFor(parent, equals) ?? registry?.labelFor(path, equals) ?? (typeof equals === 'string' ? equals : JSON.stringify(equals))
  return t('app.widgets.form.revealed-clause', { field: title, value: shown })
}

/**
 * Why a field a `displayingDependencies` rule reveals is on screen: "Shown because Service type is
 * NodePort". The field is only rendered while its rule holds, so the sentence is the rule itself,
 * named with the parent field's title and the option's label. Undefined for a field with no rule,
 * and for a rule made of anything but "equals" and "notEmpty" tests. It is also left out when every
 * field the rule tests is `above`, the sibling drawn directly over this field: the note would say
 * what the person is looking at. A rule that also tests a field elsewhere keeps its note.
 */
export const revealNote = (node: JSONSchema4, schema: JSONSchema4 | undefined, scope: FieldPath, registry?: OptionRegistry, above?: string): string | undefined => {
  const rule = node[VISIBLE_WHEN_KEY] as unknown
  if (!rule || typeof rule !== 'object') { return undefined }
  const { all } = rule as { all?: unknown }
  if (above !== undefined) {
    const aboveAt = [...scope, above]
    const tested = (Array.isArray(all) ? all : [rule]).map((each) => fieldOf(each, scope))
    if (tested.length > 0 && tested.every((path) => path !== undefined && path.length === aboveAt.length && path.every((part, at) => part === aboveAt[at]))) { return undefined }
  }
  const clauses = Array.isArray(all) ? all.map((each) => clause(each, schema, scope, registry)) : [clause(rule, schema, scope, registry)]
  if (!clauses.length || clauses.some((each) => each === undefined)) { return undefined }
  const joined = (clauses as string[]).reduce((left, right) => t('app.widgets.form.revealed-and', { left, right }))
  return t('app.widgets.form.revealed-because', { conditions: joined })
}
