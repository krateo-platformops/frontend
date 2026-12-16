import type { JSONSchema4 } from 'json-schema'

import { LIST_ROWS_KEY } from './fieldKeys'

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * What antd hands a submit is the REGISTERED fields only, and a list's `hiddenFields` (the ones that ride with a row
 * without being drawn: its id, its label) are not registered. Read as they are, every row would lose them. The
 * form's whole store still holds them, and antd moves a row there with all of its values, so a reorder keeps each
 * id with its row, which is why they are taken from the store row by row and never merged back by position in the schema.
 *
 * Returns `values` with, for each list the schema gives `hiddenFields`, every row put over its store row: the
 * registered (validated, current) values win, the hidden ones are filled from the store. Same reference when nothing needed restoring.
 */
export const withHiddenFields = (values: Record<string, unknown>, store: Record<string, unknown>, schema: JSONSchema4 | undefined): Record<string, unknown> => {
  const restore = (node: JSONSchema4 | undefined, value: unknown, stored: unknown): unknown => {
    if (!node) { return value }
    const rows = node[LIST_ROWS_KEY] as { hiddenFields?: string[] } | undefined
    if (node.type === 'array' && rows?.hiddenFields?.length && Array.isArray(value) && Array.isArray(stored)) {
      let changed = false
      const next = (value as unknown[]).map((row, index): unknown => {
        const own = stored[index] as unknown
        if (!isRecord(row) || !isRecord(own)) { return row }
        const missing = rows.hiddenFields!.filter((name) => !(name in row) && name in own)
        if (missing.length === 0) { return row }
        changed = true
        return { ...Object.fromEntries(missing.map((name) => [name, own[name]])), ...row }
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
