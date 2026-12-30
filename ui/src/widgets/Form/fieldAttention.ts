import type { JSONSchema4 } from 'json-schema'

import type { FieldPath } from './fieldDependencies'
import type { FieldLabelRegistry } from './fieldLabels'
import { resolve } from './refusal'

/** A field of the form that needs the person: where it is, and the name it is shown under. */
export interface AttentionField {
  label: string
  path: FieldPath
}

/** The key a path is compared by. */
export const pathKey = (path: FieldPath): string => path.join('.')

/**
 * The fields holding an error, named as the form shows them: by the schema's title, or, in a form composed of input widgets (it has
 * no schema), by the label the widget drew (`labels`). A path neither names (a list row, a key inside an editor) is named by its
 * last word, so it is still listed.
 */
export const attentionFields = (paths: readonly FieldPath[], schema: JSONSchema4 | undefined, labels?: FieldLabelRegistry): AttentionField[] =>
  paths.map((path) => ({
    label: (schema ? resolve(schema, path)?.label : undefined) ?? labels?.labelFor(path) ?? String([...path].reverse().find((part) => typeof part === 'string') ?? path[path.length - 1] ?? ''),
    path,
  }))

/**
 * The field "Go to next" goes to: the one after the field last visited, wrapping round. When the
 * field last visited has been fixed (it is no longer listed) the one now standing where it stood is
 * next, so fixing a field and pressing the link does not skip one. Null when nothing is failing.
 */
export const nextField = (keys: readonly string[], visited: { index: number; key: string } | null): number | null => {
  if (!keys.length) { return null }
  if (!visited) { return 0 }
  const at = keys.indexOf(visited.key)
  if (at >= 0) { return (at + 1) % keys.length }
  return Math.min(visited.index, keys.length - 1)
}

/** The first `max` labels as a line ("Name, Storage size"), with "+N" for the rest. */
export const firstLabels = (fields: readonly AttentionField[], max = 3): string => {
  const shown = fields.slice(0, max).map(({ label }) => label).join(', ')
  return fields.length > max ? `${shown} +${fields.length - max}` : shown
}
