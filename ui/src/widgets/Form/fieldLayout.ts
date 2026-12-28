import type { JSONSchema4 } from 'json-schema'

import { getCheckboxSpec } from './checkboxField'
import { HELP_KEY, LAYOUT_KEY } from './fieldKeys'
import { textareaOf } from './presentationControls'
import { fieldLabel } from './schemaRules'
import { isGroup } from './sections'

/**
 * Which fields of a form share a row. Short sibling fields are paired automatically, by the SHAPE of
 * their schema and never by their names; a Form CR's `fieldLayout` overrides that for the fields it
 * names:
 *
 * ```yaml
 * fieldLayout:
 *   - { fields: [cpu, memory] }   # these side by side (two or three)
 *   - { fields: [description] }   # this one alone, full width
 * ```
 *
 * Each entry is one row, its `fields` dotted paths like every other field list (fieldConfig.ts). A
 * forced row sits where its first field stands in the schema, and pulls its other fields to it.
 * A field is in one row: the first entry naming it wins. The fields of a row must share a parent
 * and the same required / optional part of it; any that do not are left to the automatic pairing.
 * The rest of the form pairs as it would with no `fieldLayout`.
 */

/** A description longer than this makes a field long: it would wrap over many lines in half a row. */
export const SHORT_DESCRIPTION = 64
/** A title longer than this does not fit above half a row. */
export const SHORT_LABEL = 32
/** A closed list with more options than this is no short choice. */
export const SHORT_OPTIONS = 8
/** The most fields a forced row holds. */
export const MAX_ROW = 3

const plainText = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const optionCount = (node: JSONSchema4): number | undefined => {
  if (Array.isArray(node.enum)) { return node.enum.length }
  if (Array.isArray(node.oneOf)) { return node.oneOf.length }
  return undefined
}

/**
 * Whether a field is short enough to share a row: a one-line control (a string, a number, a boolean
 * or a closed list of few options, not a text area, a list, a map or an object) with a brief title,
 * description and help. Decided from the schema node alone.
 */
export const isShortField = (key: string, node: JSONSchema4): boolean => {
  if (isGroup(node) || getCheckboxSpec(node) || textareaOf(node)) { return false }
  const typed = node.type === 'string' || node.type === 'number' || node.type === 'integer' || node.type === 'boolean'
  if (!typed && !(node.type === undefined && Array.isArray(node.enum))) { return false }
  const options = optionCount(node)
  if (options !== undefined && options > SHORT_OPTIONS) { return false }
  if (typeof node.maxLength === 'number' && node.maxLength > 200) { return false }
  const description = plainText(node.description)
  if (description.length > SHORT_DESCRIPTION || description.includes('\n')) { return false }
  return fieldLabel(key, node).length <= SHORT_LABEL && plainText(node[HELP_KEY]).length <= SHORT_DESCRIPTION
}

const forcedRow = (node: JSONSchema4): number | undefined => {
  const row: unknown = node[LAYOUT_KEY]
  return typeof row === 'number' ? row : undefined
}

/**
 * The rows of a list of fields, in order: each an array of one (full width) or more (side by side)
 * `[key, node]` entries. `entries` are the fields of one parent that are shown.
 */
export const layoutRows = <T extends [string, JSONSchema4]>(entries: readonly T[], pairing = true): T[][] => {
  const forced = new Map<number, T[]>()
  for (const entry of entries) {
    const row = forcedRow(entry[1])
    if (row !== undefined && !isGroup(entry[1])) { forced.set(row, [...(forced.get(row) ?? []), entry]) }
  }

  const rows: T[][] = []
  let open: T | undefined
  const closeOpen = () => {
    if (open) {
      rows.push([open])
      open = undefined
    }
  }
  const placed = new Set<number>()
  for (const entry of entries) {
    const row = forcedRow(entry[1])
    const members = row !== undefined ? forced.get(row) : undefined
    if (members) {
      // The row stands where its first field does; its other fields are already in it.
      if (!placed.has(row as number)) {
        closeOpen()
        placed.add(row as number)
        rows.push(members.slice(0, MAX_ROW))
        // Past the cap a field is a row of its own, in the order it stands.
        members.slice(MAX_ROW).forEach((rest) => rows.push([rest]))
      }
    } else if (pairing && isShortField(entry[0], entry[1])) {
      if (open) {
        rows.push([open, entry])
        open = undefined
      } else {
        open = entry
      }
    } else {
      closeOpen()
      rows.push([entry])
    }
  }
  closeOpen()
  return rows
}

/** The key of the field drawn right before `key` in reading order across `rows`, unless `away` hides it; undefined for the first. */
export const drawnBefore = (rows: ReadonlyArray<ReadonlyArray<readonly [string, ...unknown[]]>>, key: string, away?: ReadonlySet<string>): string | undefined => {
  const order = rows.flat().map(([each]) => each)
  const previous = order[order.indexOf(key) - 1]
  return previous !== undefined && !away?.has(previous) ? previous : undefined
}
