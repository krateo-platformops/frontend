import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { Form as AntdForm, AutoComplete, Button, Checkbox, Collapse, Input, InputNumber, Select, Space, Switch } from 'antd'
import type { FormItemProps } from 'antd'
import type { DefaultOptionType } from 'antd/es/select'
import type { JSONSchema4 } from 'json-schema'
import { cloneElement, isValidElement, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactElement } from 'react'

import { t, useTranslation } from '../../i18n'
import { isSecretArrayNode, isSecretSchemaNode } from '../../utils/secretFields'

import { checkboxItem, getCheckboxSpec } from './checkboxField'
import { EditRequestContext, focusFirstField } from './editRequest'
import { errorsBySection, FieldErrorsContext, useAdvancedPanels, useShowFailedSection } from './failedFields'
import { layoutRows } from './fieldLayout'
import { helpAndCheck } from './fieldCheck'
import type { ListRows } from './fieldConfig'
import { collectDependencies, type FieldPath, nodeAt } from './fieldDependencies'
import { LIST_ROWS_KEY, ROW_TITLE_KEY } from './fieldKeys'
import { closedOptionRule, getFieldOptionsSpec, type OptionRegistry } from './fieldOptions'
import { fieldHeader, FieldKeysContext, type FieldPresentation, FieldPresentationContext, type Marks, OptionalFeedbackItem, ShowKeysContext, useMarks } from './fieldPresentation'
import styles from './Form.module.css'
import { FormOutline } from './FormOutline'
import { FreeObjectListInput } from './FreeObjectListInput'
import { JsonValueInput } from './JsonValueInput'
import { ObjectListRow } from './ObjectListRow'
import { OptionsInput } from './OptionsInput'
import { buildOutline, requiredFields, sectionFieldCounts } from './outlineModel'
import { presentationControlFor, selectPlaceholderFor, textInputFor } from './presentationControls'
import { type SchemaRoot, SchemaRootContext } from './schemaRoot'
import { fieldLabel, hasValue, itemCountRules, requiredInGroup, requiredMessageFor, rulesFor } from './schemaRules'
import { formSections, GENERAL_SECTION, isGroup, LOCATION_SECTION, locationKeys } from './sections'
import { FormRefsContext } from './useFieldOptions'
import { useHiddenKeys } from './useHiddenKeys'
import type { SuggestionGroup } from './utils'
import { getDefaultsFromSchema, getOptionsFromEnum, getSuggestionGroups, suggestionSearchText } from './utils'
import { hiddenPaths } from './visibleWhen'

/** A control's onChange argument as a value: an input's event carries it in `target.value`. */
const valueOf = (arg: unknown): unknown => {
  const target = (arg as { target?: { value?: unknown } } | null)?.target
  return target && 'value' in target ? target.value : arg
}

/**
 * Editor for a MAP whose values have a schema — `type: object` with `additionalProperties: {…}`
 * and no `properties`, e.g. a PieChart's `colorMap` (category → palette name).
 *
 * It was the JSON textarea, because a map has no fixed keys for a form to name. But the VALUE is
 * typed, often closed, and a textarea makes the author type `{"Healthy":"green"}` from memory of a
 * vocabulary the schema already carries. So each entry is a row — key, then the value's own
 * control (an enum becomes a Select) — the shape antd's dynamic-form rows use. The submitted value
 * is still the plain object; a row with no key is not an entry, and no entries is no value.
 */
const MapRowsInput = ({ onChange, value, valueSchema }: {
  onChange?: (next: Record<string, unknown> | undefined) => void
  value?: Record<string, unknown>
  valueSchema: JSONSchema4
}): React.ReactNode => {
  useTranslation()
  const [rows, setRows] = useState<Array<{ key: string; value: unknown }>>(() =>
    Object.entries(value ?? {}).map(([key, entry]) => ({ key, value: entry })))

  // A form reset (a fresh create) clears the value from outside; the rows follow it. Only an
  // outside change can produce this state — while any row has a key, the value this emits is set.
  useEffect(() => {
    if (value === undefined && rows.some((row) => row.key.trim())) {
      setRows([])
    }
  }, [rows, value])

  const commit = (next: Array<{ key: string; value: unknown }>) => {
    setRows(next)
    const entries = next.filter((row) => row.key.trim())
    onChange?.(entries.length ? Object.fromEntries(entries.map((row) => [row.key.trim(), row.value])) : undefined)
  }

  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  const control = controlFor(valueSchema)

  return (
    <>
      {rows.map((row, index) => (
        <Space align='baseline' className={styles.mapRow} key={index}>
          <Space.Compact className={styles.mapRowFields}>
            <Input
              aria-label={t('app.widgets.form.entry-key', { index: index + 1 })}
              onChange={(event) => commit(rows.map((each, i) => (i === index ? { ...each, key: event.target.value } : each)))}
              placeholder={t('app.widgets.form.key')}
              value={row.key}
            />
            {isValidElement(control)
              ? cloneElement(control as ReactElement<Record<string, unknown>>, {
                'aria-label': t('app.widgets.form.entry-value', { index: index + 1 }),
                onChange: (next: unknown) => commit(rows.map((each, i) => (i === index ? { ...each, value: valueOf(next) } : each))),
                value: row.value,
              })
              : null}
          </Space.Compact>
          <MinusCircleOutlined aria-label={t('app.widgets.form.remove-entry', { index: index + 1 })} onClick={() => commit(rows.filter((_, i) => i !== index))} />
        </Space>
      ))}
      <Button block icon={<PlusOutlined />} onClick={() => setRows([...rows, { key: '', value: undefined }])} type='dashed'>
        {t('app.widgets.form.add-entry')}
      </Button>
    </>
  )
}

