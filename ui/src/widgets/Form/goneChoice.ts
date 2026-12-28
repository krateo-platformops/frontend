import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'

import { labelledOptionsOf } from './labelledOptions'
import { getSuggestionGroups } from './utils'

/**
 * A chosen value that its list no longer offers (a choice removed from a blueprint, an object recreated under the same name)
 * is never shown as its raw value: the label last shown stays, marked, or a neutral sentence stands for it. The value itself
 * is untouched: it is removed by the person, or refused by the check the field already has.
 */

const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === ''

export const goneText = (label?: string): string => (label ? t('app.widgets.options.gone-named', { label }) : t('app.widgets.options.gone'))

/** The values a schema's own closed list offers, or undefined when it has none (free text, suggestions). */
export const schemaChoices = (node: JSONSchema4 | undefined): readonly unknown[] | undefined => {
  if (!node || getSuggestionGroups(node)) { return undefined }
  const items = node.items && !Array.isArray(node.items) ? node.items : undefined
  return labelledOptionsOf(node)?.map((option) => option.value)
    ?? node.enum
    ?? (items ? labelledOptionsOf(items)?.map((option) => option.value) ?? items.enum : undefined)
}

/** Whether a held value is one the closed list `offered` does not hold. */
export const isGone = (offered: readonly unknown[] | undefined, value: unknown): boolean =>
  !!offered && !isEmpty(value) && !offered.some((each) => String(each) === String(value))

/**
 * A Select's `labelRender` for a closed list. `offered` is the whole list, or undefined while it is not known (loading, searched,
 * failed), when nothing can be called gone. `lastLabel` is what the field showed for a value before. `unknown` is what stands for a
 * value whose label is not known while the list is not: the field's loading text, or that the choice could not be checked. It is
 * given only where the options have labels of their own; in a plain list the value is its readable name and stays.
 */
export const choiceLabelRender = (offered: readonly unknown[] | undefined, lastLabel?: (value: unknown) => string | undefined, { named = true, unknown }: { named?: boolean; unknown?: string } = {}) =>
  (item: { label?: React.ReactNode; value?: string | number }): React.ReactNode => {
    const { label, value } = item
    // antd keeps the label of a chosen entry after its option has left the list: that, or what the Form recorded.
    const last = lastLabel?.(value) ?? (typeof label === 'string' && label !== String(value) ? label : undefined)
    // In a plain list (label = value) the value is the name, and hiding it would take information away.
    const name = last ?? (named ? undefined : String(value))
    if (offered) { return isGone(offered, value) ? goneText(name) : label }
    return label ?? name ?? unknown
  }
