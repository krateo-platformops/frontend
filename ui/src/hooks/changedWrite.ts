import { get, isEqual, isPlainObject, set } from 'lodash'

import type { SecretPath } from '../utils/secretFields'
import { pathsOverlap } from '../utils/secretJq'

/**
 * A save that sends only what the person changed (a JSON patch), for a Form that edits an object.
 *
 * The values the form was OPENED with (what the person saw) are walked against the values it holds now. Each changed
 * field is one `test` of the value it had when the form opened, then one `add` of the new value: if somebody else
 * changed that same field in between, the `test` fails and nothing at all is written (a patch is atomic). A field the
 * person did not change is neither tested nor written, so a change somebody else made to it survives.
 *
 * - an object is walked into; a scalar or a LIST is compared whole (a changed list is one `test` + one `add`)
 * - a field the object did not have: `test null` (an absent path tests equal to null) + `add`. When its parent was
 *   absent too, the parent is the one added, whole: `add` under a missing parent is refused by the API server
 * - a field the person set to `null`: `test` + `remove`
 * - a field that is absent from what the form holds is left as it is unless the form shows it (below): a field the form
 *   does not show is absent too
 * - a secret field is never tested (its value is unknown here, and must not be sent twice); typed = one `add`
 * - a field the form shows (`removable`) that the object held and the form no longer holds is a removal: `test` old value + `remove`;
 *   a field the form does not show is never touched
 * - a field the object does not have, that the form shows with the schema's own default (`isDefault`), is not a change of the person's
 * - text, number and boolean compare as the text they print, and an empty text, list or object is "nothing":
 *   "5" and 5, or an untouched empty field, are no change
 */
export interface PatchOp {
  op: 'add' | 'remove' | 'test'
  path: string
  value?: unknown
}

export interface FieldChange {
  /** the path of the field in the object */
  at: string[]
  /** the same path inside the form's values (without the part that says where the form's values go in the object) */
  form: string[]
  /** the value the form was opened with (what a `test` expects); undefined = the field was not there */
  from: unknown
  /** false for a secret field: it is not tested */
  tested: boolean
  /** the person removed it (the operation is a `remove`) */
  removed?: true
}

export interface ChangedWrite {
  /** the changes, in the order they were found */
  changes: FieldChange[]
  /** only the changed values, in the shape of the object (a merge patch's shape): what the confirmation lists */
  changed: Record<string, unknown>
  /** the wire body */
  ops: PatchOp[]
}

/** One path segment as a JSON pointer token: `~` and `/` are written `~0` and `~1`. */
const token = (segment: string): string => segment.replace(/~/g, '~0').replace(/\//g, '~1')

export const pointerOf = (segments: readonly string[]): string => `/${segments.map(token).join('/')}`

/** Nothing, or only nothing inside: a group whose fields were never filled in (they hold `undefined` or ''). */
const isNothing = (value: unknown): boolean =>
  value === undefined
  || value === ''
  || (Array.isArray(value) && value.length === 0)
  || (isPlainObject(value) && Object.values(value as object).every(isNothing))

const isPrimitive = (value: unknown): value is boolean | number | string => ['boolean', 'number', 'string'].includes(typeof value)

/** Whether two values are the same as far as a person reading the form can tell. */
export const sameValue = (first: unknown, second: unknown): boolean => {
  if (isNothing(first) && isNothing(second)) { return true }
  if (isPrimitive(first) && isPrimitive(second)) { return String(first) === String(second) }
  return isEqual(first, second)
}

/** The value an absent field is tested for: JSON `null` (an absent path tests equal to it). */
const ABSENT = null

export const diffWrite = (
  opened: unknown,
  submitted: unknown,
  at: readonly string[],
  secretPaths: readonly SecretPath[] = [],
  removable: (path: readonly string[]) => boolean = () => false,
  isDefault: (path: readonly string[], value: unknown) => boolean = () => false,
): ChangedWrite => {
  const changes: FieldChange[] = []
  const ops: PatchOp[] = []
  const changed: Record<string, unknown> = {}

  const isSecret = (path: readonly string[]): boolean => secretPaths.some((secret) => pathsOverlap(path, secret))
  const record = (path: string[], from: unknown, to: unknown, remove = false) => {
    const secret = isSecret(path)
    const pointer = pointerOf([...at, ...path])
    changes.push({ at: [...at, ...path], form: path, from, ...(remove ? { removed: true as const } : {}), tested: !secret })
    if (!secret) { ops.push({ op: 'test', path: pointer, value: from === undefined ? ABSENT : from }) }
    if (remove) {
      ops.push({ op: 'remove', path: pointer })
      set(changed, [...at, ...path], null)
    } else {
      ops.push({ op: 'add', path: pointer, value: to })
      set(changed, [...at, ...path], to)
    }
  }

  const walk = (before: unknown, now: unknown, path: string[]): void => {
    if (now === undefined) {
      // gone from a field the form shows and holds no more: the person removed it (a label, a whole optional group)
      if (path.length > 0 && !isNothing(before) && !isSecret(path) && removable(path)) { record(path, before, undefined, true) }
      return
    }
    // a group the person emptied (every field in it cleared) goes whole, as a group they removed does
    if (path.length > 0 && isPlainObject(before) && isPlainObject(now) && isNothing(now) && !isNothing(before) && removable(path) && !isSecret(path)) {
      record(path, before, undefined, true)
      return
    }
    if (isPlainObject(before) && isPlainObject(now)) {
      const was = before as Record<string, unknown>
      const is = now as Record<string, unknown>
      for (const key of new Set([...Object.keys(is), ...Object.keys(was)])) {
        if (path.length === 0 && key.startsWith('__')) { continue }
        walk(was[key], is[key], [...path, key])
      }
      return
    }
    if (now === null) {
      if (before !== undefined && before !== null) { record(path, before, undefined, true) }
      return
    }
    if (sameValue(before, now)) { return }
    // a field the object does not have, that the form filled with the schema's own default: the person did not set it, and the server applies it anyway
    if (isNothing(before) && isDefault(path, now)) { return }
    // a secret that was typed: it is always an `add`, whatever the object held
    record(path, before, now)
  }

  walk(opened, submitted, [])
  return { changed, changes, ops }
}

/** The value the object has at a change's path now. */
export const currentAt = (current: unknown, change: FieldChange): unknown => get(current, change.at)

/** The changes whose tested value is no longer what the object holds: somebody else changed that field. */
export const conflictsWith = (changes: readonly FieldChange[], current: unknown): FieldChange[] =>
  changes.filter((change) => change.tested && !sameValue(change.from, currentAt(current, change)))
