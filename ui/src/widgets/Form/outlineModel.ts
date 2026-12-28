import type { JSONSchema4 } from 'json-schema'

import { getCheckboxSpec } from './checkboxField'
import type { FieldPath } from './fieldDependencies'
import { fieldLabel, hasValue, startedBy } from './schemaRules'
import { formSections, GENERAL_SECTION, isFramed, isGroup, LOCATION_SECTION, locationKeys } from './sections'
import { getDefaultsFromSchema } from './utils'

/**
 * What the form's outline says about each section, as data: done, how many required fields are left,
 * or how many fields hold an error. A pure function of the schema and the values, so it is tested
 * without rendering (outlineModel.test.ts).
 */

/** A field the form owes a value for. */
export interface RequiredField {
  filled: boolean
  label: string
  path: FieldPath
  section: string
}

export interface RequiredInput {
  /** the root's properties the caller leaves out (`propertiesToHide`) */
  hide: readonly string[]
  /** the paths a `displayingDependencies` entry hides right now */
  hidden: readonly FieldPath[]
  schema: JSONSchema4 | undefined
  values: unknown
}

const valueAt = (values: unknown, path: readonly (string | number)[]): unknown =>
  path.reduce<unknown>((current, key) => (current && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined), values)

/** The section a root field belongs to: its own for an object, "Name and location", else "General". */
const sectionOf = (key: string, node: JSONSchema4, located: readonly string[]): string => {
  if (isGroup(node)) { return key }
  return located.includes(key) ? LOCATION_SECTION : GENERAL_SECTION
}

/**
 * The required fields the form owes now, each with the section it is in and whether it holds a value.
 * A field the form does not show is not owed; nor is a required field inside an optional object that
 * is still empty (JSON Schema's `required` binds only where the object exists); a required list is
 * one field, filled when it has a row; a required checkbox is filled when it is ticked.
 */
export const requiredFields = ({ hidden, hide, schema, values }: RequiredInput): RequiredField[] => {
  const root = schema?.properties
  if (!root) { return [] }
  const located = locationKeys(root, hide)
  const hiddenAt = new Set(hidden.map((path) => path.join('.')))
  // What the schema itself puts in an optional object does not start it (startedBy).
  const defaults = getDefaultsFromSchema(schema)
  const found: RequiredField[] = []

  const walk = (node: JSONSchema4, path: FieldPath, group: FieldPath | undefined, section: string | undefined) => {
    const required = new Set(Array.isArray(node.required) ? node.required : [])
    for (const [key, child] of Object.entries(node.properties ?? {})) {
      const at = [...path, key]
      if (!path.length && hide.includes(key)) { continue }
      if (hiddenAt.has(at.join('.'))) { continue }
      const own = section ?? sectionOf(key, child, located)
      if (isGroup(child)) {
        walk(child, at, required.has(key) ? group : at, own)
      } else if (required.has(key) && (!group || startedBy(valueAt(values, group), valueAt(defaults, group)))) {
        const value = valueAt(values, at)
        found.push({ filled: getCheckboxSpec(child) ? value === true : hasValue(value), label: fieldLabel(key, child), path: at, section: own })
      }
    }
  }
  walk(schema, [], undefined, undefined)
  return found
}

/** How many fields a section shows: its leaves (a list is one), not the ones a condition hides. */
export const sectionFieldCounts = ({ hidden, hide, schema }: Omit<RequiredInput, 'values'>): Map<string, number> => {
  const counts = new Map<string, number>()
  const root = schema?.properties
  if (!root) { return counts }
  const located = locationKeys(root, hide)
  const hiddenAt = new Set(hidden.map((path) => path.join('.')))
  const count = (node: JSONSchema4, path: FieldPath, section: string | undefined) => {
    for (const [key, child] of Object.entries(node.properties ?? {})) {
      const at = [...path, key]
      if ((!path.length && hide.includes(key)) || hiddenAt.has(at.join('.'))) { continue }
      const own = section ?? sectionOf(key, child, located)
      if (isGroup(child)) {
        count(child, at, own)
      } else {
        counts.set(own, (counts.get(own) ?? 0) + 1)
      }
    }
  }
  count(schema, [], undefined)
  return counts
}

/**
 * Whether a schema form is framed (sections.ts isFramed): its sections and how many fields the schema declares in all. One answer for
 * the form's frame and its header (Form.tsx) and the section menu (SchemaForm.tsx).
 */
export const isFramedSchema = (properties: Record<string, JSONSchema4>, hide: readonly string[], hiddenGroups: readonly string[]): boolean => {
  const sections = formSections(properties, hide, hiddenGroups)
  if (sections.length < 2) { return false }
  const total = [...sectionFieldCounts({ hidden: [], hide, schema: { properties, type: 'object' } }).values()].reduce((sum, count) => sum + count, 0)
  return isFramed(sections.length, total)
}

export type OutlineState = 'done' | 'errors' | 'left' | 'plain'

export interface OutlineItem {
  /** how many fields hold an error */
  errors: number
  /** how many fields the section shows */
  fields: number
  id: string
  label: string
  /** how many required fields have no value */
  left: number
  state: OutlineState
}

export interface Outline {
  items: OutlineItem[]
}

/**
 * The outline of a form's sections. A section holding an error says so first; else one with required
 * fields left says how many; else one whose required fields are all filled is done; a section with
 * nothing required just says how many fields it has.
 */
export const buildOutline = (sections: ReadonlyArray<{ id: string; label: string }>, required: readonly RequiredField[], errors: ReadonlyMap<string, number>, fields: ReadonlyMap<string, number>): Outline => {
  const items = sections.map(({ id, label }): OutlineItem => {
    const owed = required.filter((field) => field.section === id)
    const left = owed.filter((field) => !field.filled).length
    const failing = errors.get(id) ?? 0
    let state: OutlineState = 'plain'
    if (failing > 0) {
      state = 'errors'
    } else if (left > 0) {
      state = 'left'
    } else if (owed.length > 0) {
      state = 'done'
    }
    return { errors: failing, fields: fields.get(id) ?? 0, id, label, left, state }
  })
  return { items }
}
