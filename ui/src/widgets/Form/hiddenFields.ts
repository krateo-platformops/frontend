import type { JSONSchema4 } from 'json-schema'

import { omitEmptySecretPaths, type SecretPath } from '../../utils/secretFields'

import { LIST_ROWS_KEY } from './fieldKeys'
import { isNullable } from './nullableTypes'
import { hasValue } from './schemaRules'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * What antd hands a submit is the REGISTERED fields only, and a list's `hiddenFields` (the ones that ride with a row
 * without being drawn: its id, its label) are not registered. Read as they are, every row would lose them. The
 * form's whole store still holds them, and antd moves a row there with all of its values, so a reorder or a removal
 * keeps each id with its row, which is why they are taken from the store row by row and never merged back by position in the schema.
 *
 * Returns `values` with, for each list the schema gives `hiddenFields` (at any depth: in an object, in the rows of another
 * list), every row completed from its store row: the registered (validated, current) values win, the hidden ones are
 * filled from the store. A value the store keeps for a field that is no longer drawn is NOT brought back: only the hidden
 * fields of a row are. Same reference when nothing needed restoring. This one definition of "what is sent" serves the
 * submit, the Review and the live count.
 */
export const withHiddenFields = (values: Record<string, unknown>, store: Record<string, unknown>, schema: JSONSchema4 | undefined): Record<string, unknown> => {
  const restore = (node: JSONSchema4 | undefined, value: unknown, stored: unknown): unknown => {
    if (!node) { return value }
    // A nullable object that was stored as `null` and that nothing was entered in goes back as `null`: the registered fields of its
    // block come back as an object of empties, which would be sent as `{}` (or dropped, which a replace reads as a deletion).
    if (isNullable(node) && stored === null && (value === undefined || (isRecord(value) && !hasValue(value)))) { return null }
    if (node.type === 'array' && Array.isArray(value) && Array.isArray(stored)) {
      const hidden = (node[LIST_ROWS_KEY] as { hiddenFields?: string[] } | undefined)?.hiddenFields ?? []
      const items = node.items && !Array.isArray(node.items) ? node.items : undefined
      let changed = false
      const next = (value as unknown[]).map((row, index): unknown => {
        const own = stored[index] as unknown
        let completed = row
        if (isRecord(row) && isRecord(own)) {
          const missing = hidden.filter((name) => !(name in row) && name in own)
          if (missing.length > 0) { completed = { ...Object.fromEntries(missing.map((name) => [name, own[name]])), ...row } }
        }
        const inside = restore(items, completed, own)
        if (inside !== row) { changed = true }
        return inside
      })
      return changed ? next : value
    }
    if (node.type === 'object' && node.properties && isRecord(value) && isRecord(stored)) {
      let changed = false
      const next: Record<string, unknown> = { ...value }
      for (const [key, child] of Object.entries(node.properties)) {
        if (!(key in value)) { continue }
        const restored = restore(child, value[key], stored[key])
        if (restored !== value[key]) {
          next[key] = restored
          changed = true
        }
      }
      return changed ? next : value
    }
    return value
  }
  return restore(schema, values, store) as Record<string, unknown>
}

/**
 * What the form SENDS, shows in its Review and counts as changed: the registered values completed with a list's hidden fields
 * (`withHiddenFields`), without the secret fields that were typed into and cleared again (`omitEmptySecretPaths`). Every one of those
 * reads the form through this, so none of them can disagree about it.
 */
export const submittedValues = (registered: Record<string, unknown>, store: Record<string, unknown>, schema: JSONSchema4 | undefined, secretPaths: readonly SecretPath[] | undefined): Record<string, unknown> =>
  omitEmptySecretPaths(withHiddenFields(registered, store, schema), secretPaths ?? [])