/** A map whose values are secret strings (`additionalProperties: { type: string, format: password }`). */
const isSecretMapNode = (node: JSONSchema4): boolean =>
  node.type === 'object' && !node.properties && typeof node.additionalProperties === 'object'
  && isSecretSchemaNode(node.additionalProperties)

/**
 * Editor for a list of SECRET strings (`items: { format: password }`): one masked input per entry
 * — where a plain string list is a tags Select that would show every value as a chip.
 */
const SecretListInput = ({ onChange, value }: { onChange?: (next: string[] | undefined) => void; value?: unknown }): React.ReactNode => {
  useTranslation()
  const entries = Array.isArray(value) ? value.map((entry) => (typeof entry === 'string' ? entry : '')) : []
  const commit = (next: string[]) => { onChange?.(next.length ? next : undefined) }
  return (
    <>
      {entries.map((entry, index) => (
        <Space align='baseline' className={styles.mapRow} key={index}>
          <Input.Password
            aria-label={t('app.widgets.form.entry', { index: index + 1 })}
            autoComplete='new-password'
            onChange={(event) => { commit(entries.map((each, i) => (i === index ? event.target.value : each))) }}
            value={entry}
          />
          <MinusCircleOutlined aria-label={t('app.widgets.form.remove-entry', { index: index + 1 })} onClick={() => { commit(entries.filter((_, i) => i !== index)) }} />
        </Space>
      ))}
      <Button block icon={<PlusOutlined />} onClick={() => { onChange?.([...entries, '']) }} type='dashed'>
        {t('app.widgets.form.add-entry')}
      </Button>
    </>
  )
}

/**
 * Turns normalised suggestion groups into antd options.
 *
 * Two things the plain `{ label, value }` pair cannot carry, both of which the catalogue needs:
 *
 * - The SECOND LINE. A suggestion is only useful if the reader can tell what it is without
 *   already knowing — a metric name alone ("k8s.pod.memory.working_set") says less than the
 *   same name over its unit. So `label` is a ReactNode, name over muted description.
 * - The SEARCH TEXT. Because `label` is a node, antd's `optionFilterProp` has nothing to match
 *   on, and matching `value` alone would make the description unsearchable. `title` carries the
 *   flattened label+value+description that `filterSuggestion` matches — and, being the native
 *   `title` attribute, it doubles as the hover tooltip for an entry the row has to truncate.
 *
 * A single ungrouped bucket stays flat (no optgroup heading for a list that has only one).
 */
const suggestionOptions = (groups: SuggestionGroup[]): DefaultOptionType[] => {
  const optionFor = (entry: SuggestionGroup['entries'][number]): DefaultOptionType => ({
    label: (
      <span className={styles.optionLabel}>
        <span className={styles.optionMain}>{entry.label ?? entry.value}</span>
        {entry.description ? <span className={styles.optionDesc}>{entry.description}</span> : null}
      </span>
    ),
    title: suggestionSearchText(entry),
    value: entry.value,
  })

  if (groups.length === 1 && !groups[0].group) {
    return groups[0].entries.map(optionFor)
  }

  return groups.map((bucket) => ({
    label: bucket.group ?? 'Other',
    options: bucket.entries.map(optionFor),
  }))
}

/** Substring match over a suggestion's flattened search text (see `suggestionOptions`). */
const filterSuggestion = (input: string, option?: DefaultOptionType): boolean =>
  typeof option?.title === 'string' && option.title.includes(input.trim().toLowerCase())

/** A map with a schema for its values and no fixed keys — edited as key → value rows. */
const isTypedMap = (node: JSONSchema4): boolean => {
  const values = node.additionalProperties
  return node.type === 'object' && !node.properties && typeof values === 'object'
    && typeof values.type === 'string' && values.type !== 'object' && values.type !== 'array'
}

