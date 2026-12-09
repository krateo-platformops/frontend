import { Form as AntdForm, ConfigProvider, Tag } from 'antd'
import type { FormItemProps, FormProps } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { createContext, useContext, useMemo } from 'react'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import { HELP_KEY } from './fieldKeys'
import styles from './Form.module.css'
import { FramedContext } from './frameContexts'
import { HighlightContext, highlightText } from './highlight'
import { keyRepeatsTitle } from './keyRepeatsTitle'
import { defaultAt, isDefaultAt, labelled, text } from './reviewModel'
import { SchemaRootContext } from './schemaRoot'
import { fieldLabel, hasValue } from './schemaRules'
import { FormRefsContext } from './useFieldOptions'
import { getDefaultsFromSchema } from './utils'

/**
 * How a schema form marks and reports its fields, from `widgetData`. Every member is an opt-in:
 * absent, the form renders exactly as before the option existed (Form.unchanged.test.tsx).
 *
 * - `requiredMark: optional` — antd Form's `requiredMark="optional"`: a required field carries no
 *   mark and every other field reads "(optional)". The optional fields render in place, in schema
 *   order, rather than in the "Advanced" collapse: the mark is what sets them apart, so a form uses
 *   one or the other.
 * - `requiredMark: hidden` — antd Form's `requiredMark={false}`: no field carries a mark, required
 *   or not. The fields keep the default layout (optional ones in "Advanced").
 * - `hasFeedback: rules` — the feedback icons antd's `hasFeedback` draws, on every field with a
 *   validation rule, where by default only required fields have them. An optional field that is
 *   still empty shows no success icon: nothing was checked.
 * - `hasFeedback: none` — no feedback icons on any field, a required one or one with a
 *   `fieldChecks` entry included. The validation messages under the fields are unchanged.
 */
export interface FieldPresentation {
  requiredMark?: 'optional' | 'hidden'
  hasFeedback?: 'rules' | 'none'
}

export const FieldPresentationContext = createContext<FieldPresentation>({})

/** antd's `requiredMark` render for a schema form: the label as it is (see `antdRequiredMark`). */
const identityMark = (label: React.ReactNode): React.ReactNode => label

/**
 * The antd Form `requiredMark` for the form's `requiredMark` option. Absent: antd's default.
 * `hidden`: `false`, no marks at all. `optional` on a SCHEMA form: a render returning the label as
 * it is — the field header already carries "(optional)" beside the name (`requiredMarkFor`), where
 * antd's own would follow the whole label, under the description; being a render, it still tells
 * antd the form marks optional fields, so no required asterisk is drawn. `optional` on a composable
 * Form: antd's own, since its children are plain Form.Items.
 */
export const antdRequiredMark = (mark: FieldPresentation['requiredMark'], schemaForm: boolean): FormProps['requiredMark'] => {
  if (mark === 'hidden') { return false }
  if (mark === 'optional') { return schemaForm ? identityMark : 'optional' }
  return undefined
}

/**
 * How a field's header marks it: the form's `requiredMark` and the "(optional)" text in the
 * locale antd's own mark uses.
 */
export interface Marks {
  hidden: boolean
  optional: boolean
  optionalText: string
}

export const useMarks = (): Marks => {
  const { requiredMark } = useContext(FieldPresentationContext)
  const { locale } = useContext(ConfigProvider.ConfigContext)
  return { hidden: requiredMark === 'hidden', optional: requiredMark === 'optional', optionalText: locale?.Form?.optional ?? '(optional)' }
}

/**
 * The mark after a field's name. By default a required field gets ` *` and an optional one
 * nothing; under `requiredMark: optional` it is the other way round, in antd's "(optional)". The
 * schema form draws its marks itself, beside the name and above the description, where antd would
 * append its own after the whole label (see `identityMark` in Form.tsx). A group's header passes
 * no `marks`, and has none.
 */
export const requiredMarkFor = (isRequired: boolean, marks: Marks | undefined): React.ReactNode => {
  if (!marks || marks.hidden) { return null }
  if (marks.optional) {
    return isRequired ? null : <span className={styles.optionalMark}>{marks.optionalText}</span>
  }
  return isRequired ? <span className={styles.req}> *</span> : null
}

/**
 * A key the portal adds to a form itself, named with double underscores on both sides
 * (`__composition_name__`, `__composition_namespace__`, `__secret_name__`, `__agent_name__`, ...).
 * It is not a key a chart author wrote or one `values.yaml` has, so the header shows no key for it.
 */
const PORTAL_KEY = /^__.+__$/

/**
 * Whether a field's header shows its schema key, with "Show keys" on: when the label is said from the
 * key (no `title`) the key is the field's name and is shown; when an author's title only spells the
 * key ("Instance name" over `instanceName`, see `keyRepeatsTitle`) it would repeat it, so not; and
 * never for a key the portal adds itself (`PORTAL_KEY`).
 */
const showsKey = (key: string, label: string, authored: boolean): boolean => !(authored && keyRepeatsTitle(key, label)) && !PORTAL_KEY.test(key)

/**
 * One COHERENT header for every property — the property's human `title` (the label the blueprint
 * author wrote in values.schema.json) falling back to the schema `key`, plus its `description`
 * (muted, if present). Used identically for scalars, toggles, maps and nested-object groups so the
 * whole form reads as one system. Preferring `title` means a novice sees "Availability zones", not
 * the raw key `azs`; the key follows in small mono ("Availability zones azs"), so the name a chart
 * author and values.yaml use stays findable. A key the portal adds itself (`__composition_name__`)
 * is not such a name, and is not shown.
 */
