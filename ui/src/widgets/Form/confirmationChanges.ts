import { get } from 'lodash'

import type { WidgetAction } from '../../types/Widget'
import { describeDataAddress } from '../FileInput/dataAddress'

/**
 * `confirmation.changes` on a Form's rest action: the form values the write's confirmation lists as old
 * to new. The CR names the fields (`name`, `label`); the Form, which alone knows what it opened with
 * and what is being saved, fills `from` and `to` as the person submits, and keeps only the entries
 * whose value changed. The dialog (ActionConfirmation) then draws what it is handed.
 *
 * A value is compared and shown as text (changeText). A file held as a data address is shown as its type and size, never whole.
 */
type RestAction = WidgetAction & { type: 'rest' | 'service' }

/** The words a list item or an object goes by, in the order they are looked for. */
const NAMING_KEYS = ['name', 'title', 'label', 'displayName', 'id', 'value'] as const

/** One list item as words: text and numbers as they are, an object by its name (else its JSON). */
const itemText = (item: unknown): string => {
  if (item === undefined || item === null) { return '' }
  if (typeof item === 'string') { return item.trim() }
  if (typeof item === 'number' || typeof item === 'boolean') { return String(item) }
  if (typeof item === 'object' && !Array.isArray(item)) {
    const record = item as Record<string, unknown>
    const named = (candidate: string): boolean => {
      const field = record[candidate]
      return (typeof field === 'string' && field.trim() !== '') || typeof field === 'number'
    }
    const key = NAMING_KEYS.find(named)
    if (key) { return String(record[key]).trim() }
  }
  return JSON.stringify(item)
}

/**
 * A value as the text a person reads: nothing (undefined, null, empty) is the empty string, a string is
 * trimmed, a number or boolean is its text, a list is its items in order, comma-separated (an object in a
 * list by its `name`, `title`, `label`, `displayName`, `id` or `value`), anything left
 * (an object) its JSON.
 */
export const changeText = (value: unknown): string => {
  if (value === undefined || value === null) { return '' }
  if (typeof value === 'string') { return describeDataAddress(value) ?? value.trim() }
  if (typeof value === 'number' || typeof value === 'boolean') { return String(value) }
  if (Array.isArray(value)) { return value.map(itemText).filter((text) => text !== '').join(', ') }
  return JSON.stringify(value)
}

/** A form value by its field name: the whole name as one key first (a composable Form's `token.colorPrimary`), else as a path. */
const valueOf = (values: Record<string, unknown>, name: string): unknown => (name in values ? values[name] : get(values, name))

/**
 * The action with its `confirmation.changes` resolved against `initial` and `values`. An action with no
 * `changes` is returned as it came: nothing about it is touched.
 */
export const withResolvedChanges = (action: RestAction, initial: Record<string, unknown>, values: Record<string, unknown>): RestAction => {
  const { confirmation } = action
  if (!confirmation?.changes?.length) { return action }
  const changes = confirmation.changes.flatMap((entry) => {
    const from = changeText(valueOf(initial, entry.name))
    const to = changeText(valueOf(values, entry.name))
    return from === to ? [] : [{ ...entry, from, to }]
  })
  return { ...action, confirmation: { ...confirmation, changes } }
}

/**
 * The action with the confirmation's `changes` left out: for a Form whose own Review has just listed old
 * and new for every value, so the confirmation's message and alert stand alone and nothing is said twice.
 */
export const withoutListedChanges = (action: RestAction): RestAction => {
  const { confirmation } = action
  if (!confirmation?.changes) { return action }
  const { changes: listed, ...rest } = confirmation
  void listed
  return { ...action, confirmation: rest }
}