/**
 * A node with no `type` that still says it holds an object — `x-kubernetes-preserve-unknown-fields`
 * or `additionalProperties` alone, the way a CRD types an open `extras` map. It used to fall
 * through to the text input, so `{"tier":"gold"}` was submitted as that STRING. (A typeless
 * `x-kubernetes-int-or-string` stays a text input: its value is a scalar.)
 */
const isUntypedObject = (node: JSONSchema4): boolean =>
  node.type === undefined && (node['x-kubernetes-preserve-unknown-fields'] === true
    || node.additionalProperties === true || typeof node.additionalProperties === 'object')

/**
 * Renders an antd form control for a single schema node (the schema-driven control). `fieldPath`
 * is the field's absolute path in the form — what its `dependsOn` is resolved from.
 */
const controlFor = (node: JSONSchema4, fieldPath: FieldPath = []): React.ReactNode => {
  // A SECRET (`format: password` / `writeOnly: true`) is checked FIRST: whatever else the node
  // carries, its value is never shown in clear or offered back — no suggestions, no enum list.
  // `new-password` keeps the browser from autofilling a stored credential into a form that
  // creates one. See utils/secretFields.ts for everything else a secret field is kept out of.
  if (isSecretSchemaNode(node)) {
    return <Input.Password autoComplete='new-password' />
  }
  // …and a list or a map OF secrets, before the tags Select / JSON textarea that would show them.
  if (isSecretArrayNode(node)) {
    return <SecretListInput />
  }
  if (isSecretMapNode(node)) {
    return <MapRowsInput valueSchema={{ format: 'password', type: 'string' }} />
  }

  // Options a RESTAction returns at runtime (`autocomplete` / `dependencies`). Before the static suggestions
  // and `enum`: a node carrying both means the author added a live source to a list that used
  // to be fixed, and the live one is the one meant.
  const optionsSpec = getFieldOptionsSpec(node)
  if (optionsSpec) {
    return <OptionsInput fieldPath={fieldPath} node={node} spec={optionsSpec} />
  }

  // SUGGESTIONS BEFORE `enum`, and deliberately so: they are an OPEN catalogue, so the
  // control they produce must still accept a value that is not in the list. A node may carry
  // both `enum` and suggestions only by authoring mistake — `enum` would then silently win and
  // reject every hand-typed value, which is the exact failure suggestions exist to avoid.
  const suggestions = getSuggestionGroups(node)
  if (suggestions) {
    const options = suggestionOptions(suggestions)
    // An open string ARRAY keeps its `mode='tags'` multi-select — now seeded with the catalogue.
    // Tags mode already admits values that are not options, so free entry survives.
    if (node.type === 'array') {
      return (
        <Select
          allowClear
          filterOption={filterSuggestion}
          mode='tags'
          options={options}
          placeholder={t('app.widgets.options.select-or-type')}
          style={{ width: '100%' }}
        />
      )
    }
    // A scalar becomes an AutoComplete, NOT a Select: antd's Select commits one of its options,
    // whereas AutoComplete is a text input that happens to suggest — so the field still submits
    // whatever the user typed.
    return (
      <AutoComplete
        allowClear
        filterOption={filterSuggestion}
        options={options}
        placeholder={t('app.widgets.options.select-or-type')}
        style={{ width: '100%' }}
      />
    )
  }

  // Labelled `oneOf` options (they win over a plain `enum`) and `textareas` — opt-in presentations.
  const presented = presentationControlFor(node)
  if (presented) { return presented }

  if (Array.isArray(node.enum)) {
    // `showSearch` because an enum is not always short — a server-side filter can hand this
    // widget a list with hundreds of entries (the platform collects 174 distinct metric names),
    // and a scroll-only dropdown is unusable at that size. It stays CLOSED: search filters the
    // options, it does not admit a value outside them.
    return (
      <Select
        allowClear
        optionFilterProp='label'
        options={getOptionsFromEnum(node.enum)}
        placeholder={selectPlaceholderFor(node)}
        showSearch
        style={{ width: '100%' }}
      />
    )
  }
  if (node.type === 'boolean') { return <Switch /> }
  if (node.type === 'integer' || node.type === 'number') { return <InputNumber style={{ width: '100%' }} /> }
  // Array with a FIXED items.enum → a closed multi-select (pick N of the known options —
  // e.g. the W3-1 fleet-rollout target-clusters field); checked before the free-text
  // `tags` fallback, which is for open string arrays only.
  if (node.type === 'array' && !Array.isArray(node.items) && Array.isArray(node.items?.enum)) {
    return <Select allowClear mode='multiple' optionFilterProp='label' options={getOptionsFromEnum(node.items.enum)} placeholder={t('app.widgets.options.select')} style={{ width: '100%' }} />
  }
  if (node.type === 'array' && !Array.isArray(node.items) && node.items?.type === 'string') {
    return <Select allowClear mode='tags' placeholder={t('app.widgets.form.add-values')} style={{ width: '100%' }} />
  }
  if (isTypedMap(node)) {
    return <MapRowsInput valueSchema={node.additionalProperties as JSONSchema4} />
  }
  // A list of objects whose items declare no fields (`imagePullSecrets`, `tolerations`): rows of
  // key/value per item, with JSON one click away.
  if (node.type === 'array' && !Array.isArray(node.items) && node.items?.type === 'object' && !node.items.properties) {
    return <FreeObjectListInput label={fieldLabel(String(fieldPath[fieldPath.length - 1] ?? 'Item'), node)} />
  }
  if (node.type === 'object' || node.type === 'array' || isUntypedObject(node)) { return <JsonValueInput /> }
  return textInputFor(node)
}

