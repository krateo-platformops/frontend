import { PlusOutlined } from '@ant-design/icons'
import { Form as AntdForm, AutoComplete, Button, Collapse, Input, InputNumber, Select, Switch } from 'antd'
import type { FormItemProps } from 'antd'
import type { FormListProps } from 'antd/es/form'
import type { DefaultOptionType } from 'antd/es/select'
import type { JSONSchema4 } from 'json-schema'
import { cloneElement, isValidElement, useContext, useMemo, useRef } from 'react'

import { t, useTranslation } from '../../i18n'
import { isSecretArrayNode, isSecretSchemaNode } from '../../utils/secretFields'

import { checkboxItem, getCheckboxSpec } from './checkboxField'
import { ChipListInput } from './ChipListInput'
import { chipListRule } from './chipRules'
import { cardsOf, RadioCardsInput, SegmentedInput, segmentsOf, StateSwitch } from './choiceControls'
import { isFreeMap, isSecretMapNode, isTypedMap, isUntypedObject, usesChips, usesYaml } from './controlShapes'
import { CHOSEN_LABEL_PROP, describedOptions, enumOptions, filterDescribed } from './describedOptions'
import { useAdvancedPanels } from './failedFields'
import { helpAndCheck } from './fieldCheck'
import type { ListRows } from './fieldConfig'
import { collectDependencies, type FieldPath, nodeAt } from './fieldDependencies'
import { inputOf, passwordInputOfNode } from './fieldInputs'
import { CHECK_KEY, HELP_KEY, LIST_ROWS_KEY, ROW_TITLE_KEY, TEXTAREA_KEY, VISIBLE_WHEN_KEY } from './fieldKeys'
import { drawnBefore, isShortField, layoutRows } from './fieldLayout'
import { closedOptionRule, getFieldOptionsSpec, type OptionRegistry } from './fieldOptions'
import { fieldHeader, type FieldPresentation, FieldPresentationContext, type Marks, OptionalFeedbackItem, useMarks } from './fieldPresentation'
import styles from './Form.module.css'
import { FramedContext } from './frameContexts'
import { FreeObjectListInput } from './FreeObjectListInput'
import { groupDefaultsOf } from './groupDefaults'
import { JsonValueInput } from './JsonValueInput'
import { labelledOptionsOf } from './labelledOptions'
import { MapRowsInput } from './MapRowsInput'
import { type GridColumn, ObjectGrid } from './ObjectGrid'
import { ObjectListRow } from './ObjectListRow'
import { OptionalFold, RequiredIfUsedTag } from './OptionalFold'
import { OptionsInput } from './OptionsInput'
import { presentationControlFor, selectPlaceholderFor, textareaOf, textInputFor } from './presentationControls'
import { revealNote } from './revealNote'
import { isDefaultAt } from './reviewModel'
import { type SchemaRoot, SchemaRootContext } from './schemaRoot'
import { fieldLabel, hasValue, itemCountRules, requiredInGroup, requiredMessageFor, rulesFor, startedBy } from './schemaRules'
import { SecretListInput } from './SecretListInput'
import { SecretPasswordItem } from './SecretPasswordItem'
import { hasConditionalRequired, isGroup } from './sections'
import { FormRefsContext } from './useFieldOptions'
import { useHiddenKeys } from './useHiddenKeys'
import type { SuggestionGroup } from './utils'
import { getDefaultsFromSchema, getOptionsFromEnum, getSuggestionGroups, suggestionSearchText } from './utils'
import { yamlRule } from './YamlValueInput'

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

/** What the frame changes about a control: a short choice is segments, and an optional one can be cleared. */
interface ControlOptions { allowClear?: boolean; framed?: boolean }

/** The name a map's entries are counted and added by: its field's label. */
const labelOfPath = (fieldPath: FieldPath, node: JSONSchema4): string => fieldLabel(String(fieldPath[fieldPath.length - 1] ?? 'Entry'), node)

