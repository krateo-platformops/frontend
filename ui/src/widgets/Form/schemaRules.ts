import type { Rule } from 'antd/es/form'
import type { JSONSchema4 } from 'json-schema'

import { type AppMessageKey, t } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import { REQUIRED_MESSAGE_KEY } from './fieldKeys'
import { humanizeKey } from './humanize'

/** The name a person reads for a property: its `title`, falling back to the schema key said as words (humanize.ts). */
export const fieldLabel = (key: string, node: JSONSchema4): string =>
  (typeof node.title === 'string' && node.title.trim() ? node.title : humanizeKey(key))

/**
 * What a required field says when it is left empty: its `validationMessages` entry's
 * `requiredMessage` (written on the node by fieldConfig.ts), else "<Label> is required".
 */
export const requiredMessageFor = (key: string, node: JSONSchema4): string => {
  const custom: unknown = node[REQUIRED_MESSAGE_KEY]
  return typeof custom === 'string' && custom ? custom : t('app.widgets.form.required', { label: fieldLabel(key, node) })
}

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)

/** Whether a form value holds anything the submit would send: an object of empties does not. */
export const hasValue = (value: unknown): boolean => {
  if (Array.isArray(value)) { return value.some(hasValue) }
  if (value !== null && typeof value === 'object') { return Object.values(value).some(hasValue) }
  return !isEmpty(value)
}

/**
 * `required` for a field of an OPTIONAL object. JSON Schema's `required` binds only where the
 * object exists, so the field is owed once the object holds something and not before. Without
 * this, an optional object with a required field could not be left out of a form at all.
 */
export const requiredInGroup = (message: string, group: Array<string | number>, validateTrigger?: string): Rule =>
  ({ getFieldValue }) => ({
    // `onChange` in a field that is also checked when it is left: like `required`, a change asks (rulesFor).
    ...(validateTrigger ? { validateTrigger } : {}),
    validator: (_rule, value: unknown) => (isEmpty(value) && hasValue(getFieldValue(group))
      ? Promise.reject(new Error(message))
      : Promise.resolve()),
  })

/**
 * A JSON Schema `pattern` is an unanchored ECMA regex. One the browser cannot compile (an
 * authoring mistake, or a Go-only construct) is skipped rather than blocking the form: the API
 * server still validates the value.
 */
export const compilePattern = (pattern: unknown): RegExp | undefined => {
  if (typeof pattern !== 'string') { return undefined }
  try {
    return new RegExp(pattern)
  } catch {
    return undefined
  }
}

/**
 * The common shapes a `pattern` takes, recognised by what it accepts and refuses rather than by its
 * spelling (`[-a-z0-9]` and `[a-z0-9-]` are one class): the message then says what to type.
 */
const PATTERN_SHAPES: ReadonlyArray<{ accepts: string[]; key: AppMessageKey; refuses: string[] }> = [
  // Kubernetes DNS-1123 label: a namespace, most names.
  { accepts: ['a', '1', 'my-app', 'a1-b2'], key: 'app.widgets.form.pattern.dns-label', refuses: ['-a', 'a-', 'A', 'a.b', 'a_b', 'a b'] },
  // DNS-1123 subdomain: a resource name that may hold dots.
  { accepts: ['a', 'my-app', 'my-app.example.com'], key: 'app.widgets.form.pattern.dns-subdomain', refuses: ['-a', 'a-', 'A', '.a', 'a.', 'a..b', 'a_b'] },
  { accepts: ['a', 'my-app', '-a', 'a-', '1'], key: 'app.widgets.form.pattern.lower-dashes', refuses: ['A', 'a.b', 'a_b', 'a b'] },
  { accepts: ['0', '8080'], key: 'app.widgets.form.pattern.digits', refuses: ['a', '1a', '-1', '1.5', ' 1'] },
]

/**
 * What a value that does not match `pattern` is told: what to type, in words, and never the regex
 * itself, which few people read. A shape it does not recognise says so plainly, with the node's own
 * example when it has one that matches.
 */
export const patternMessage = (pattern: RegExp, node: JSONSchema4): string => {
  const shape = PATTERN_SHAPES.find(({ accepts, refuses }) => accepts.every((sample) => pattern.test(sample)) && !refuses.some((sample) => pattern.test(sample)))
  if (shape) { return t(shape.key) }
  const examples: unknown[] = Array.isArray(node.examples) ? node.examples : []
  const example = [...examples, node.default].find((each): each is string => typeof each === 'string' && each !== '' && pattern.test(each))
  return example ? t('app.widgets.form.pattern.other-example', { example }) : t('app.widgets.form.pattern.other')
}

/** Bounds of a number node; `exclusiveMinimum`/`exclusiveMaximum` are a flag in draft-04 and a number from draft-06. */
export const numberBounds = (node: JSONSchema4): { min?: number; max?: number; exclusiveMin: boolean; exclusiveMax: boolean } => {
  const exclusiveMinimum = node.exclusiveMinimum as boolean | number | undefined
  const exclusiveMaximum = node.exclusiveMaximum as boolean | number | undefined
  return {
    exclusiveMax: typeof exclusiveMaximum === 'number' || exclusiveMaximum === true,
    exclusiveMin: typeof exclusiveMinimum === 'number' || exclusiveMinimum === true,
    max: typeof exclusiveMaximum === 'number' ? exclusiveMaximum : node.maximum,
    min: typeof exclusiveMinimum === 'number' ? exclusiveMinimum : node.minimum,
  }
}

/** A plain validator rule — the only kind antd's `Form.List` accepts, and a valid field rule too. */
interface ListRule { validator: (rule: unknown, value: unknown) => Promise<void> }