/**
 * An array whose items are objects with DECLARED fields — a Table's `columns` ({title, valueKey,
 * …}), a Breadcrumb's `items` ({title, href}).
 *
 * These fell through to the JSON textarea, which in a create form reads as an empty box: nothing
 * in it says a column has a `title` and a `valueKey`, so the Table's columns had to be written
 * elsewhere. An item with no declared fields (`x-kubernetes-preserve-unknown-fields` records, a
 * chart's `data`) stays JSON — there is nothing to build a row from.
 */
export const isObjectList = (node: JSONSchema4): boolean =>
  node.type === 'array' && !!node.items && !Array.isArray(node.items)
  && node.items.type === 'object' && !!node.items.properties

/**
 * The field a list row is read by, as a dotted path in the row: the list's `objectFields`
 * `displayField`, else its first required string field, else its first string field.
 */
export const rowTitleKey = (node: JSONSchema4): string | undefined => {
  const item = node.items as JSONSchema4
  const properties = item.properties ?? {}
  const explicit = node[ROW_TITLE_KEY] as unknown
  if (typeof explicit === 'string' && nodeAt(item, explicit.split('.'))) { return explicit }
  const required = Array.isArray(item.required) ? item.required : []
  return required.find((key) => properties[key]?.type === 'string')
    ?? Object.entries(properties).find(([, child]) => child.type === 'string')?.[0]
}

/** How the rows of a list behave, as its `objectFields` entry set them (fieldConfig.ts); none by default. */
export const listRowsOf = (node: JSONSchema4): ListRows => (node[LIST_ROWS_KEY] as ListRows | undefined) ?? {}

/** Rows at mount from this many on start collapsed: the list reads as its titles. */
const COLLAPSE_FROM_ROWS = 3

/**
 * An array whose items are objects with declared fields, as antd's dynamic nested form: one
 * ObjectListRow per entry, its fields rendered from the ITEM schema by the same renderer (so a
 * row gets the required / Advanced split and its own dependsOn / visible-when scope), named
 * relative to the list. `minItems` / `maxItems` gate removing and adding rows, and are rules too.
 */
