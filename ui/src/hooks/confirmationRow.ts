/**
 * Row-aware confirmation: the `${field}` placeholders of a rest action's `confirmation`, filled at click time.
 *
 * A Table or Listy `rowActions` entry is ONE definition for every row, so its confirmation cannot be written
 * with the row's name in it. The action is fired with the row as `customPayload`; this fills the placeholders
 * of the confirmation (its words, its `...Params` values, its Alert and the `typeToConfirm.value`) from that
 * row, so the dialog says "Delete payments-api?" and asks for "payments-api" on the row that was clicked.
 *
 * A placeholder that cannot be filled in the WORDS becomes empty text (a dialog is still better than none).
 * One that cannot be filled in `typeToConfirm.value` makes the whole result `null`: the gate the author asked
 * for cannot be shown, and showing the dialog without it would quietly drop the protection.
 */
import { t } from '../i18n'
import type { RestActionConfirmation, WidgetAction } from '../types/Widget'

const PLACEHOLDER = /\$\{([^}]+)\}/g

const isScalar = (value: unknown): value is string | number | boolean => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'

/** How many items of a list the words name before counting the rest: a long list buries the Confirm. */
export const MAX_NAMED_ITEMS = 3

/** A list field the way a person says it: "a, b and c", "a, b, c and 4 more", "none" for an empty list. */
const listForPeople = (items: string[]): string => {
  if (items.length === 0) { return t('app.common.action-confirmation.no-value') }
  if (items.length === 1) { return items[0] }
  if (items.length <= MAX_NAMED_ITEMS) {
    return t('app.common.action-confirmation.list-and', { head: items.slice(0, -1).join(', '), last: items[items.length - 1] })
  }

  return t('app.common.action-confirmation.list-more', { count: items.length - MAX_NAMED_ITEMS, head: items.slice(0, MAX_NAMED_ITEMS).join(', ') })
}

const readPath = (row: unknown, path: string, plainOnly = false): string | undefined => {
  let value: unknown = row
  for (const part of path.split('.')) {
    if (typeof value === 'object' && value !== null && Object.prototype.hasOwnProperty.call(value, part)) {
      value = (value as Record<string, unknown>)[part]
    } else {
      return undefined
    }
  }

  if (!plainOnly && Array.isArray(value) && value.every(isScalar)) { return listForPeople(value.map(String)) }

  return isScalar(value) ? String(value) : undefined
}

/**
 * Fill the `${path}` placeholders of `text` from `row`; `missing` is set when one had no value. A list
 * is said the way a person would, unless `plainOnly`: then only a plain value counts (text copied to a
 * clipboard must be exact, never a sentence).
 */
export const fillRowText = (text: string, row: unknown, plainOnly = false): { missing: boolean; text: string } => {
  let missing = false
  const filled = text.replace(PLACEHOLDER, (_, path: string) => {
    const value = readPath(row, path.trim(), plainOnly)
    if (value === undefined) { missing = true }

    return value ?? ''
  })

  return { missing, text: filled }
}

/** Every string of a value filled from the row; the `changes` list is the Form's own data and is left as it is. */
const fillDeep = (value: unknown, row: unknown, key?: string): unknown => {
  if (key === 'changes') { return value }
  if (typeof value === 'string') { return fillRowText(value, row).text }
  if (Array.isArray(value)) { return value.map((item) => fillDeep(item, row)) }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, fillDeep(inner, row, name)]))
  }

  return value
}

/**
 * The confirmation with the row's values in it, or `null` when `typeToConfirm.value` could not be filled
 * (or filled to nothing). A confirmation without a placeholder comes back as the same object.
 */
export const fillConfirmationRow = (confirmation: RestActionConfirmation, row: unknown): RestActionConfirmation | null => {
  const typed = confirmation.typeToConfirm
  if (typed) {
    const { missing, text } = fillRowText(typed.value ?? '', row)
    if (missing || text.trim() === '') { return null }
  }
  if (!JSON.stringify(confirmation).includes('${')) { return confirmation }

  return fillDeep(confirmation, row) as RestActionConfirmation
}

/** The action with its confirmation filled from the row, or `null` when its typed-name gate cannot be built. */
export const withRowConfirmation = (action: WidgetAction, row: unknown): WidgetAction | null => {
  if ((action.type !== 'rest' && action.type !== 'service') || !action.confirmation) { return action }
  const confirmation = fillConfirmationRow(action.confirmation, row)

  return confirmation === null ? null : { ...action, confirmation }
}

/** Tell the person the write did not run because its typed-name gate could not be built. */
export const refuseUnbuildableGate = (notification: { error: (args: { description: string; message: string; placement: 'bottomLeft' }) => void }): undefined => {
  notification.error({ description: t('app.common.action-confirmation.type-to-confirm.unresolved'), message: t('app.common.actions.error-title'), placement: 'bottomLeft' })
}
