import type { JSONSchema4 } from 'json-schema'
import { cloneDeep, get, isPlainObject, mergeWith, pick } from 'lodash'
import { useCallback, useEffect, useRef } from 'react'

import type { ChangedRuntime } from '../../hooks/actionChangedWrite'
import { sameValue } from '../../hooks/changedWrite'
import { omitSecretPaths, type SecretPath } from '../../utils/secretFields'

import { isFreeMap, isSecretMapNode, isTypedMap } from './controlShapes'
import { isSecretNode, nodeAt } from './fieldDependencies'
import { type FieldLabelRegistry, labelForPath } from './fieldLabels'
import { hiddenPaths } from './visibleWhen'

type Values = Record<string, unknown>

/** Lists are replaced, not merged index by index: a list is one value. */
const replaceLists = (_target: unknown, source: unknown): unknown => (Array.isArray(source) ? cloneDeep(source) : undefined)

interface Args {
  /** a field was touched or a draft filled the form (useOpenedWrite's `edited`): while it is, the opened values stay what they were */
  edited: () => boolean
  /** the form's whole store, read when a save is made: what it still holds, shown or not */
  store: () => Values
  /** the top-level fields the form does not draw (`propertiesToHide`) */
  hide: readonly string[] | undefined
  /** the values the object had, as the newest answer gives them (what the form shows before any draft is laid over them) */
  initialValues: Values | undefined
  labels: FieldLabelRegistry
  schema: JSONSchema4 | undefined
  secretPaths: readonly SecretPath[]
}

/**
 * What a Form that edits an object hands its save, so the save sends only what the person changed (hooks/changedWrite.ts).
 *
 * `opened` is what the object held when the form was opened: the newest answer while the form is untouched, the one it
 * was opened with once it is edited, exactly as the write itself is (useOpenedWrite). A change somebody else made
 * to a field the person did not touch is therefore neither sent nor tested, and survives. After a save was accepted the
 * values just written are the new `opened` (a second save before the next answer arrives is not "somebody else's
 * change" to a field the person just wrote themselves); after a refusal for somebody else's change, `opened` becomes
 * the object as it is now, what the person typed stays in the form, and the next save tests against what is there.
 */
/**
 * Whether a field at `path` is one the form SHOWS: in the schema (or a row of a map the schema has), not hidden by the page, not hidden by a
 * rule, not a secret. Only for such a field is "the form holds nothing there" a removal; the form's own value cannot tell that from "not drawn".
 */
/** Nothing is held there: no value, or a group whose every field holds none. */
const isGone = (value: unknown): boolean =>
  value === undefined || (isPlainObject(value) && Object.values(value as object).every(isGone))

export const isShownField = (path: readonly string[], schema: JSONSchema4 | undefined, hide: readonly string[], store: Values, secretPaths: readonly SecretPath[]): boolean => {
  if (!schema || path.length === 0) { return false }
  if (hide.includes(path[0]) || hide.includes(path.join('.'))) { return false }
  if (hiddenPaths(schema, store).some((hidden) => hidden.length <= path.length && hidden.every((segment, index) => String(segment) === path[index]))) { return false }
  if (secretPaths.some((secret) => secret.every((segment, index) => index >= path.length || String(segment) === path[index]))) { return false }
  const node = nodeAt(schema, [...path])
  if (node) { return !isSecretNode(node) }
  for (let depth = path.length - 1; depth > 0; depth -= 1) {
    const above = nodeAt(schema, path.slice(0, depth))
    if (above && (isTypedMap(above) || isFreeMap(above))) { return !isSecretMapNode(above) }
  }
  return false
}

export const useChangedWrite = ({ edited, hide, initialValues, labels, schema, secretPaths, store }: Args) => {
  const opened = useRef<Values>(initialValues ?? {})
  const editedRef = useRef(edited)
  editedRef.current = edited
  useEffect(() => {
    if (!editedRef.current()) { opened.current = initialValues ?? {} }
  })

  // `sent`: a hidden field goes with a save but is never a change of the person's, so what was opened holds what is sent.
  const runtime = useCallback((sent: Values = {}): ChangedRuntime => ({
    isDefault: (path, value) => { const fallback: unknown = nodeAt(schema, [...path])?.default; return fallback !== undefined && sameValue(fallback, value) },
    labelOf: (path) => labelForPath(path, String(path[path.length - 1] ?? ''), nodeAt(schema, [...path]), labels),
    opened: { ...opened.current, ...pick(sent, [...(hide ?? [])]) },
    rebase: (current, at) => {
      const fresh: unknown = get(current, at)
      if (fresh && typeof fresh === 'object' && !Array.isArray(fresh)) { opened.current = mergeWith(cloneDeep(opened.current), omitSecretPaths(fresh as Values, secretPaths), replaceLists) }
    },
    removable: (path) => {
      const now = store()
      return isGone(get(now, [...path])) && isShownField(path, schema, hide ?? [], now, secretPaths)
    },
  }), [hide, labels, schema, secretPaths, store])

  /** The save was accepted: what was written is what the object holds now. */
  const accepted = useCallback((written: Values) => {
    opened.current = mergeWith(cloneDeep(opened.current), omitSecretPaths(written, secretPaths), replaceLists)
  }, [secretPaths])

  return { accepted, runtime }
}