const ObjectList = ({ fieldKey, group, isRequired, listPath, name, node }: {
  fieldKey: string
  /** the enclosing optional object, whose presence decides whether a required list is owed */
  group?: FieldPath
  isRequired: boolean
  /** the list's absolute path */
  listPath: FieldPath
  /** the list's antd name (relative inside an enclosing list row) */
  name: Array<string | number>
  node: JSONSchema4
}): React.ReactNode => {
  useTranslation()
  const form = AntdForm.useFormInstance()
  const itemSchema = node.items as JSONSchema4
  const label = fieldLabel(fieldKey, node)
  const titleKey = rowTitleKey(node)
  // Rows present when the list first renders (an edit form, a draft) start collapsed when there
  // are many of them; a row the person adds opens.
  const mountedKeys = useRef<Set<number> | null>(null)
  const max = typeof node.maxItems === 'number' ? node.maxItems : Infinity
  const min = typeof node.minItems === 'number' ? node.minItems : 0
  const { fixedRows, hiddenFields = [], reorderable } = listRowsOf(node)

  return (
    <AntdForm.List
      name={name}
      // A required list keeps the rule the JSON editor had: something must be in it. A
      // form that submits without validating (the builder's create form) is unaffected.
      rules={[
        ...(isRequired
          ? [{ validator: (_rule: unknown, rows: unknown) => ((Array.isArray(rows) && rows.length) || (group && !hasValue(form.getFieldValue(group))) ? Promise.resolve() : Promise.reject(new Error(t('app.widgets.form.required', { label })))) }]
          : []),
        ...itemCountRules(label, node),
      ]}
    >
      {(fields, { add, move, remove }, { errors }) => {
        // A list whose order is the person's to set starts with every row open, so what is being
        // ordered is in view; the rest start folded from COLLAPSE_FROM_ROWS rows on.
        if (mountedKeys.current === null) {
          mountedKeys.current = new Set(fields.length >= COLLAPSE_FROM_ROWS && !reorderable ? fields.map((field) => field.key) : [])
        }
        const mounted = mountedKeys.current
        return (
          <div className={styles.listRows}>
            {fields.map((field) => (
              <ObjectListRow
                fixed={fixedRows}
                index={field.name}
                key={field.key}
                label={label}
                listPath={listPath}
                move={reorderable ? { down: () => { move(field.name, field.name + 1) }, last: field.name === fields.length - 1, up: () => { move(field.name, field.name - 1) } } : undefined}
                onRemove={() => { remove(field.name) }}
                removable={fields.length > min}
                startCollapsed={mounted.has(field.key)}
                titleKey={titleKey}
              >
                {/* eslint-disable-next-line @typescript-eslint/no-use-before-define */}
                <SchemaFields hide={hiddenFields} namePath={[field.name]} pair={false} schema={itemSchema} scopePath={[...listPath, field.name]} />
              </ObjectListRow>
            ))}
            {/* A new row starts from the item schema's defaults (a host's `path: /`), as a new form does. */}
            {fixedRows ? null : (
              <Button block disabled={fields.length >= max} icon={<PlusOutlined />} onClick={() => { add(getDefaultsFromSchema(itemSchema)) }} type='dashed'>
                {fields.length >= max ? t('app.widgets.form.at-most', { label, max }) : t('app.widgets.form.add-item', { label })}
              </Button>
            )}
            <AntdForm.ErrorList errors={errors} />
          </div>
        )
      }}
    </AntdForm.List>
  )
}

interface SchemaFieldsProps {
  /** the (sub)schema whose `properties` become form fields */
  schema: JSONSchema4
  /** the nearest enclosing OPTIONAL object: this schema's `required` binds only while it holds a value */
  group?: FieldPath
  /** top-level property names to omit (e.g. legacy CustomForm `propertiesToHide`) */
  hide?: string[]
  /** no "Advanced" fold: every field renders in place (the "Name and location" section) */
  noFold?: boolean
  /**
   * parent path — antd `Form.Item` name for nested objects (e.g. ['spec', 'size']). A NUMBER is a
   * list row's index inside a `Form.List`, which antd resolves relative to the list.
   */
  namePath?: Array<string | number>
  /** pair short sibling fields on a row (fieldLayout.ts); a list row does not */
  pair?: boolean
  /**
   * the ABSOLUTE path of the object these fields live in. It differs from `namePath` only inside a
   * list row, whose names antd resolves relative to the list; a field's `dependsOn` and watches
   * need the absolute one. Defaults to `namePath`.
   */
  scopePath?: FieldPath
}

/**
 * Renders ONE property — a nested-object group (the same header above its indented child
 * fields) or a leaf `Form.Item`. The `Form.Item` `name` / `required` rule / `valuePropName`
 * are preserved verbatim regardless of which partition (required up-front or Advanced
 * collapse) the property lands in, so submission + validation are identical to a flat render.
 */
/** The rules a field's schema implies, plus a closed option field's "must be listed". */
const fieldRules = (key: string, node: JSONSchema4, isRequired: boolean, fieldPath: FieldPath, group: FieldPath | undefined, registry?: OptionRegistry) => {
  const rules = rulesFor(key, node, isRequired && !group) ?? []
  if (isRequired && group) {
    rules.unshift(requiredInGroup(requiredMessageFor(key, node), group))
  }
  if (getFieldOptionsSpec(node)?.closed) {
    rules.push(closedOptionRule(fieldLabel(key, node), fieldPath, registry))
  }
  return rules.length ? rules : undefined
}