/** `minItems` / `maxItems` — shared by the plain array controls and the `Form.List` of object rows. */
export const itemCountRules = (label: string, node: JSONSchema4): ListRule[] => {
  const rules: ListRule[] = []
  if (typeof node.minItems === 'number' && node.minItems > 0) {
    const min = node.minItems
    rules.push({
      validator: (_rule, value: unknown) => (!Array.isArray(value) || value.length === 0 || value.length >= min
        ? Promise.resolve()
        : Promise.reject(new Error(t('app.widgets.form.rule.items-min', { label, min })))),
    })
  }
  if (typeof node.maxItems === 'number') {
    const max = node.maxItems
    rules.push({
      validator: (_rule, value: unknown) => (!Array.isArray(value) || value.length <= max
        ? Promise.resolve()
        : Promise.reject(new Error(t('app.widgets.form.rule.items-max', { label, max })))),
    })
  }
  return rules
}

const check = (message: string, ok: (value: unknown) => boolean): Rule => ({
  validator: (_rule, value: unknown) => (isEmpty(value) || ok(value) ? Promise.resolve() : Promise.reject(new Error(message))),
})

/** The events a field with a format check validates on (its Form.Item's `validateTrigger`). */
export const FORMAT_TRIGGERS = ['onChange', 'onBlur']

/**
 * A format check that waits for the field to be left: a half-typed value is not yet wrong. Once its
 * error shows, every change checks again, so the error goes the moment the value is right. The submit
 * checks everything, whatever the trigger.
 */
const checkOnLeave = (rule: Rule, path: FieldPath): Rule => ({ getFieldError }) => ({
  ...(rule as object),
  validateTrigger: getFieldError(path).length > 0 ? FORMAT_TRIGGERS : 'onBlur',
})

/** One constraint a scalar value must meet: what is said when it does not, and whether it does. */
export interface ScalarCheck { message: string; ok: (value: unknown) => boolean }

const ok = (message: string, test: (value: unknown) => boolean): ScalarCheck => ({ message, ok: test })

/**
 * The constraints a string or number node puts on a value — `pattern`, length, bounds, whole number — each
 * with the sentence a field shows. A scalar field's rules are these (`rulesFor`), and a chip of a list is
 * held to the same ones (chipRules.ts), so one constraint says one thing wherever it is broken.
 */
export const scalarChecks = (label: string, node: JSONSchema4): ScalarCheck[] => {
  const out: ScalarCheck[] = []
  if (node.type === 'string' || (node.type === undefined && typeof node.pattern === 'string')) {
    const pattern = compilePattern(node.pattern)
    if (pattern) {
      out.push(ok(patternMessage(pattern, node), (value) => typeof value !== 'string' || pattern.test(value)))
    }
    if (typeof node.minLength === 'number') {
      const min = node.minLength
      out.push(ok(t('app.widgets.form.rule.min-length', { label, min }), (value) => typeof value !== 'string' || value.length >= min))
    }
    if (typeof node.maxLength === 'number') {
      const max = node.maxLength
      out.push(ok(t('app.widgets.form.rule.max-length', { label, max }), (value) => typeof value !== 'string' || value.length <= max))
    }
  }

  if (node.type === 'integer' || node.type === 'number') {
    const { exclusiveMax, exclusiveMin, max, min } = numberBounds(node)
    if (typeof min === 'number') {
      out.push(exclusiveMin
        ? ok(t('app.widgets.form.rule.greater-than', { label, min }), (value) => typeof value !== 'number' || value > min)
        : ok(t('app.widgets.form.rule.at-least', { label, min }), (value) => typeof value !== 'number' || value >= min))
    }
    if (typeof max === 'number') {
      out.push(exclusiveMax
        ? ok(t('app.widgets.form.rule.less-than', { label, max }), (value) => typeof value !== 'number' || value < max)
        : ok(t('app.widgets.form.rule.at-most', { label, max }), (value) => typeof value !== 'number' || value <= max))
    }
    if (node.type === 'integer') {
      out.push(ok(t('app.widgets.form.rule.whole', { label }), (value) => typeof value !== 'number' || Number.isInteger(value)))
    }
  }
  return out
}

/** Whether a node has a format check (a pattern, a length, a bound): its field validates on leaving too. */
export const hasFormatChecks = (node: JSONSchema4): boolean => scalarChecks('', node).length > 0

/**
 * The client-side rules a schema node implies — `required` plus the constraints the API server
 * would otherwise be the first to reject (`pattern`, string length, number bounds, item counts),
 * so the error lands beside the field before the confirm step. An empty value is left to
 * `required`: an optional field the user did not fill is not a constraint violation. `leavePath`, the
 * field's absolute path, makes the format checks wait for the field to be left (`checkOnLeave`).
 */
export const rulesFor = (key: string, node: JSONSchema4, isRequired: boolean, leavePath?: FieldPath): Rule[] | undefined => {
  const label = fieldLabel(key, node)
  const rules: Rule[] = []

  if (isRequired) {
    const message = requiredMessageFor(key, node)
    // With the field's path, only a change checks it: leaving an empty field on the way through the
    // form is not a mistake yet. Said as a validator, because async-validator reads a `required` rule
    // with any other key as a type check (a string's), which a boolean or a number then fails.
    rules.push(leavePath
      ? { message, required: true, validateTrigger: 'onChange', validator: (_rule, value: unknown) => (isEmpty(value) ? Promise.reject(new Error(message)) : Promise.resolve()) }
      : { message, required: true })
  }

  // With the field's path, the format checks wait for the field to be left (checkOnLeave).
  rules.push(...scalarChecks(label, node).map((each) => (leavePath ? checkOnLeave(check(each.message, each.ok), leavePath) : check(each.message, each.ok))))

  if (node.type === 'array') {
    rules.push(...itemCountRules(label, node))
  }

  return rules.length ? rules : undefined
}