const controlFor = (node: JSONSchema4, fieldPath: FieldPath = [], options: ControlOptions = {}): React.ReactNode => {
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
    return <MapRowsInput fieldPath={fieldPath} label={labelOfPath(fieldPath, node)} noYaml valueControl={<Input.Password autoComplete='new-password' />} />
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

  // A short closed choice is segments, in the frame: all its values in view, one click to pick one.
  const segments = options.framed ? segmentsOf(node) : undefined
  if (segments) { return <SegmentedInput allowClear={options.allowClear} choices={segments} label={labelOfPath(fieldPath, node)} /> }

  // Options that each say what they mean are cards, framed or not: every option carrying its own description is the author's
  // explicit signal, and what a choice means does not depend on how many sections the form has (segments, which any short
  // enum would trigger, stay in the frame).
  const cards = cardsOf(node)
  if (cards) { return <RadioCardsInput allowClear={options.allowClear} label={labelOfPath(fieldPath, node)} options={cards} /> }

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
        // A closed list with nothing in it has nothing to open: it is greyed, and the field's help says why.
        disabled={node.enum.length === 0}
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
    return <Select allowClear filterOption={filterDescribed} mode='multiple' optionLabelProp={CHOSEN_LABEL_PROP} options={labelledOptionsOf(node.items) ? describedOptions(labelledOptionsOf(node.items) ?? []) : enumOptions(node.items.enum)} placeholder={t('app.widgets.options.select')} style={{ width: '100%' }} />
  }
  // Plain strings or numbers: chips, each checked against the item schema (ChipListInput.tsx).
  if (usesChips(node)) {
    return <ChipListInput item={node.items as JSONSchema4} label={labelOfPath(fieldPath, node)} placeholder={inputOf(node).placeholder} />
  }
  if (isTypedMap(node)) {
    return <MapRowsInput fieldPath={fieldPath} label={labelOfPath(fieldPath, node)} valueControl={controlFor(node.additionalProperties as JSONSchema4) as React.ReactElement} />
  }
  // A map with no schema for its values (`additionalProperties: true`, or a CRD's open object): key and
  // value rows too, its values read as the number or boolean they are written as, and YAML for the rest.
  if (isFreeMap(node)) {
    return <MapRowsInput fieldPath={fieldPath} label={labelOfPath(fieldPath, node)} untyped valueControl={<Input />} />
  }
  // A list of objects whose items declare no fields (`imagePullSecrets`, `tolerations`): rows of
  // key/value per item, with JSON one click away.
  if (node.type === 'array' && !Array.isArray(node.items) && node.items?.type === 'object' && !node.items.properties) {
    return <FreeObjectListInput fieldPath={fieldPath} label={fieldLabel(String(fieldPath[fieldPath.length - 1] ?? 'Item'), node)} />
  }
  if (node.type === 'object' || node.type === 'array' || isUntypedObject(node)) { return <JsonValueInput /> }
  return textInputFor(node)
}

/** What an empty field says in the frame: its schema default, else (optional) "Optional". */
const framePlaceholder = (node: JSONSchema4, isRequired: boolean): string | undefined => {
  const { default: fallback } = node
  if ((typeof fallback === 'string' && fallback.trim()) || typeof fallback === 'number') { return String(fallback) }
  return isRequired ? undefined : t('app.widgets.form.optional-placeholder')
}

/**
 * Whether a field's "default" mark sits inside its input: a plain text or number input has room for
 * it. Any other control (a select, a switch, tags) has its mark beside the label (fieldPresentation.tsx).
 */
const defaultSitsInInput = (node: JSONSchema4): boolean => {
  const control = controlFor(node)
  return node.default !== undefined && isValidElement(control) && (control.type === Input || control.type === InputNumber)
}

/**
 * A text, number or text-area control in the frame: an empty one shows its default (or "Optional") as
 * a placeholder, and a number with a `minimum` says "min N" inside. An author's own placeholder
 * (`fieldInputs`) is never replaced. Outside the frame it is the control as it was.
 * It is the Form.Item's child, so what the Form.Item injects (value, onChange, id) is passed on.
 */