function renderEntry(key: string, node: JSONSchema4, hide: string[], namePath: Array<string | number>, scopePath: FieldPath, isRequired: boolean, group: FieldPath | undefined, registry: OptionRegistry | undefined, presentation: FieldPresentation, marks: Marks): React.ReactNode {
  const path = [...namePath, key]
  const scope = [...scopePath, key]

  if (isObjectList(node)) {
    return (
      <div className={styles.group} key={path.join('.')}>
        {fieldHeader(key, node, isRequired, marks)}
        <div className={styles.groupBody}>
          { }
          <ObjectList fieldKey={key} group={group} isRequired={isRequired} listPath={scope} name={path} node={node} />
        </div>
      </div>
    )
  }

  if (isGroup(node)) {
    return (
      <div className={styles.group} key={path.join('.')}>
        {fieldHeader(key, node, false)}
        <div className={styles.groupBody}>
          {/* recursion — SchemaFields partitions this nested group's own required/optional split */}
          {/* eslint-disable-next-line @typescript-eslint/no-use-before-define */}
          <SchemaFields group={isRequired ? group : scope} hide={hide} namePath={path} schema={node} scopePath={scope} />
        </div>
      </div>
    )
  }

  if (getCheckboxSpec(node)) {
    return checkboxItem(key, node, path, isRequired, group, marks)
  }

  const rules = fieldRules(key, node, isRequired, scope, group, registry)
  // The label is a stacked name + (wrapping) description meant to sit ABOVE the control. Force
  // full-width label/wrapper columns so that stays true even under a Form `layout='horizontal'`
  // (otherwise antd puts the label beside the control and a long description crowds/overlaps it).
  // A no-op for vertical/inline layouts (already stacked). #54 §0.4 / #57 #5.
  const item: FormItemProps = {
    children: controlFor(node, scope),
    className: styles.field,
    colon: false,
    hasFeedback: isRequired && node.type !== 'boolean' && presentation.hasFeedback !== 'none',
    label: fieldHeader(key, node, isRequired, marks),
    labelCol: { span: 24 },
    name: path,
    rules,
    valuePropName: node.type === 'boolean' ? 'checked' : undefined,
    wrapperCol: { span: 24 },
  }
  // `fieldHelp` under the input, and `fieldChecks` as it is typed: both opt-in (fieldCheck.tsx).
  const checked = helpAndCheck(item, node, path.join('.'), scope)
  if (checked) { return checked }
  // Feedback came with being required because, when it was added, only required fields had
  // rules. `hasFeedback: rules` gives it to an optional field with a rule of its own (a pattern,
  // a length, a bound) as well.
  if (presentation.hasFeedback === 'rules' && !isRequired && rules && node.type !== 'boolean') {
    return <OptionalFeedbackItem key={path.join('.')} watchPath={scope} {...item} />
  }
  return <AntdForm.Item key={path.join('.')} {...item} />
}

/**
 * Schema-driven fields, rendered in EXACT `values.schema.json` order (each property in
 * sequence — never reordered). Every property uses one coherent shape: the `name`+
 * `description` header (see `fieldHeader`) above its control. The control is the only thing
 * that varies by type — Input / Switch / Select / InputNumber / JSON editor — and a nested
 * object is the same header above its child fields, indented. The `Form.Item` `name` (and
 * `required`/`valuePropName`) is preserved verbatim, so submission is unchanged.
 *
 * Progressive disclosure (FRM1): the properties are PARTITIONED by `schema.required` —
 * REQUIRED ones stay up-front (as before), the NON-required ones are collected into an antd
 * `Collapse` titled "Advanced · N settings", collapsed by default. This is disclosure, NOT
 * hiding: an optional field inside the collapse is still mounted, so it validates and submits
 * its value exactly as a flat field would. `hide` still omits a property from EITHER partition,
 * order within each partition follows the existing (stringSchema-driven) property order, and a
 * form with no optional fields renders no Advanced section at all.
 *
 * NOR IS THERE ONE WHEN NOTHING IS REQUIRED. The collapse sets the optional fields apart from the
 * required ones; with no required field there is nothing to set them apart from, and the collapse
 * was the whole container. A list row you had just added ("hosts 1") opened as an empty card with
 * one closed "Advanced · 2 settings" in it, one more click per level of nesting, and a section
 * whose fields were all optional (Ingress) showed the same single closed bar. Those fields render
 * open instead.
 */
/** The root context for a schema, computed once: its dependency cycles. */
const useSchemaRoot = (schema: JSONSchema4): SchemaRoot =>
  useMemo(() => ({ cyclic: collectDependencies(schema).cyclic, schema }), [schema])

