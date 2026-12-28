import { Alert, ConfigProvider, Form as AntdForm, AutoComplete, Button, Input, InputNumber, Select, Space } from 'antd'
import type { DefaultOptionType } from 'antd/es/select'
import type { JSONSchema4 } from 'json-schema'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'

import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { t, useTranslation } from '../../i18n'

import { describedOptions, filterDescribed } from './describedOptions'
import { type FieldPath, isSecretNode, nodeAt, resolveFieldPath, templateKey } from './fieldDependencies'
import { type FieldOption, type FieldOptionsSpec } from './fieldOptions'
import styles from './Form.module.css'
import { choiceLabelRender } from './goneChoice'
import { optionLabelFor } from './labelledOptions'
import { SchemaRootContext } from './schemaRoot'
import { fieldLabel } from './schemaRules'
import { type FieldOptionsState, FormRefsContext, useFieldOptions } from './useFieldOptions'

/** How long typing must pause before a search is sent — the palette typeahead's delay. */
export const SEARCH_DEBOUNCE_MS = 300

const toAntdOptions = (options: FieldOption[]): DefaultOptionType[] => describedOptions(options, { rowForBare: true, searchValue: true })

/** What the field says under the control when its options cannot be shown. */
const noteFor = (state: FieldOptionsState | 'empty', ref: string): string | undefined => {
  switch (state) {
    case 'missing': return t('app.widgets.options.missing', { ref })
    case 'denied': return t('app.widgets.options.denied')
    case 'empty': return t('app.widgets.options.empty')
    default: return undefined
  }
}

/** A label in the middle of a sentence: "Service type" reads "service type", "VPC" stays "VPC". */
const inSentence = (label: string): string =>
  (label.length > 1 && label[1] !== label[1].toLowerCase() ? label : label.charAt(0).toLowerCase() + label.slice(1))

const isEmpty = (value: unknown): boolean =>
  value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)

const valueAt = (values: unknown, path: FieldPath): unknown =>
  path.reduce<unknown>((current, key) => (current && typeof current === 'object' ? (current as Record<string | number, unknown>)[key] : undefined), values)

const optionKey = (value: unknown): string => `${typeof value}:${String(value)}`

interface OptionsInputProps {
  node: JSONSchema4
  spec: FieldOptionsSpec
  /** the field's ABSOLUTE path; `dependsOn.field` is relative to the object that holds it */
  fieldPath?: FieldPath
  id?: string
  value?: unknown
  onChange?: (next: unknown) => void
  disabled?: boolean
}

/**
 * The control of an `autocomplete` or `dependencies` field: the list a RESTAction returns, as a Select when
 * the list is CLOSED and as an AutoComplete (free text that happens to suggest) when it is open.
 * An array field picks several — `multiple` when closed, `tags` when open.
 *
 * The field stores the option's VALUE only, never the `{ label, value }` pair: the schema types
 * the field as the value, and the payload, the Review, drafts and Agentiko all read it as such.
 * The labels it showed are recorded with the Form (OptionRegistry) for the Review to show.
 *
 * With `search`, what the person types is sent to the RESTAction (debounced, from `minChars`
 * characters) and the RESTAction filters; without it the list loads once and filters here.
 *
 * A field whose source is missing or denied is disabled and says why. A field fed by another says
 * what to pick first, then that it is loading, in its own placeholder. A failed load says what
 * failed and the status the list answered with, offers Retry and, for a closed field, "Type it"
 * (free text instead of the list); an open field still takes typed text meanwhile.
 */