const FramedControl = ({ control, isRequired, node, scope, ...injected }: { control: React.ReactElement<Record<string, unknown>>; isRequired: boolean; node: JSONSchema4; scope: FieldPath; value?: unknown }): React.ReactNode => {
  const framed = useContext(FramedContext)
  const root = useContext(SchemaRootContext)
  const { type } = control
  const isText = type === Input || type === Input.TextArea
  // A text, number or switch control is never handed an object or a list (a value of a type the schema did not name, a union read
  // as a string): it would print "[object Object]", and typing in it would replace the stored value with that text. The JSON editor holds it as it is.
  if (typeof injected.value === 'object' && injected.value !== null && (isText || type === InputNumber || type === Switch)) { return <JsonValueInput {...injected} /> }
  // A boolean in the frame is a switch that says its state in words, on a row of its own (the item's class).
  if (framed && type === Switch) { return <StateSwitch {...(control.props)} {...(injected as object)} /> }
  if (!framed || !(isText || type === InputNumber)) { return cloneElement(control, injected) }
  const extra: Record<string, unknown> = {}
  if (control.props.placeholder === undefined) { extra.placeholder = framePlaceholder(node, isRequired) }
  const hint = type === InputNumber && typeof node.minimum === 'number' && !node.exclusiveMinimum && control.props.suffix === undefined
    ? <span className={styles.numberHint}>{t('app.widgets.form.min', { min: node.minimum })}</span>
    : undefined
  // A field with a default says "default" inside its input while it holds it (the Review's mark). The
  // suffix is there whether or not it says anything, so the input keeps one structure as the value
  // changes: an Input that gains or loses a suffix is remounted, and loses focus.
  if (defaultSitsInInput(node) && control.props.suffix === undefined && root) {
    const atDefault = hasValue(injected.value) && isDefaultAt(getDefaultsFromSchema(root.schema), scope, injected.value)
    extra.suffix = atDefault ? <span className={styles.defaultSuffix}><span className={styles.defaultMark}>{t('app.widgets.form.review-default')}</span>{hint}</span> : (hint ?? <span />)
  } else if (hint) {
    extra.suffix = hint
  }
  return cloneElement(control, { ...extra, ...injected })
}