const SchemaFieldsBody = ({ group, hide = [], namePath = [], noFold, pair = true, schema, scopePath }: SchemaFieldsProps): React.ReactNode => {
  useTranslation()
  const { options: registry } = useContext(FormRefsContext)
  const presentation = useContext(FieldPresentationContext)
  const marks = useMarks()
  const scope = scopePath ?? namePath
  const hiddenNow = useHiddenKeys(schema?.properties, scope)
  const required = new Set(Array.isArray(schema?.required) ? schema.required : [])
  const [openPanels, setOpenPanels] = useAdvancedPanels(scope, required)
  if (!schema?.properties) { return null }

  // A field a `displayingDependencies` entry hides is not rendered, so it is not validated, submitted or
  // counted under "Advanced" (see visibleWhen.ts).
  const visible = Object.entries(schema.properties).filter(([key]) => !hide.includes(key) && !hiddenNow.includes(key))
  const requiredEntries = visible.filter(([key]) => required.has(key))
  const optionalEntries = visible.filter(([key]) => !required.has(key))

  const entry = ([key, node]: [string, JSONSchema4]) => renderEntry(key, node, hide, namePath, scope, required.has(key), group, registry, presentation, marks)
  // Short sibling fields share a row, and a `fieldLayout` entry overrides that (fieldLayout.ts); a
  // field alone on its row renders as it always did, with no wrapper.
  const rows = (list: Array<[string, JSONSchema4]>) => layoutRows(list, pair).map((row) => (row.length === 1
    ? entry(row[0])
    : <div className={styles.pairRow} key={row.map(([key]) => key).join('|')} style={{ '--row-cols': row.length } as React.CSSProperties}>{row.map(entry)}</div>))

  // Under `requiredMark: optional` each optional field says so where it stands, in schema order:
  // the mark sets it apart, not a collapse.
  if (requiredEntries.length === 0 || marks.optional || noFold) {
    return <>{rows(visible)}</>
  }

  return (
    <>
      {rows(requiredEntries)}
      {optionalEntries.length > 0 ? (
        <Collapse
          activeKey={openPanels}
          className={styles.advanced}
          items={[{
            children: <>{rows(optionalEntries)}</>,
            // Always mount the optional fields (they're just visually hidden while collapsed) so
            // they register with the form store and submit / validate identically to an up-front
            // field — the disclosure never drops a value, even if the collapse is never opened.
            forceRender: true,
            key: 'advanced',
            label: t('app.widgets.form.advanced', { count: optionalEntries.length }),
          }]}
          onChange={(keys) => { setOpenPanels(Array.isArray(keys) ? keys : [keys]) }}
        />
      ) : null}
    </>
  )
}

export const SchemaFields = (props: SchemaFieldsProps): React.ReactNode => {
  const inherited = useContext(SchemaRootContext)
  const root = useSchemaRoot(props.schema)
  // A top-level render with no SchemaForm around it is its own root.
  if (!inherited && !(props.namePath ?? []).length) {
    return (
      <SchemaRootContext.Provider value={root}>
        <SchemaFieldsBody {...props} />
      </SchemaRootContext.Provider>
    )
  }
  return <SchemaFieldsBody {...props} />
}

/** The section card a heading sits in: its description, if the schema gives the group one. */
const sectionDescription = (id: string, properties: Record<string, JSONSchema4>): string | undefined => {
  if (id === LOCATION_SECTION) { return t('app.widgets.form.location-hint') }
  const description = id === GENERAL_SECTION ? undefined : properties[id]?.description
  return typeof description === 'string' && description.trim() ? description : undefined
}

/**
 * The schema form's frame (mockup screen 01). Every section is a card on ONE scroll, with an outline
 * beside it as the map: each item says whether its section is done, how many required fields are
 * left, or how many fields hold an error, and a click scrolls to the section. The sections are
 * "Name and location" (the root's name and namespace), "General" (its other loose fields) and one
 * per top-level object (sections.ts); a section the schema does not give rise to is not made up.
 * Every section is mounted and visible, so every value and rule is in the form at all times.
 * A form with fewer than two sections has no frame: its fields render flat.
 *
 * "Show keys" adds the schema key, in mono, to every field's header; it is off by default.
 */
