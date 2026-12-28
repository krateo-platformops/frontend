import type { Rule } from 'antd/es/form'
import type { JSONSchema4 } from 'json-schema'

import { t } from '../../i18n'

import { scalarChecks } from './schemaRules'

/** The item types a chip list holds: what a person types as one short value. */
const CHIP_TYPES = ['string', 'number', 'integer']

/**
 * A list of plain strings or numbers (`items: { type: string | number | integer }`), edited as chips.
 * An item with a closed `enum` is a multi-select, and a secret item a masked row; both are decided
 * before this is asked (SchemaFields `controlFor`).
 */
export const isChipList = (node: JSONSchema4): boolean =>
  node.type === 'array' && !!node.items && !Array.isArray(node.items)
  && typeof node.items.type === 'string' && CHIP_TYPES.includes(node.items.type) && !Array.isArray(node.items.enum)

/** Whether the items are numbers: their chips are typed as text and sent as numbers. */
export const isNumberItem = (item: JSONSchema4): boolean => item.type === 'number' || item.type === 'integer'

/** A chip's text as the value it stands for: a number when the text is one, else the text as typed. */
export const chipValue = (item: JSONSchema4, text: string): string | number => {
  if (!isNumberItem(item)) { return text }
  const number = Number(text)
  return text.trim() !== '' && Number.isFinite(number) ? number : text
}

/**
 * What is wrong with one chip: the value, then the sentence the same constraint gives a scalar field
 * of that schema ("10.12.0.0: Check the format of this value."), or undefined when it is fine. `label` is the
 * list's. A number item's text that is not a number is the one case a scalar field cannot have.
 */
export const chipProblem = (label: string, item: JSONSchema4, entry: unknown): string | undefined => {
  if (isNumberItem(item) && typeof entry !== 'number') {
    return t('app.widgets.form.chip-problem', { message: t(item.type === 'integer' ? 'app.widgets.form.chip-whole' : 'app.widgets.form.chip-number', { label }), value: String(entry) })
  }
  const failed = scalarChecks(label, item).find((check) => !check.ok(entry))
  return failed ? t('app.widgets.form.chip-problem', { message: failed.message, value: String(entry) }) : undefined
}

/**
 * The field's rule over its chips: the first bad one is named, and how many more are bad. The chips
 * themselves are marked by the same `chipProblem`; this is what blocks the submit and joins the
 * action bar's count.
 */
export const chipListRule = (label: string, item: JSONSchema4): Rule => ({
  validator: (_rule, value: unknown) => {
    const problems = (Array.isArray(value) ? value : []).map((entry) => chipProblem(label, item, entry)).filter((each): each is string => !!each)
    if (!problems.length) { return Promise.resolve() }
    const more = problems.length > 1 ? ` ${t('app.widgets.form.chip-more', { count: problems.length - 1 })}` : ''
    return Promise.reject(new Error(`${problems[0]}${more}`))
  },
})
