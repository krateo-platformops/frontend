import type { JSONSchema4 } from 'json-schema'

import type { RefusalCause } from '../../hooks/refusalCauses'
import { t } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import { isObjectList } from './SchemaFields'
import { fieldLabel } from './schemaRules'
import { isGroup, locationKeys } from './sections'
import { hiddenPaths } from './visibleWhen'

/** One field of the form a refused save pointed at. */
export interface RefusedField {
  /** where the field lives in the form, as antd names it (`['ports', 0, 'port']`) */
  path: FieldPath
  /** the apiserver's path, as sent: what the Alert prints so it can be searched or reported */
  field: string
  /** "Port (Ports, row 1)" */
  label: string
  message: string
}

/** What a refused save came to: the fields it marks, and the causes no field of the form can carry. */
export interface Refusal {
  fields: RefusedField[]
  also: Array<{ field: string; message: string }>
  /**
   * The apiserver's own sentence, for a refusal no field of the form carries: the primary line, so the
   * person is told what happened before any "also". Absent when fields are marked (they say it) or when
   * the Status had none.
   */
  message?: string
}

const SEGMENT = /^([^.[\]]+)((?:\[\d+\])*)$/

/**
 * The form path of an apiserver field path: `spec.` is the form's root, `metadata.name` and
 * `metadata.namespace` are its Name and Namespace fields, `[n]` is a list row. Anything else
 * (`metadata.labels`, `status.*`, no path at all) is a path the form owns no field for.
 */
export const fieldPathOf = (field: string): FieldPath | null => {
  if (field === 'metadata.name') { return ['name'] }
  if (field === 'metadata.namespace') { return ['namespace'] }
  if (!field.startsWith('spec.')) { return null }
  const path: FieldPath = []
  for (const part of field.slice('spec.'.length).split('.')) {
    const match = SEGMENT.exec(part)
    if (!match) { return null }
    path.push(match[1])
    for (const index of match[2].matchAll(/\[(\d+)\]/g)) { path.push(Number(index[1])) }
  }
  return path
}

const capitalise = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

const QUOTED = /"((?:[^"\\]|\\.)*)"/g

/**
 * A cause's message, readable where it stands under its field: a missing value is "Required", and
 * the apiserver's `Invalid value: <value>: <detail>` and `Unsupported value: <value>: supported
 * values: "a", "b"` keep what the person can act on. Anything else is the apiserver's own text.
 */
export const readableMessage = ({ message, reason }: Pick<RefusalCause, 'message' | 'reason'>): string => {
  if (reason === 'FieldValueRequired') { return t('app.widgets.form.refusal.required') }
  if (reason === 'FieldValueInvalid') {
    const invalid = /^Invalid value: (?:"(?:[^"\\]|\\.)*"|[^:]*): ([\s\S]+)$/.exec(message)
    return invalid ? capitalise(invalid[1]) : message
  }
  if (reason === 'FieldValueNotSupported') {
    const supported = /^Unsupported value: [\s\S]*?: supported values: ([\s\S]+)$/.exec(message)
    const values = supported ? [...supported[1].matchAll(QUOTED)].map((each) => each[1]) : []
    return values.length ? t('app.widgets.form.refusal.must-be-one-of', { values: values.join(', ') }) : message
  }
  return message
}

interface Resolved { label: string; path: FieldPath }

/**
 * The field of the schema a form path ends at. A path that runs past a control (`tags[1]` of a
 * tags Select, a key inside a JSON editor) is that control's; one that ends at a section, or at a
 * list row, names no field.
 */
export const resolve = (schema: JSONSchema4, segments: FieldPath): Resolved | null => {
  let node = schema
  const path: FieldPath = []
  let list: { index: number; label: string } | undefined
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i]
    const last = i === segments.length - 1
    if (typeof segment === 'number') {
      path.push(segment)
      node = node.items as JSONSchema4
      list = { index: segment, label: list?.label ?? '' }
      if (last) { return null }
      continue
    }
    const child = node.properties?.[segment]
    if (!child) { return null }
    path.push(segment)
    node = child
    const label = fieldLabel(segment, child)
    if (isGroup(child)) {
      if (last) { return null }
      continue
    }
    if (isObjectList(child)) {
      if (last) { return { label, path } }
      if (typeof segments[i + 1] !== 'number') { return null }
      list = { index: -1, label }
      continue
    }
    return { label: list ? t('app.widgets.form.list-field-label', { label, list: list.label, row: list.index + 1 }) : label, path }
  }
  return null
}

