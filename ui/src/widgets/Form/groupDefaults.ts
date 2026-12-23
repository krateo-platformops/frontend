import type { JSONSchema4 } from 'json-schema'

import type { FieldPath } from './fieldDependencies'
import { defaultAt } from './reviewModel'
import type { SchemaRoot } from './schemaRoot'
import { getDefaultsFromSchema } from './utils'

const CACHE = new WeakMap<JSONSchema4, unknown>()

/** The schema's defaults, worked out once per schema (a form asks for it once per field). */
const defaultsOf = (schema: JSONSchema4): unknown => {
  if (!CACHE.has(schema)) { CACHE.set(schema, getDefaultsFromSchema(schema)) }
  return CACHE.get(schema)
}

/** The default of the optional object at `group`, or undefined (no group, no schema, or none there; a list row has none). */
export const groupDefaultsOf = (root: SchemaRoot | null | undefined, group: FieldPath | undefined): unknown =>
  (group && root ? defaultAt(defaultsOf(root.schema), group) : undefined)
