import { resolveMessageKeys } from '../../i18n'

export interface ConditionPill {
  color?: string
  status?: string
  type?: string
}

/** The one text of a pill that a catalog key can name: `typeKey` (and `typeParams`) beside the literal `type`. */
const PILL_TRANSLATABLE: ReadonlySet<string> = new Set(['type'])

/**
 * The pills of a `conditions` cell: its `stringValue` is a JSON array of `{type, status, color}`. A pill may carry
 * `typeKey` (and `typeParams`) beside `type`; they are resolved by the same rule every other keyed text uses
 * (resolveMessageKeys), so the pill shows the viewer's language where the catalog has the key and its own `type`
 * where it has not. No value, bad JSON or something that is not an array gives no pills.
 */
export const conditionPills = (stringValue: string | undefined): ConditionPill[] => {
  if (!stringValue) { return [] }
  let parsed: unknown
  try {
    parsed = JSON.parse(stringValue)
  } catch {
    return []
  }
  if (!Array.isArray(parsed)) { return [] }
  return resolveMessageKeys(parsed as ConditionPill[], undefined, PILL_TRANSLATABLE)
}
