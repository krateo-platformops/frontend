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
import { resolveMessageKeys, resolveRowMessageKeys, t } from '../i18n'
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

/** The value at `path` of the row as it is, when it is a number: a plural must get a number, not its digits as text. */
const numberAt = (row: unknown, path: string): number | undefined => {
  let value: unknown = row
  for (const part of path.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.prototype.hasOwnProperty.call(value, part)) { return undefined }
    value = (value as Record<string, unknown>)[part]
  }

  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/**
 * The parameters of a catalog message (`fooParams` beside `fooKey`) filled from the row, so the message can be resolved at the click with
 * the row's values in it (`select`, `plural`). A parameter that is exactly one placeholder over a number stays that number. When a value is
 * not in the row the message is NOT resolved with a hole that would send a `select` to its `other` branch: its key and parameters are
 * dropped here, and the literal beside it (filled below like any other text) is what the person reads.
 */
const withRowParams = (value: unknown, row: unknown, key?: string): unknown => {
  if (key === 'changes') { return value }
  if (Array.isArray(value)) { return value.map((item) => withRowParams(item, row)) }
  if (typeof value !== 'object' || value === null) { return value }
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, withRowParams(inner, row, name)]))
  const dropped = new Set<string>()
  for (const name of Object.keys(out)) {
    if (!name.endsWith('Params')) { continue }
    const stem = name.slice(0, -'Params'.length)
    const params = out[name]
    if (typeof out[`${stem}Key`] !== 'string' || typeof params !== 'object' || params === null || Array.isArray(params)) { continue }
    let missing = false
    const filled: Record<string, unknown> = {}
    for (const [param, raw] of Object.entries(params)) {
      const whole = typeof raw === 'string' ? /^\$\{([^}]+)\}$/.exec(raw) : null
      const number = whole ? numberAt(row, whole[1].trim()) : undefined
      if (number !== undefined) {
        filled[param] = number
        continue
      }
      if (typeof raw !== 'string') {
        filled[param] = raw
        continue
      }
      const text = fillRowText(raw, row)
      if (text.missing) { missing = true }
      filled[param] = text.text
    }
    if (missing) {
      dropped.add(`${stem}Key`).add(name).add(`${stem}KeyVerify`)
    } else {
      out[name] = filled
    }
  }

  return Object.fromEntries(Object.entries(out).filter(([name]) => !dropped.has(name)))
}

/** How many objects the Alert names before it counts the rest: a long list buries the Confirm. */
export const MAX_ALERT_ITEMS = 8

type AlertItem = NonNullable<NonNullable<RestActionConfirmation['alert']>['items']>[number]

/** What a message argument may be (the schema's `tagParams`): a whole number or a text. */
const isParamValue = (value: unknown): value is number | string => typeof value === 'string' || (typeof value === 'number' && Number.isInteger(value))

/** `tagParams` as the schema has it: an object of whole numbers and texts. Anything else is no parameters, so the tag falls back to its text. */
const tagParamsOf = (value: unknown): Record<string, number | string> | undefined => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) { return undefined }
  const entries = Object.entries(value)

  return entries.every(([, param]) => isParamValue(param)) ? Object.fromEntries(entries) : undefined
}

/**
 * One entry of a row's list as an Alert line: a name, or an object with a `label` (and its `href` and `tag`, which
 * may name a catalog message by `tagKey`, with its `tagParams`, as the Alert's own `items` do). The entry comes from
 * the row at the moment of the click, after the page's message keys were resolved, so the tag is resolved here, in
 * the viewer's language, and the line carries only the words. Anything else is skipped.
 */
const alertItemOf = (entry: unknown): AlertItem | undefined => {
  if (isScalar(entry)) { return String(entry) === '' ? undefined : { label: String(entry) } }
  if (typeof entry !== 'object' || entry === null) { return undefined }
  const { href, label, tag, tagKey, tagParams } = entry as Record<string, unknown>
  if (!isScalar(label) || String(label) === '') { return undefined }
  const keyed = typeof tagKey === 'string' && tagKey !== ''
  const params = keyed ? tagParamsOf(tagParams) : undefined
  const { tag: words } = resolveMessageKeys({
    ...(isScalar(tag) && String(tag) !== '' ? { tag: String(tag) } : {}),
    ...(keyed ? { tagKey } : {}),
    ...(params ? { tagParams: params } : {}),
  }) as { tag?: string }

  return { label: String(label), ...(typeof href === 'string' && href !== '' ? { href } : {}), ...(words ? { tag: words } : {}) }
}