export const OptionsInput = ({ disabled, fieldPath = [], id, node, onChange, spec, value }: OptionsInputProps): React.ReactNode => {
  useTranslation()
  const root = useContext(SchemaRootContext)
  const { options: registry } = useContext(FormRefsContext)
  const form = AntdForm.useFormInstance()
  const { componentDisabled: formDisabled } = ConfigProvider.useConfig()
  const pathKey = JSON.stringify(fieldPath)

  // DEPENDENCIES. The options are fetched with the parent field's value as `extras[param]`, and
  // not at all while it is empty: the field waits, and says what it waits for. A dependency the
  // form cannot honour — a secret parent (its value would travel in a URL, a log line and a cache
  // key), a cycle, a malformed spec — disables the field with the reason, instead of calling.
  const parentPath = spec.dependsOn ? resolveFieldPath(spec.dependsOn.field, fieldPath.slice(0, -1)) : undefined
  const parentNode = parentPath ? nodeAt(root?.schema, parentPath) : undefined
  const parentKey = parentPath?.[parentPath.length - 1]
  const parentLabel = parentNode ? fieldLabel(String(parentKey), parentNode) : String(parentKey ?? '')
  let { problem } = spec
  if (!problem && parentPath && isSecretNode(parentNode)) {
    problem = t('app.widgets.options.secret-parent', { parent: parentLabel })
  }
  if (!problem && parentPath && root?.cyclic.has(templateKey(fieldPath))) {
    problem = t('app.widgets.options.cycle')
  }
  // A selector, so a field with no dependency (or an unchanged parent) does not re-render on
  // every keystroke elsewhere in the form: antd re-renders only when the selected value changes.
  const parentValue: unknown = AntdForm.useWatch((values: unknown) => (parentPath ? valueAt(values, parentPath) : undefined), { form, preserve: true })
  const waiting = !!parentPath && isEmpty(parentValue)

  // SEARCH. An open scalar field searches what it holds (an AutoComplete's value IS the typed
  // text); a Select searches its own input box. A term under `minChars` makes no call: the cache
  // cell snowplow keeps per distinct term is not spent on "a".
  const [typed, setTyped] = useState('')
  const searchesValue = !spec.closed && node.type !== 'array'
  let rawTerm = ''
  if (spec.search && !searchesValue) {
    rawTerm = typed
  } else if (spec.search && typeof value === 'string') {
    rawTerm = value
  }
  const term = useDebouncedValue(rawTerm.trim(), SEARCH_DEBOUNCE_MS)
  const tooShort = !!spec.search && term.length < spec.search.minChars

  const extras = useMemo(() => {
    const next: Record<string, unknown> = {}
    if (spec.dependsOn && !waiting) { next[spec.dependsOn.param] = parentValue }
    if (spec.search && !tooShort) { next[spec.search.param] = term }
    return Object.keys(next).length ? next : undefined
  }, [spec.dependsOn, spec.search, waiting, parentValue, tooShort, term])

  const { options, retry, state, status } = useFieldOptions(spec.ref, extras, !problem && !waiting && !tooShort)
  const unavailable = !!problem || waiting || state === 'missing' || state === 'denied'
  const ready = state === 'ready' && !waiting && !tooShort && !problem

  // Every option the field has shown, so a picked value keeps its label once a new search
  // replaces the list — and the Review can show it.
  const seen = useRef(new Map<string, FieldOption>())
  useEffect(() => {
    if (!ready) { return }
    for (const option of options) { seen.current.set(optionKey(option.value), option) }
    registry?.record(JSON.parse(pathKey) as FieldPath, options)
  }, [ready, options, registry, pathKey])

  // A CLOSED list known in full (loaded at once, not searched) is what the field's value is
  // validated against; once it arrives, a value that came some other way and is not in it is
  // flagged right away rather than at submit.
  // MANUAL FALLBACK (`fallback: "manual"`). A closed field whose source failed, timed out, or
  // answered an empty list in full takes typed text instead of blocking the form: an empty
  // Select cannot be filled. A search that finds nothing is not this — that list is not "in full".
  const emptyInFull = ready && !spec.search && options.length === 0
  // "Type it" on the failed-load line does the same for any field, on the person's word.
  const [typing, setTyping] = useState(false)
  const parentKeyOfValue = JSON.stringify(parentValue ?? null)
  useEffect(() => { setTyping(false) }, [parentKeyOfValue])
  const manual = !unavailable && ((spec.closed && spec.fallback === 'manual' && (state === 'error' || emptyInFull)) || (typing && state === 'error'))

  const picksFromList = spec.closed && !manual
  useEffect(() => { registry?.setPicks(JSON.parse(pathKey) as FieldPath, picksFromList) }, [picksFromList, registry, pathKey])

  const knownInFull = ready && spec.closed && !spec.search && !manual
  useEffect(() => {
    const path = JSON.parse(pathKey) as FieldPath
    registry?.setClosed(path, knownInFull ? options : undefined)
    if (knownInFull && !isEmpty(form.getFieldValue(path))) {
      form.validateFields([path]).catch(() => undefined)
    }
    return () => { registry?.setClosed(path, undefined) }
  }, [knownInFull, options, registry, pathKey, form])

  const picked = (Array.isArray(value) ? value : [value]).filter((entry) => !isEmpty(entry))
  const listed = new Set(options.map((option) => optionKey(option.value)))
  // Only a searched list keeps earlier picks among its options: they are not in this answer, which says nothing about them.
  // What a list known in full no longer holds is not offered again; it is named by `labelRender`.
  const keptPicks = (knownInFull ? [] : picked)
    .filter((entry) => !listed.has(optionKey(entry)))
    .map((entry) => seen.current.get(optionKey(entry)))
    .filter((option): option is FieldOption => !!option)
  const antdOptions = toAntdOptions([...keptPicks, ...options])
  const lastLabel = (entry: unknown): string | undefined => seen.current.get(optionKey(entry))?.label ?? registry?.labelFor(fieldPath, entry)
  // Whether the list's options have labels of their own: what it shows now, else what it showed before; unknown counts as yes.
  const shownBefore = [...seen.current.values()]
  const named = (options.length > 0 ? options : shownBefore).some((option) => option.label !== String(option.value)) || (options.length === 0 && shownBefore.length === 0)
  const unread = state === 'error' || state === 'missing' || state === 'denied'
  const labelRender = spec.closed
    ? choiceLabelRender(knownInFull ? options.map((option) => option.value) : undefined, lastLabel, { named, unknown: unread || tooShort ? t('app.widgets.options.unchecked') : t('app.common.state.loading') })
    : undefined

  let notFoundContent = t('app.widgets.options.no-matches')
  if (spec.search && tooShort) {
    notFoundContent = t('app.widgets.options.type-more', { count: spec.search.minChars })
  } else if (state === 'loading' && !unavailable) {
    notFoundContent = t('app.common.state.loading')
  }
  // A field fed by another field says, inside itself, what it waits for and what it is loading
  // for; the page never shows a spinner for it.
  const dependentLoading = state === 'loading' && !!parentPath && !waiting && !problem && !spec.search
  const fieldName = inSentence(fieldLabel(String(fieldPath[fieldPath.length - 1] ?? ''), node))
  const parentName = inSentence(parentLabel)
  // The parent's value as its label. In a list with labels of its own, a value with none is not shown: the field just says it is loading.
  const parentNames = (Array.isArray(parentValue) ? parentValue : [parentValue]).map((entry) => optionLabelFor(parentNode, entry)
    ?? (parentPath ? registry?.labelFor(parentPath, entry) : undefined)
    ?? (parentPath && registry?.named(parentPath) === true ? undefined : String(entry)))
  let stateHint: string | undefined
  if (waiting) {
    stateHint = t('app.widgets.options.choose-first', { parent: parentName })
  } else if (dependentLoading) {
    stateHint = parentNames.includes(undefined) ? t('app.common.state.loading') : t('app.widgets.options.loading-for', { field: fieldName, value: parentNames.join(', ') })
  }
  const common = {
    disabled: disabled || unavailable || dependentLoading,
    // A search is filtered by the RESTAction: filtering its answer again here would hide what it
    // matched on a field the label does not show.
    filterOption: spec.search ? false : filterDescribed,
    id,
    labelRender,
    notFoundContent,
    options: antdOptions,
    style: { width: '100%' },
  }
  const onSearch = spec.search && !searchesValue ? setTyped : undefined
  const loading = state === 'loading' && !unavailable && !tooShort

  let control: React.ReactNode
  if (manual && node.type === 'array') {
    control = (
      <Select
        allowClear
        disabled={disabled}
        id={id}
        mode='tags'
        notFoundContent={null}
        onChange={(next) => { onChange?.(next) }}
        placeholder={t('app.widgets.options.type-values')}
        style={{ width: '100%' }}
        value={value as Array<string | number> | undefined}
      />
    )
  } else if (manual && (node.type === 'integer' || node.type === 'number')) {
    control = (
      <InputNumber
        disabled={disabled}
        id={id}
        onChange={(next) => { onChange?.(next ?? undefined) }}
        placeholder={t('app.widgets.options.type-value')}
        style={{ width: '100%' }}
        value={typeof value === 'number' ? value : undefined}
      />
    )
  } else if (manual) {
    control = (
      <Input
        allowClear
        disabled={disabled}
        id={id}
        onChange={(event) => { onChange?.(event.target.value || undefined) }}
        placeholder={t('app.widgets.options.type-value')}
        value={typeof value === 'string' || typeof value === 'number' ? String(value) : undefined}
      />
    )
  } else if (node.type === 'array') {
    control = (
      <Select
        {...common}
        allowClear
        loading={loading}
        mode={spec.closed ? 'multiple' : 'tags'}
        onChange={(next) => { onChange?.(next) }}
        onSearch={onSearch}
        placeholder={stateHint ?? (spec.closed ? t('app.widgets.options.select') : t('app.widgets.options.select-or-type'))}
        value={value as Array<string | number> | undefined}
      />
    )
  } else if (spec.closed) {
    control = (
      <Select
        {...common}
        allowClear
        loading={loading}
        onChange={(next) => { onChange?.(next) }}
        onSearch={onSearch}
        placeholder={stateHint ?? (spec.search ? t('app.widgets.options.type-search') : t('app.widgets.options.select'))}
        showSearch
        value={value as string | number | undefined}
      />
    )
  } else {
    control = (
      <AutoComplete
        {...common}
        allowClear
        onChange={(next) => { onChange?.(next) }}
        placeholder={stateHint ?? (spec.search ? t('app.widgets.options.type-search') : t('app.widgets.options.select-or-type'))}
        value={value as string | undefined}
      />
    )
  }

  const noteState: FieldOptionsState | 'empty' = manual && emptyInFull ? 'empty' : state
  // An open field takes typed text whatever its source does; a closed one only in manual fallback.
  const typeable = manual || !spec.closed
  const failed = state === 'error' && !unavailable && !typing
  const note = problem ? t('app.widgets.options.misconfigured', { problem }) : noteFor(noteState, spec.ref)
  return (
    <>
      {control}
      {failed ? (
        <Alert
          action={(
            <Space size={4}>
              <Button disabled={formDisabled} onClick={retry} size='small' type='link'>{t('app.common.action.retry')}</Button>
              {typeable ? null : (
                <>
                  <span aria-hidden>·</span>
                  <Button disabled={formDisabled} onClick={() => { setTyping(true) }} size='small' type='link'>{t('app.widgets.options.type-it')}</Button>
                </>
              )}
            </Space>
          )}
          className={styles.optionsFailed}
          role='status'
          showIcon
          title={status === undefined
            ? t('app.widgets.options.load-failed-no-answer', { field: fieldName })
            : t('app.widgets.options.load-failed', { field: fieldName, status })}
          type='warning'
        />
      ) : null}
      {note ? (
        <div className={styles.fieldNote} role='status'>
          {note}
          {noteState === 'empty' ? <Button disabled={formDisabled} onClick={retry} size='small' type='link'>{t('app.common.action.retry')}</Button> : null}
        </div>
      ) : null}
    </>
  )
}
