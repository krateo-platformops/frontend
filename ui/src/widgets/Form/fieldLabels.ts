import type { JSONSchema4 } from 'json-schema'

import { humanizeKey } from './humanize'

type NamePath = readonly (string | number)[]

/**
 * The labels a Form's composed field widgets (Radio, Input, ColorPicker ... under `items`) showed,
 * keyed by the field's form name path. A composed form has no JSON schema to take a title from, so
 * the change model and the Review would name a changed field by its raw key ("mode",
 * "token.colorPrimary"); the widget already holds the translated label it draws, and records it here.
 */
export interface FieldLabelRegistry {
  labelFor: (path: NamePath) => string | undefined
  /** record a field's label; the returned function removes it (the widget unmounted or its label changed) */
  register: (path: NamePath, label: string) => () => void
}

/**
 * `onChange` runs after every register / unregister. The registry is read during render of the bar,
 * the drawer footer and the Review, but the children register in effects, after those first
 * rendered: the Form passes a callback that bumps a version counter in state, which the models'
 * memos depend on, so they recompute once the labels are there (and again when a language change
 * re-registers a new label).
 */
export const createFieldLabelRegistry = (onChange?: () => void): FieldLabelRegistry => {
  const labels = new Map<string, string>()
  const keyOf = (path: NamePath) => JSON.stringify(path)
  return {
    labelFor: (path) => labels.get(keyOf(path)),
    register: (path, label) => {
      const key = keyOf(path)
      labels.set(key, label)
      onChange?.()
      return () => {
        // a newer registration of the same path (the label changed) is not removed by the old cleanup
        if (labels.get(key) === label) {
          labels.delete(key)
          onChange?.()
        }
      }
    },
  }
}

/**
 * The name a person reads for the value at `path`: the schema node's `title`, else the label the
 * field widget registered, else the key said as words (humanize.ts) - never the raw key.
 */
export const labelForPath = (path: NamePath, key: string, node: JSONSchema4 | undefined, registry: FieldLabelRegistry | undefined): string => {
  if (typeof node?.title === 'string' && node.title.trim()) { return node.title }
  return registry?.labelFor(path) ?? humanizeKey(key)
}