/** The row's list: a real list, or a JSON string holding one (a Table cell carries a list as `arrayValue` or as JSON text). */
const listOf = (value: unknown): unknown[] | undefined => {
  if (Array.isArray(value)) {
    const entries: unknown[] = value

    return entries
  }
  if (typeof value !== 'string' || !value.trim().startsWith('[')) { return undefined }
  try {
    const parsed: unknown = JSON.parse(value)

    return Array.isArray(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/**
 * The Alert's `itemsFrom`: the objects it names come from the row that was clicked. Applied AFTER the row's
 * placeholders are filled, so a name that happens to contain `${...}` is shown as it is and never read as a
 * placeholder. Without a list in the row, or when the author also wrote `items`, the Alert keeps what it had
 * (without `itemsFrom`, which is not for the dialog). A long list shows its first entries and counts the rest.
 */
const withAlertItemsFromRow = (confirmation: RestActionConfirmation, row: unknown): RestActionConfirmation => {
  const { alert } = confirmation
  if (!alert || alert.itemsFrom === undefined) { return confirmation }
  const { itemsFrom, ...rest } = alert
  const list = (typeof row === 'object' && row !== null && Object.prototype.hasOwnProperty.call(row, itemsFrom))
    ? listOf((row as Record<string, unknown>)[itemsFrom])
    : undefined
  if (!list || (alert.items?.length ?? 0) > 0) { return { ...confirmation, alert: rest } }
  const entries = list.map(alertItemOf).filter((item): item is AlertItem => item !== undefined)
  const shown = entries.slice(0, MAX_ALERT_ITEMS)
  const more = entries.length - shown.length
  const items = more > 0 ? [...shown, { label: t('app.common.action-confirmation.and-more', { count: more }) }] : shown

  return { ...confirmation, alert: { ...rest, items } }
}

/**
 * Whether the typed-name gate applies to this row: `when` leaves it out only for a KNOWN plain value that is not listed. A field that is
 * missing, empty or not plain keeps the gate, so a page that names a wrong field asks once too often and never too little.
 */
const gateApplies = (when: { field: string; values: string[] } | undefined, row: unknown): boolean => {
  if (!when) { return true }
  const value = readPath(row, when.field, true)?.trim()

  return !value || when.values.includes(value)
}

/** The confirmation as this row needs it: without the typed-name gate when its `when` does not hold. */
const withGateForRow = (confirmation: RestActionConfirmation, row: unknown): RestActionConfirmation => {
  if (!confirmation.typeToConfirm || gateApplies(confirmation.typeToConfirm.when, row)) { return confirmation }
  const { typeToConfirm: _left, ...rest } = confirmation

  return rest
}

/**
 * The confirmation with the row's values in it, or `null` when `typeToConfirm.value` could not be filled
 * (or filled to nothing). A confirmation without a placeholder comes back as the same object.
 */
export const fillConfirmationRow = (asked: RestActionConfirmation, row: unknown): RestActionConfirmation | null => {
  const confirmation = withGateForRow(asked, row)
  const typed = confirmation.typeToConfirm
  if (typed) {
    const { missing, text } = fillRowText(typed.value ?? '', row)
    if (missing || text.trim() === '') { return null }
  }
  // The messages the page held back (their parameters name row values) are resolved here, after the fill, in the language of this moment.
  const filled = JSON.stringify(confirmation).includes('${')
    ? resolveRowMessageKeys(fillDeep(withRowParams(confirmation, row), row)) as RestActionConfirmation
    : confirmation

  return withAlertItemsFromRow(filled, row)
}

/** The action with its confirmation filled from the row, or `null` when its typed-name gate cannot be built. */
export const withRowConfirmation = (action: WidgetAction, row: unknown): WidgetAction | null => {
  if ((action.type !== 'rest' && action.type !== 'service') || !action.confirmation) { return action }
  const confirmation = fillConfirmationRow(action.confirmation, row)

  return confirmation === null ? null : { ...action, confirmation }
}

/** Tell the person the write did not run because its typed-name gate could not be built. */
export const refuseUnbuildableGate = (notification: { error: (args: { description: string; message: string }) => void }): undefined => {
  notification.error({ description: t('app.common.action-confirmation.type-to-confirm.unresolved'), message: t('app.common.actions.error-title') })
}