/** The section a field is shown under in the section navigator (SchemaForm): its group, else the root's loose values. */
export const sectionOf = (path: FieldPath, groupKeys: readonly string[]): string =>
  (groupKeys.includes(String(path[0])) ? String(path[0]) : '__general__')

const startsWith = (path: FieldPath, prefix: FieldPath): boolean => prefix.every((part, index) => path[index] === part)

/**
 * Maps a refusal's causes onto the form. A cause is matched when its path is a field the form shows;
 * a field the form hides (`propertiesToHide`, `displayingDependencies`), one it does not have, and a
 * cause with no path are not, and are kept in `also` so nothing the apiserver said is dropped.
 * Fields come out in section order (the order focus and the Alert's links follow).
 */
export const interpret = (causes: RefusalCause[], schema: JSONSchema4 | undefined, hide: string[] | undefined, values: unknown, status?: string): Refusal => {
  const fields: RefusedField[] = []
  const also: Refusal['also'] = []
  const hidden = hiddenPaths(schema, values)
  for (const { field, message: raw, reason } of causes) {
    const message = readableMessage({ message: raw, reason })
    const form = field && schema ? fieldPathOf(field) : null
    const found = form && schema ? resolve(schema, form) : null
    if (!found || hide?.includes(String(found.path[0])) || hidden.some((each) => startsWith(found.path, each))) {
      also.push({ field, message: raw })
      continue
    }
    const known = fields.find((each) => each.path.join('.') === found.path.join('.'))
    if (known) {
      if (!known.message.split('; ').includes(message)) { known.message = `${known.message}; ${message}` }
      continue
    }
    fields.push({ field, label: found.label, message, path: found.path })
  }
  const keys = Object.keys(schema?.properties ?? {})
  const groups = keys.filter((key) => isGroup(schema?.properties?.[key] as JSONSchema4))
  // The form's own order: "Name and location" first, then the loose fields, then each object.
  const located = locationKeys(schema?.properties ?? {}, hide ?? [])
  const section = (path: FieldPath): number => {
    if (groups.includes(String(path[0]))) { return 1 + groups.indexOf(String(path[0])) }
    return located.includes(String(path[0])) ? -1 : 0
  }
  const rank = (path: FieldPath): number[] => [section(path), keys.indexOf(String(path[0]))]
  const ordered = fields.map((each, at) => ({ at, each })).sort((left, right) => {
    const [leftSection, leftKey] = rank(left.each.path)
    const [rightSection, rightKey] = rank(right.each.path)
    return leftSection - rightSection || leftKey - rightKey || left.at - right.at
  })
  const marked = ordered.map(({ each }) => each)
  // Nothing marked: the Status's own sentence is the primary line, and a cause it already says (the
  // apiserver builds it from them: `Event "x" is invalid: <field>: <cause>`) is not said a second time.
  if (marked.length === 0 && status) {
    return { also: also.filter(({ message }) => !status.includes(message.trim())), fields: marked, message: status }
  }
  return { also, fields: marked }
}

/** The leaf paths a `onValuesChange` payload names: an object or list is walked to the values in it. */
export const changedPaths = (changed: unknown, at: FieldPath = []): FieldPath[] => {
  if (Array.isArray(changed)) {
    return changed.flatMap((entry, index) => (entry === undefined && !(index in changed) ? [] : changedPaths(entry, [...at, index])))
  }
  if (changed && typeof changed === 'object' && !(changed instanceof Date) && !('$d' in changed)) {
    const entries = Object.entries(changed)
    return entries.length ? entries.flatMap(([key, value]) => changedPaths(value, [...at, key])) : [at]
  }
  return [at]
}

/** The refused paths still standing once `changed` was edited: a field is cleared by an edit at it, or inside it. */
export const withoutEdited = (refused: FieldPath[], changed: unknown): FieldPath[] => {
  const edits = changedPaths(changed)
  return refused.filter((path) => !edits.some((edit) => startsWith(path, edit) || startsWith(edit, path)))
}
