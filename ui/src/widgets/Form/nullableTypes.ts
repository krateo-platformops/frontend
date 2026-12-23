import type { JSONSchema4 } from 'json-schema'

import { NULLABLE_KEY } from './fieldKeys'

/**
 * A JSON Schema may write "this or null" as a type list: `type: ["object", "null"]`. Every comparison in the form reads
 * `node.type === 'object'` (a group, a section, a default, a hidden field, the control), so a node written that way was
 * no object to any of them: it fell to a text input, which printed "[object Object]" for the stored object. The list is
 * therefore read once, where the schema enters the form (`applyFieldConfig`): a list of exactly one type and `"null"`
 * becomes that type, with the internal mark NULLABLE_KEY, at every depth a schema can be nested. Nothing below reads
 * the list again, and the mark is what lets a stored `null` stay `null` while the person leaves it alone.
 *
 * A list of other types (`["string", "integer"]`) is not touched: it is a real union, and its value is shown by the
 * control for any value (a text control never receives an object, see SchemaFields' FramedControl).
 */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** The keywords that hold ONE schema, a LIST of schemas, or a MAP of name to schema. Nothing else is walked (a `default` or an `enum` is data). */
const SINGLE = ['items', 'additionalProperties', 'additionalItems', 'not', 'contains', 'if', 'then', 'else', 'propertyNames']
const LISTS = ['oneOf', 'anyOf', 'allOf', 'prefixItems']
const MAPS = ['properties', 'patternProperties', 'definitions', '$defs', 'dependentSchemas']

const nullableKind = (type: unknown): string | undefined => {
  if (!Array.isArray(type) || type.length !== 2 || !type.includes('null')) { return undefined }
  const other: unknown = type.find((entry) => entry !== 'null')
  return typeof other === 'string' ? other : undefined
}

/** Rewrites the schema in place (the caller hands it a copy): nodes of `type: [X, "null"]` become `type: X` with the mark. */
export const normalizeNullableTypes = (schema: JSONSchema4): void => {
  const walk = (node: unknown): void => {
    if (!isRecord(node)) { return }
    const kind = nullableKind(node.type)
    if (kind !== undefined) {
      node.type = kind
      node[NULLABLE_KEY] = true
    }
    for (const keyword of SINGLE) {
      const child = node[keyword]
      if (Array.isArray(child)) { child.forEach(walk) } else { walk(child) }
    }
    for (const keyword of LISTS) {
      const children = node[keyword]
      if (Array.isArray(children)) { children.forEach(walk) }
    }
    for (const keyword of MAPS) {
      const children = node[keyword]
      if (isRecord(children)) { Object.values(children).forEach(walk) }
    }
  }
  walk(schema)
}

/** Whether the node was written "this or null" (`normalizeNullableTypes`). */
export const isNullable = (node: JSONSchema4 | undefined): boolean => (node as Record<string, unknown> | undefined)?.[NULLABLE_KEY] === true