/** The control of a schema leaf; in the frame, a text or number one carries the frame's placeholder. */
const leafControl = (node: JSONSchema4, scope: FieldPath, isRequired: boolean, framed: boolean): React.ReactNode => {
  const control = controlFor(node, scope, { allowClear: !isRequired, framed })
  return isValidElement(control) ? <FramedControl control={control as React.ReactElement<Record<string, unknown>>} isRequired={isRequired} node={node} scope={scope} /> : control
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

/** A list of objects with at most this many fields is a grid. */
const GRID_MAX_COLUMNS = 4

/** A field that is one line wide: a plain string, number or boolean with no rule, help, live check or catalogue of its own. */
const isPlainScalar = (child: JSONSchema4): boolean => ['string', 'number', 'integer', 'boolean'].includes(String(child.type))
  && !child[VISIBLE_WHEN_KEY] && !child[TEXTAREA_KEY] && !child[HELP_KEY] && !child[CHECK_KEY]
  && !getCheckboxSpec(child) && !getFieldOptionsSpec(child)

/**
 * The columns of a list of objects drawn as a grid, or undefined when it keeps its cards: more than
 * four fields; a field that is not a plain scalar, or that needs a row of its own (a text area, a
 * checkbox, a help line or a live check, a catalogue fed by another field, one shown only by a rule);
 * or rows whose order is the person's to set or that are fixed. A cell is one line wide.
 */
export const gridColumnsOf = (node: JSONSchema4): GridColumn[] | undefined => {
  if (!isObjectList(node)) { return undefined }
  const { fixedRows, hiddenFields = [], reorderable } = listRowsOf(node)
  if (fixedRows || reorderable) { return undefined }
  const item = node.items as JSONSchema4
  const required = new Set(Array.isArray(item.required) ? item.required : [])
  const entries = Object.entries(item.properties ?? {}).filter(([key]) => !hiddenFields.includes(key))
  if (entries.length === 0 || entries.length > GRID_MAX_COLUMNS || !entries.every(([, child]) => isPlainScalar(child))) { return undefined }
  return entries.map(([key, child]) => ({ key, label: fieldLabel(key, child), required: required.has(key) }))
}

/** What a list of objects owes: something in it when required, and its item count (`minItems` / `maxItems`). */
const listRules = (form: ReturnType<typeof AntdForm.useFormInstance>, isRequired: boolean, group: FieldPath | undefined, label: string, node: JSONSchema4, groupDefaults?: unknown): NonNullable<FormListProps['rules']> => [
  // A required list keeps the rule the JSON editor had: something must be in it. A
  // form that submits without validating (the builder's create form) is unaffected.
  ...(isRequired
    ? [{ validator: (_rule: unknown, rows: unknown) => ((Array.isArray(rows) && rows.length) || (group && !startedBy(form.getFieldValue(group), groupDefaults)) ? Promise.resolve() : Promise.reject(new Error(t('app.widgets.form.required', { label })))) }]
    : []),
  ...itemCountRules(label, node),
]

/**
 * A list of objects with a few scalar fields, as a grid with every row visible (ObjectGrid.tsx). Each
 * cell is the field's own control, named and ruled as the same field in a card row is, so what the
 * form submits and checks does not depend on which of the two draws it.
 */
const GridList = ({ columns, fieldKey, group, isRequired, listPath, name, node }: {
  columns: GridColumn[]
  fieldKey: string
  group?: FieldPath
  isRequired: boolean
  listPath: FieldPath
  name: Array<string | number>
  node: JSONSchema4
}): React.ReactNode => {
  useTranslation()
  const form = AntdForm.useFormInstance()
  const schemaRoot = useContext(SchemaRootContext)
  const { options: registry } = useContext(FormRefsContext)
  const itemSchema = node.items as JSONSchema4
  const label = fieldLabel(fieldKey, node)
  const requiredKeys = new Set(Array.isArray(itemSchema.required) ? itemSchema.required : [])

  const renderCell = (key: string, row: number): React.ReactNode => {
    const child = (itemSchema.properties ?? {})[key]
    const control = controlFor(child, [...listPath, row, key])
    return (
      <AntdForm.Item
        className={styles.gridItem}
        name={[row, key]}
        // eslint-disable-next-line @typescript-eslint/no-use-before-define
        rules={fieldRules(key, child, requiredKeys.has(key), [...listPath, row, key], undefined, registry)}
        valuePropName={child.type === 'boolean' ? 'checked' : undefined}
      >
        {isValidElement(control) ? cloneElement(control as React.ReactElement<Record<string, unknown>>, { 'aria-label': `${fieldLabel(key, child)} ${row + 1}` }) : control}
      </AntdForm.Item>
    )
  }

  return (
    <ObjectGrid
      columns={columns}
      label={label}
      listPath={listPath}
      max={typeof node.maxItems === 'number' ? node.maxItems : Infinity}
      min={typeof node.minItems === 'number' ? node.minItems : 0}
      name={name}
      newRow={() => getDefaultsFromSchema(itemSchema)}
      renderCell={renderCell}
      rules={listRules(form, isRequired, group, label, node, groupDefaultsOf(schemaRoot, group))}
    />
  )
}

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
  const schemaRoot = useContext(SchemaRootContext)
  const itemSchema = node.items as JSONSchema4
  const label = fieldLabel(fieldKey, node)
  const titleKey = rowTitleKey(node)
  // Rows present when the list first renders (an edit form, a draft) start collapsed when there
  // are many of them; a row the person adds opens.
  const mountedKeys = useRef<Set<number> | null>(null)
  const max = typeof node.maxItems === 'number' ? node.maxItems : Infinity
  const min = typeof node.minItems === 'number' ? node.minItems : 0
  const { fixedRows, hiddenFields = [], reorderable } = listRowsOf(node)
  // Rows that are fixed and show ONE plain field (a switch) have nothing to fold: the field sits in the row's header.
  const shown = Object.entries(itemSchema.properties ?? {}).filter(([key]) => !hiddenFields.includes(key))
  const flat = !!fixedRows && shown.length === 1 && isPlainScalar(shown[0][1])

  return (
    <AntdForm.List
      name={name}
      rules={listRules(form, isRequired, group, label, node, groupDefaultsOf(schemaRoot, group))}
    >
      {(fields, { add, move, remove }, { errors }) => {
        // A list whose order is the person's to set starts with every row open, so what is being
        // ordered is in view; the rest start folded from COLLAPSE_FROM_ROWS rows on.
        if (mountedKeys.current === null) {
          mountedKeys.current = new Set(fields.length >= COLLAPSE_FROM_ROWS && !reorderable && !flat ? fields.map((field) => field.key) : [])
        }
        const mounted = mountedKeys.current
        return (
          <div className={styles.listRows}>
            {fields.map((field) => (
              <ObjectListRow
                fixed={fixedRows}
                flat={flat}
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
  /** these fields are a whole section card: a card holding one group and nothing else draws the card's heading, not a second one for the group */
  sectionBody?: boolean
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
const fieldRules = (key: string, node: JSONSchema4, isRequired: boolean, fieldPath: FieldPath, group: FieldPath | undefined, registry?: OptionRegistry, root?: SchemaRoot | null) => {
  const rules = rulesFor(key, node, isRequired && !group) ?? []
  if (isRequired && group) {
    rules.unshift(requiredInGroup(requiredMessageFor(key, node), group, groupDefaultsOf(root, group)))
  }
  if (getFieldOptionsSpec(node)?.closed) {
    rules.push(closedOptionRule(fieldLabel(key, node), fieldPath, registry))
  }
  // Each chip of a list of strings or numbers is held to the item schema; the bad one is named under the field.
  // YAML that does not parse refuses the submit: the text on screen is not what the field holds.
  if (usesYaml(node) && root) { rules.push(yamlRule(root.yamlProblems, fieldPath)) }
  if (usesChips(node)) { rules.push(chipListRule(fieldLabel(key, node), node.items as JSONSchema4)) }
  return rules.length ? rules : undefined
}

function renderEntry(key: string, node: JSONSchema4, hide: string[], namePath: Array<string | number>, scopePath: FieldPath, isRequired: boolean, group: FieldPath | undefined, registry: OptionRegistry | undefined, presentation: FieldPresentation, marks: Marks, framed: boolean, root: SchemaRoot | null, above?: string): React.ReactNode {
  const path = [...namePath, key]
  const scope = [...scopePath, key]

  const columns = gridColumnsOf(node)
  if (columns) {
    return (
      <div className={`${styles.group} ${styles.gridGroup}`} key={path.join('.')}>
        {fieldHeader(key, node, isRequired, marks)}
        <div className={styles.groupBody}>
          <GridList columns={columns} fieldKey={key} group={group} isRequired={isRequired} listPath={scope} name={path} node={node} />
        </div>
      </div>
    )
  }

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

  if (isGroup(node) && framed) {
    // In the frame a nested object is a small heading over its fields, not another rail and indent.
    const description = typeof node.description === 'string' ? node.description : ''
    return (
      <div className={styles.subGroup} key={path.join('.')}>
        <h5 className={styles.subHead}>
          {fieldLabel(key, node)}
          {!isRequired && hasConditionalRequired(node) ? <RequiredIfUsedTag /> : null}
        </h5>
        {description ? <p className={styles.subDesc}>{description}</p> : null}
        {/* eslint-disable-next-line @typescript-eslint/no-use-before-define */}
        <SchemaFields group={isRequired ? group : scope} hide={hide} namePath={path} schema={node} scopePath={scope} />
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
    return checkboxItem(key, node, path, isRequired, group, marks, groupDefaultsOf(root, group))
  }

  const rules = fieldRules(key, node, isRequired, scope, group, registry, root)
  // The label is a stacked name + (wrapping) description meant to sit ABOVE the control. Force
  // full-width label/wrapper columns so that stays true even under a Form `layout='horizontal'`
  // (otherwise antd puts the label beside the control and a long description crowds/overlaps it).
  // A no-op for vertical/inline layouts (already stacked). #54 §0.4 / #57 #5.
  // A field a rule revealed says why it is there, under its control (the help, if any, comes first) — unless the field
  // that controls it is drawn directly above it, where the cause is in plain sight.
  const why = revealNote(node, root?.schema, scopePath, registry, above)
  const item: FormItemProps = {
    children: leafControl(node, scope, isRequired, framed),
    className: [framed && node.type === 'boolean' && !Array.isArray(node.enum) ? `${styles.field} ${styles.switchField}` : styles.field, why ? styles.revealed : '', textareaOf(node)?.fill === true ? styles.fillField : ''].filter(Boolean).join(' '),
    colon: false,
    hasFeedback: isRequired && node.type !== 'boolean' && presentation.hasFeedback !== 'none',
    label: fieldHeader(key, node, isRequired, marks, framed ? { atDefault: !defaultSitsInInput(node), scope } : undefined),
    labelCol: { span: 24 },
    name: path,
    rules,
    valuePropName: node.type === 'boolean' ? 'checked' : undefined,
    wrapperCol: { span: 24 },
  }
  if (why) { item.extra = <p className={styles.revealedWhy}>{why}</p> }
  // `fieldHelp` under the input, and `fieldChecks` as it is typed: both opt-in (fieldCheck.tsx).
  const checked = helpAndCheck(item, node, path.join('.'), scope)
  // A password given `generate` and/or `confirm`: a Generate button and a second field (SecretPasswordItem.tsx).
  const password = isSecretSchemaNode(node) ? passwordInputOfNode(node) : {}
  if (password.confirm || password.generate) { return <SecretPasswordItem {...password} isRequired={isRequired} item={item} key={path.join('.')} path={path} /> }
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
export const useSchemaRoot = (schema: JSONSchema4): SchemaRoot =>
  useMemo(() => ({ cyclic: collectDependencies(schema).cyclic, schema, yamlProblems: new Map() }), [schema])

const SchemaFieldsBody = ({ group, hide = [], namePath = [], noFold, pair = true, schema, scopePath, sectionBody }: SchemaFieldsProps): React.ReactNode => {
  useTranslation()
  const { options: registry } = useContext(FormRefsContext)
  const presentation = useContext(FieldPresentationContext)
  const marks = useMarks()
  const framed = useContext(FramedContext)
  const rootContext = useContext(SchemaRootContext)
  const scope = scopePath ?? namePath
  const hiddenNow = useHiddenKeys(schema?.properties, scope)
  const required = new Set(Array.isArray(schema?.required) ? schema.required : [])
  const [openPanels, setOpenPanels] = useAdvancedPanels(scope, required)
  if (!schema?.properties) { return null }

  // A field a `displayingDependencies` entry hides is not rendered, so it is not validated, submitted or
  // counted under "Advanced" (see visibleWhen.ts).
  const visible = Object.entries(schema.properties).filter(([key]) => !hide.includes(key) && !hiddenNow.includes(key))
  const [only] = visible
  if (sectionBody && framed && only && visible.length === 1 && isGroup(only[1])) {
    const [key, node] = only
    const own = [...scope, key]
    const description = typeof node.description === 'string' ? node.description : ''
    return (
      <>
        {description ? <p className={styles.subDesc}>{description}</p> : null}
        {/* eslint-disable-next-line @typescript-eslint/no-use-before-define */}
        <SchemaFields group={required.has(key) ? group : own} hide={hide} namePath={[...namePath, key]} schema={node} scopePath={own} />
      </>
    )
  }
  const requiredEntries = visible.filter(([key]) => required.has(key))
  const optionalEntries = visible.filter(([key]) => !required.has(key))

  const entry = ([key, node]: [string, JSONSchema4], above?: string) => renderEntry(key, node, hide, namePath, scope, required.has(key), group, registry, presentation, marks, framed, rootContext, above)
  // Short sibling fields share a row, and a `fieldLayout` entry overrides that (fieldLayout.ts); a
  // field alone on its row renders as it always did, with no wrapper.
  // `away` is the settings a fold's filter hides: each stays where it is, mounted, in a hidden wrapper, so
  // filtering moves nothing and a hidden field keeps its value, validates and submits as before.
  const rows = (list: ReadonlyArray<[string, JSONSchema4]>, away?: ReadonlySet<string>) => layoutRows(list, pair).map((row, _at, laidOut) => {
    const shown = away ? row.filter(([key]) => !away.has(key)) : row
    // The field drawn right before one (side by side counts: stacked on a narrow card it is the one above) is the cause its note need not repeat.
    const place = (each: [string, JSONSchema4]) => (away ? <div hidden={away.has(each[0])} key={each[0]}>{entry(each, drawnBefore(laidOut, each[0], away))}</div> : entry(each, drawnBefore(laidOut, each[0])))
    // A short field left alone on its row keeps the width it has beside a partner when the card is wide
    // (.aloneRow), where a field of that size across the whole card is hard to read; a long one fills it.
    if (row.length === 1) { return framed && pair && !away && isShortField(row[0][0], row[0][1]) ? <div className={styles.aloneRow} key={row[0][0]}>{place(row[0])}</div> : place(row[0]) }
    return <div className={styles.pairRow} hidden={!!away && shown.length === 0} key={row.map(([key]) => key).join('|')} style={{ '--row-cols': Math.max(shown.length, 1) } as React.CSSProperties}>{row.map(place)}</div>
  })

  // Under `requiredMark: optional` each optional field says so where it stands, in schema order:
  // the mark sets it apart, not a collapse.
  if (requiredEntries.length === 0 || marks.optional || noFold) {
    return <>{rows(visible)}</>
  }

  const advanced = (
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
  )
  // In the frame the fold names what its settings are set to (OptionalFold.tsx).
  const framedFold = <OptionalFold entries={optionalEntries} onChange={setOpenPanels} open={openPanels} rows={rows} scope={scope} />
  let fold: React.ReactNode = null
  if (optionalEntries.length > 0) { fold = framed ? framedFold : advanced }

  return (
    <>
      {rows(requiredEntries)}
      {fold}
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

export default SchemaFields