/**
 * Whether a field's header may show its schema key. True by default; false for an ANONYMOUS visitor
 * (a public page, see Form.tsx): the key is the name a chart author and `values.yaml` use, which a
 * person who is not signed in has no use for, and beside a title it reads as a stray word
 * ("What would you like to use it for? useCase").
 */
export const FieldKeysContext = createContext(true)

/**
 * Whether the schema key is shown in every field's header: the "Show keys" checkbox of a framed form
 * (SchemaForm). Off by default, and off where there is no checkbox: a flat form shows no keys.
 */
export const ShowKeysContext = createContext(false)

/** Where a field stands against its default, for the mark in its header (`DefaultMark`). */
export interface DefaultMarkProps {
  /** say "default" beside the label while the value is the default; false where the input says it itself */
  atDefault: boolean
  /** the field's absolute path */
  scope: FieldPath
}

/**
 * A field with a default says where it stands, in the frame: "Changed · default On" once the person
 * has set a different value, and (for a control that has no room for it inside) "default" while it
 * holds the default. "Default" is the Review's notion (reviewModel.ts), so the two agree. A field
 * with no default says nothing: there is nothing to differ from.
 */
const DefaultMark = ({ atDefault, node, scope }: DefaultMarkProps & { node: JSONSchema4 }): React.ReactNode => {
  useTranslation()
  const framed = useContext(FramedContext)
  const root = useContext(SchemaRootContext)
  const { options: registry } = useContext(FormRefsContext)
  const form = AntdForm.useFormInstance()
  const value = AntdForm.useWatch(scope, { form, preserve: true }) as unknown
  const defaults = useMemo(() => (root ? getDefaultsFromSchema(root.schema) : {}), [root])
  const fallback = defaultAt(defaults, scope)
  if (!framed || fallback === undefined || !hasValue(value)) { return null }
  if (isDefaultAt(defaults, scope, value)) {
    return atDefault ? <span className={styles.defaultMark}>{t('app.widgets.form.review-default')}</span> : null
  }
  const at = scope.map(String)
  const shown = Array.isArray(fallback) ? fallback.map((each) => text(labelled(at, node, registry, each))).join(', ') : text(labelled(at, node, registry, fallback))
  return <Tag className={styles.changedTag}>{t('app.widgets.form.changed-default', { value: shown })}</Tag>
}

const FieldHeader = ({ defaultMark, isRequired, marks, node, schemaKey: key }: { schemaKey: string; node: JSONSchema4; isRequired: boolean; marks?: Marks; defaultMark?: DefaultMarkProps }): React.ReactNode => {
  const keysAllowed = useContext(FieldKeysContext)
  const keysOn = useContext(ShowKeysContext)
  const term = useContext(HighlightContext)
  const description = typeof node.description === 'string' ? node.description : ''
  const label = fieldLabel(key, node)
  const authored = typeof node.title === 'string' && node.title.trim() !== ''
  return (
    <span className={defaultMark ? `${styles.fieldLabel} ${styles.fieldLabelMarked}` : styles.fieldLabel}>
      <span className={styles.fieldName}>
        {highlightText(label, term)}
        {requiredMarkFor(isRequired, marks)}
        {/* The key beside a title that says something else (UX review round 3), see `showsKey`.
            aria-hidden, so the accessible name stays the title. */}
        {keysAllowed && keysOn && showsKey(key, label, authored) ? <span aria-hidden='true' className={styles.fieldKey}>{key}</span> : null}
      </span>
      {defaultMark ? <DefaultMark {...defaultMark} node={node} /> : null}
      {description ? <span className={styles.fieldDesc}>{highlightText(description, term)}</span> : null}
    </span>
  )
}

export const fieldHeader = (key: string, node: JSONSchema4, isRequired: boolean, marks?: Marks, defaultMark?: DefaultMarkProps): React.ReactNode =>
  <FieldHeader defaultMark={defaultMark} isRequired={isRequired} marks={marks} node={node} schemaKey={key} />

/**
 * A field's `fieldHelp` (written on its node by fieldConfig.ts) as the Form.Item `extra` under its
 * input, or undefined when the CR gives none — and then the Form.Item has no `extra` at all.
 */
export const fieldHelpOf = (node: JSONSchema4): React.ReactNode => {
  const help: unknown = node[HELP_KEY]
  return typeof help === 'string' && help ? <span className={styles.fieldHelp}>{help}</span> : undefined
}

/**
 * An optional field's Form.Item under `hasFeedback: rules`. Its rules pass on an empty value, and
 * antd would then show the success icon in an empty box, so the icon waits for a value. The
 * feedback itself stays on, so the control keeps one structure as the value comes and goes (an
 * Input that gains or loses its suffix is remounted, and loses focus).
 */
export const OptionalFeedbackItem = ({ watchPath, ...props }: FormItemProps & { watchPath: FieldPath }): React.ReactNode => {
  const form = AntdForm.useFormInstance()
  const filled = hasValue(AntdForm.useWatch(watchPath, form))
  const hasFeedback = useMemo(() => ({ icons: () => (filled ? {} : { success: false as const }) }), [filled])
  return <AntdForm.Item {...props} hasFeedback={hasFeedback} />
}
