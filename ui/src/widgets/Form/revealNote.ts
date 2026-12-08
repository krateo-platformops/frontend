import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'

import { type FieldPath, nodeAt, resolveFieldPath } from './fieldDependencies'
import { VISIBLE_WHEN_KEY } from './fieldKeys'
import { optionLabelFor } from './labelledOptions'
import { fieldLabel } from './schemaRules'

/** One `{ field, equals }` rule as the sentence "Service type is NodePort", or undefined for any other rule. */
const clause = (rule: unknown, schema: JSONSchema4 | undefined, scope: FieldPath): string | undefined => {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) { return undefined }
  const { equals, field } = rule as { equals?: unknown; field?: unknown }
  if (typeof field !== 'string' || !('equals' in rule)) { return undefined }
  const path = resolveFieldPath(field.trim(), scope)
  const parent = nodeAt(schema, path)
  const key = String(path[path.length - 1] ?? '')
  const shown = optionLabelFor(parent, equals) ?? (typeof equals === 'string' ? equals : JSON.stringify(equals))
  return t('app.widgets.form.revealed-clause', { field: parent ? fieldLabel(key, parent) : key, value: shown })
}

/**
 * Why a field a `displayingDependencies` rule reveals is on screen: "Shown because Service type is
 * NodePort". The field is only rendered while its rule holds, so the sentence is the rule itself,
 * named with the parent field's title and the option's label. Undefined for a field with no rule,
 * and for a rule that is not made of "equals" tests (a `notEmpty` rule has no wording yet).
 */
export const revealNote = (node: JSONSchema4, schema: JSONSchema4 | undefined, scope: FieldPath): string | undefined => {
  const rule = node[VISIBLE_WHEN_KEY] as unknown
  if (!rule || typeof rule !== 'object') { return undefined }
  const { all } = rule as { all?: unknown }
  const clauses = Array.isArray(all) ? all.map((each) => clause(each, schema, scope)) : [clause(rule, schema, scope)]
  if (!clauses.length || clauses.some((each) => each === undefined)) { return undefined }
  const joined = (clauses as string[]).reduce((left, right) => t('app.widgets.form.revealed-and', { left, right }))
  return t('app.widgets.form.revealed-because', { conditions: joined })
}
