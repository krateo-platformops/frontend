import type { JSONSchema4 } from 'json-schema'
import { isEqual } from 'lodash'

import { maskSecretPaths, type SecretPath, secretFieldPaths } from '../../utils/secretFields'

import type { FieldPath } from './fieldDependencies'
import type { FieldLabelRegistry } from './fieldLabels'
import { labelForPath } from './fieldLabels'
import type { OptionRegistry } from './fieldOptions'
import { isRecord, labelled, pruneEmpty, text } from './reviewModel'
import { hiddenPaths } from './visibleWhen'

/**
 * What a form in a drawer has changed, as data: every value the form holds, with what it opened with
 * and what it holds now, and whether the two differ. The drawer's footer counts the changed ones, its
 * Review lists them old to new (the unchanged ones one click away), and its "Jump to" select says how
 * many each section holds. A pure function of the schema and the two value trees, so it is tested
 * without rendering (changeModel.test.ts).
 *
 * "Nothing" is the same on both sides (an empty string, list or object, `undefined`): a field the person
 * emptied and one that was never filled do not differ. A secret is never shown, only that it is set.
 */
export interface ChangeRow {
  /** what the value is now, as the Review prints it; undefined when it holds none */
  after: string | undefined
  /** what the form opened with, as the Review prints it; undefined when it held none */
  before: string | undefined
  changed: boolean
  /** the field's own title, without the sections above it */
  field: string
  /** "Resources · requests · CPU": the titles down to the value */
  label: string
  /** the value's path, to place it in a section */
  path: FieldPath
}

export interface ChangeModel {
  /** how many values differ */
  changed: number
  rows: ChangeRow[]
  /** how many values are the same on both sides */
  unchanged: number
}

export interface ChangeInput {
  fieldLabels?: FieldLabelRegistry | undefined
  hide?: readonly string[] | undefined
  initial: Record<string, unknown>
  optionLabels?: OptionRegistry | undefined
  schema?: JSONSchema4 | undefined
  secretPaths?: readonly SecretPath[] | undefined
  values: Record<string, unknown>
}

const itemsNode = (node: JSONSchema4 | undefined): JSONSchema4 | undefined =>
  (node?.items && !Array.isArray(node.items) ? node.items : undefined)

/** The keys of both sides: the schema's own order first, then what only the values carry. */
const keysOf = (node: JSONSchema4 | undefined, before: unknown, after: unknown): string[] => {
  const present = new Set([...Object.keys(isRecord(before) ? before : {}), ...Object.keys(isRecord(after) ? after : {})])
  const declared = Object.keys(node?.properties ?? {}).filter((key) => present.has(key))
  return [...declared, ...[...present].filter((key) => !declared.includes(key))]
}

export const buildChanges = ({ fieldLabels, hide = [], initial, optionLabels, schema, secretPaths = [], values }: ChangeInput): ChangeModel => {
  const secrets = [...secretFieldPaths(schema), ...secretPaths]
  const prune = (tree: Record<string, unknown>): Record<string, unknown> => {
    const { __owner, ...rest } = maskSecretPaths(tree, secrets)
    void __owner
    return (pruneEmpty(rest) as Record<string, unknown> | undefined) ?? {}
  }
  const before = prune(initial)
  const after = prune(values)
  const hiddenAt = new Set(hiddenPaths(schema, values).map((path) => path.join('.')))
  const rows: ChangeRow[] = []

  const show = (path: string[], node: JSONSchema4 | undefined, value: unknown): string | undefined => {
    if (value === undefined) { return undefined }
    if (Array.isArray(value)) { return value.map((each) => text(labelled(path, node, optionLabels, each))).join(', ') }
    return text(labelled(path, node, optionLabels, value))
  }

  const walk = (node: JSONSchema4 | undefined, was: unknown, now: unknown, path: string[], trail: string[]): void => {
    for (const key of keysOf(node, was, now)) {
      const at = [...path, key]
      if ((!path.length && hide.includes(key)) || hiddenAt.has(at.join('.'))) { continue }
      const child = node?.properties?.[key]
      const label = labelForPath(at, key, child, fieldLabels)
      const old = isRecord(was) ? was[key] : undefined
      const next = isRecord(now) ? now[key] : undefined
      const listOfRecords = [old, next].some((each) => Array.isArray(each) && each.some(isRecord))
      if ((isRecord(old) || isRecord(next)) && [old, next].every((each) => each === undefined || isRecord(each))) {
        walk(child, old, next, at, [...trail, label])
      } else if (listOfRecords) {
        const length = Math.max(Array.isArray(old) ? old.length : 0, Array.isArray(next) ? next.length : 0)
        for (let index = 0; index < length; index += 1) {
          const itemOld = Array.isArray(old) ? old[index] as unknown : undefined
          const itemNext = Array.isArray(next) ? next[index] as unknown : undefined
          const itemLabel = `${label} · ${index + 1}`
          if (isRecord(itemOld) || isRecord(itemNext)) {
            walk(itemsNode(child), itemOld, itemNext, [...at, String(index)], [...trail, itemLabel])
          } else {
            rows.push({ after: show(at, itemsNode(child), itemNext), before: show(at, itemsNode(child), itemOld), changed: !isEqual(itemOld, itemNext), field: itemLabel, label: [...trail, itemLabel].join(' · '), path: [...at, String(index)] })
          }
        }
      } else {
        rows.push({ after: show(at, child, next), before: show(at, child, old), changed: !isEqual(old, next), field: label, label: [...trail, label].join(' · '), path: at })
      }
    }
  }
  walk(schema, before, after, [], [])

  const changed = rows.filter((row) => row.changed).length
  return { changed, rows, unchanged: rows.length - changed }
}