export const SchemaForm = ({ hide = [], schema }: { schema: JSONSchema4; hide?: string[] }): React.ReactNode => {
  useTranslation()
  const properties = (schema.properties ?? {}) as Record<string, JSONSchema4>
  // A section whose group a `displayingDependencies` entry hides leaves the outline with its fields.
  const hiddenGroups = useHiddenKeys(properties, [])
  const sections = formSections(properties, hide, hiddenGroups)
  const located = locationKeys(properties, hide)
  const groupKeys = sections.filter(({ id }) => id !== GENERAL_SECTION && id !== LOCATION_SECTION).map(({ id }) => id)
  const sectionOfPath = (path: FieldPath): string => {
    if (groupKeys.includes(String(path[0]))) { return String(path[0]) }
    return path.length === 1 && located.includes(String(path[0])) ? LOCATION_SECTION : GENERAL_SECTION
  }

  // Every failing field, whoever found it (the browser's rules or the cluster's refusal), counted per section.
  const failing = errorsBySection(useContext(FieldErrorsContext), groupKeys, located)
  const [chosen, setChosen] = useState<string>(sections[0]?.id ?? GENERAL_SECTION)
  useShowFailedSection(sectionOfPath, setChosen)
  // The section in view was hidden by a change elsewhere: mark the first one instead.
  const current = sections.some((section) => section.id === chosen) ? chosen : (sections[0]?.id ?? GENERAL_SECTION)
  const root = useSchemaRoot(schema)
  const rootRequired: string[] = Array.isArray(schema.required) ? schema.required : []
  const keysAllowed = useContext(FieldKeysContext)
  const [showKeys, setShowKeys] = useState(false)
  const form = AntdForm.useFormInstance()
  const watched = AntdForm.useWatch([], { form, preserve: true }) as unknown
  const uid = useId()

  const cards = useRef(new Map<string, HTMLElement>())
  // A click on the outline scrolls the section to the top; until it gets there the scroll-spy would
  // mark every section it passes, so it is held off for a moment.
  const heldUntil = useRef(0)
  const sectionIds = sections.map((section) => section.id).join('\n')
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || sections.length < 2) { return undefined }
    const inView = new Set<string>()
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        const id = (target as HTMLElement).dataset.formSection ?? ''
        if (isIntersecting) { inView.add(id) } else { inView.delete(id) }
      }
      const first = sections.find((section) => inView.has(section.id))
      if (first && Date.now() >= heldUntil.current) { setChosen(first.id) }
    }, { rootMargin: '0px 0px -55% 0px' })
    cards.current.forEach((card) => { observer.observe(card) })
    return () => { observer.disconnect() }
    // the observed cards change with the section list, not with every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionIds])

  const goTo = (id: string) => {
    const card = cards.current.get(id)
    if (!card) { return }
    setChosen(id)
    heldUntil.current = Date.now() + 800
    card.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    card.querySelector<HTMLElement>('[data-form-section-title]')?.focus({ preventScroll: true })
  }

  // "Edit" in the Review step: scroll to the section asked for and put focus on its first field.
  const { request, root: fieldsRoot } = useContext(EditRequestContext)
  const requestedNonce = request?.nonce
  useEffect(() => {
    if (!request) { return }
    const card = cards.current.get(request.section)
    if (card && sections.length > 1) {
      setChosen(request.section)
      card.scrollIntoView?.({ block: 'start' })
    }
    focusFirstField(sections.length > 1 && card ? card : fieldsRoot.current)
    // only a NEW request acts; the sections list is rebuilt on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedNonce])

  if (sections.length < 2) {
    return <SchemaFields hide={hide} schema={schema} />
  }

  const hidden = hiddenPaths(schema, watched ?? form.getFieldsValue(true))
  const outline = buildOutline(
    sections,
    requiredFields({ hidden, hide, schema, values: watched ?? form.getFieldsValue(true) }),
    failing,
    sectionFieldCounts({ hidden, hide, schema }),
  )
  const others = (keep: readonly string[]) => Object.keys(properties).filter((key) => !keep.includes(key))
  const sectionFields = (id: string): React.ReactNode => {
    if (id === LOCATION_SECTION) { return <SchemaFields hide={[...hide, ...others(located)]} noFold schema={schema} /> }
    if (id === GENERAL_SECTION) { return <SchemaFields hide={[...hide, ...groupKeys, ...located]} schema={schema} /> }
    return <SchemaFields group={rootRequired.includes(id) ? undefined : [id]} hide={hide} namePath={[id]} schema={properties[id]} />
  }

  return (
    <SchemaRootContext.Provider value={root}>
      <ShowKeysContext.Provider value={showKeys}>
        {keysAllowed
          ? (
            <div className={styles.secTools}>
              <Checkbox checked={showKeys} onChange={(event) => { setShowKeys(event.target.checked) }}>{t('app.widgets.form.show-keys')}</Checkbox>
            </div>
          )
          : null}
        <div className={styles.sectioned}>
          <FormOutline current={current} onSelect={goTo} outline={outline} />
          <div className={styles.secBody}>
            {sections.map((section, index) => {
              const description = sectionDescription(section.id, properties)
              return (
                <section
                  aria-labelledby={`${uid}-${index}`}
                  className={failing.has(section.id) ? `${styles.secCard} ${styles.secCardErring}` : styles.secCard}
                  data-form-section={section.id}
                  key={section.id}
                  ref={(element) => {
                    if (element) { cards.current.set(section.id, element) } else { cards.current.delete(section.id) }
                  }}
                >
                  <header className={styles.secHead}>
                    <h4 className={styles.secTitle} data-form-section-title id={`${uid}-${index}`} tabIndex={-1}>{section.label}</h4>
                    {description ? <p className={styles.secDesc}>{description}</p> : null}
                  </header>
                  <div className={styles.secFields}>{sectionFields(section.id)}</div>
                </section>
              )
            })}
          </div>
        </div>
      </ShowKeysContext.Provider>
    </SchemaRootContext.Provider>
  )
}

export default SchemaFields
