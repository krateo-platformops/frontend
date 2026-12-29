import { SubnodeOutlined } from '@ant-design/icons'
import { Form as AntdForm, Collapse, Input, Segmented, Tag } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'

import { t, useTranslation } from '../../i18n'

import { FailedFieldsContext } from './failedFields'
import type { FieldPath } from './fieldDependencies'
import { FormIdContext } from './fieldDomId'
import styles from './Form.module.css'
import { HighlightContext } from './highlight'
import { SchemaRootContext } from './schemaRoot'
import { fieldLabel } from './schemaRules'
import { revealFailedField } from './scrollFailedField'
import { hasConditionalRequired } from './sections'
import { SEARCH_THRESHOLD, type SettingChip, settingChip, settingMatches } from './settingsSummary'
import { FormRefsContext } from './useFieldOptions'
import { getDefaultsFromSchema } from './utils'

/** How many settings the folded row names; the rest are counted ("+3 more"). Changed ones always show. */
const MAX_CHIPS = 6

/** The chips the folded row shows: every changed one, then the others in schema order up to `MAX_CHIPS`. */
export const shownChips = (chips: readonly SettingChip[]): { more: number; shown: SettingChip[] } => {
  const room = Math.max(0, MAX_CHIPS - chips.filter((chip) => chip.changed).length)
  let plain = 0
  const shown = chips.filter((chip) => {
    if (chip.changed) { return true }
    plain += 1
    return plain <= room
  })
  return { more: chips.length - shown.length, shown }
}

/** The watched object put back at its path, so a chip reads it by the field's absolute path. */
const nest = (scope: FieldPath, value: unknown): unknown =>
  scope.reduceRight<unknown>((inner, key) => ({ [key]: inner }), value)

/**
 * The optional settings of an object, folded away but never hidden: the folded row names how many
 * there are and what each is set to, defaults included, and a value the person changed stays in it,
 * marked. The fields themselves stay mounted while it is folded (`forceRender`), so they validate and
 * submit exactly as an open field does.
 */
export const OptionalFold = ({ entries, onChange, open, rows, scope }: {
  entries: ReadonlyArray<[string, JSONSchema4]>
  onChange: (keys: string[]) => void
  open: string[]
  /** the fields of the settings, those named in `away` hidden (the filter's) */
  rows: (list: ReadonlyArray<[string, JSONSchema4]>, away?: ReadonlySet<string>) => React.ReactNode
  /** the absolute path of the object the settings belong to */
  scope: FieldPath
}): React.ReactNode => {
  useTranslation()
  const form = AntdForm.useFormInstance()
  const formId = useContext(FormIdContext)
  const values = AntdForm.useWatch(scope, { form, preserve: true }) as unknown
  const root = useContext(SchemaRootContext)
  const { options: registry } = useContext(FormRefsContext)
  const defaults = useMemo(() => (root ? getDefaultsFromSchema(root.schema) : {}), [root])
  // `values` is the object the settings belong to; the chips read it at the field's path inside it.
  const chips = entries.map(([key, node]) => settingChip({ defaults, key, node, path: [...scope, key], registry, values: scope.length ? nest(scope, values) : values }))
  const { more, shown } = shownChips(chips)
  const searchable = entries.length > SEARCH_THRESHOLD
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState<'all' | 'changed' | 'required'>('all')
  const changedKeys = new Set(chips.filter((chip) => chip.changed).map((chip) => chip.key))
  // The settings that can be owed: an optional group whose own required fields bind once it is used.
  const requiredKeys = new Set(entries.filter(([, node]) => hasConditionalRequired(node)).map(([key]) => key))
  const filtering = searchable && (query.trim() !== '' || only !== 'all')
  const matches = ([key, node]: [string, JSONSchema4]): boolean => {
    if (!filtering) { return true }
    if (only === 'changed' && !changedKeys.has(key)) { return false }
    if (only === 'required' && !requiredKeys.has(key)) { return false }
    return settingMatches(key, node, query)
  }
  const shownEntries = entries.filter(matches)
  const away = new Set(entries.filter((entry) => !matches(entry)).map(([key]) => key))
  // A failed submit (or a jump to a field that needs attention) on a setting the filter hides: the field
  // is mounted but not on view, so the filter is lifted and the field is brought into view.
  const failed = useContext(FailedFieldsContext)
  const reveal = useRef<FieldPath | null>(null)
  useEffect(() => {
    const target = failed?.[0]
    if (!target || !filtering || target.length <= scope.length || !scope.every((part, index) => target[index] === part)) { return }
    if (!away.has(String(target[scope.length]))) { return }
    reveal.current = target
    setQuery('')
    setOnly('all')
    // runs when a failure is reported, with the filter as it is then
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed])
  useEffect(() => {
    if (reveal.current && !filtering) {
      revealFailedField(form, reveal.current, formId)
      reveal.current = null
    }
  })
  const changedNames = entries.filter(([key]) => changedKeys.has(key)).map(([key, node]) => fieldLabel(key, node))
  const options = [
    { label: t('app.widgets.form.optional-filter-all'), value: 'all' },
    { label: t('app.widgets.form.optional-filter-changed', { count: changedKeys.size }), value: 'changed' },
    // Only where a setting can be owed: a fold of plain optional fields has nothing to show under it.
    ...(requiredKeys.size > 0 ? [{ label: t('app.widgets.form.optional-filter-required', { count: requiredKeys.size }), value: 'required' }] : []),
  ]
  // The hidden settings stay mounted, so they keep their value, validate and submit as a shown one does.
  const body = (
    <>
      {searchable ? (
        <div className={styles.foldFilter}>
          <Input
            allowClear
            aria-label={t('app.widgets.form.optional-search-aria')}
            className={styles.foldSearch}
            onChange={(event) => { setQuery(event.target.value) }}
            placeholder={t('app.widgets.form.optional-search-placeholder')}
            suffix={filtering ? <span className={styles.foldSearchCount}>{t('app.widgets.form.optional-search-count', { shown: shownEntries.length, total: entries.length })}</span> : null}
            value={query}
          />
          <Segmented aria-label={t('app.common.segmented.label')} onChange={(value) => { setOnly(value as typeof only) }} options={options} value={only} />
        </div>
      ) : null}
      <HighlightContext.Provider value={filtering ? query : ''}>{searchable ? rows(entries, away) : rows(entries)}</HighlightContext.Provider>
      {shownEntries.length === 0 ? <p className={styles.foldEmpty} role='status'>{query.trim() ? t('app.widgets.form.optional-search-empty', { query: query.trim() }) : t('app.widgets.form.optional-search-empty-any')}</p> : null}
      {filtering ? (
        <p className={styles.foldHint}>
          {t('app.widgets.form.optional-search-hint', { total: entries.length })}
          {changedNames.length > 0 ? ` ${t('app.widgets.form.optional-search-changed', { count: changedNames.length, names: new Intl.ListFormat(undefined, { type: 'conjunction' }).format(changedNames) })}` : ''}
        </p>
      ) : null}
    </>
  )
  return (
    <Collapse
      activeKey={open}
      className={styles.optionalFold}
      items={[{
        children: body,
        forceRender: true,
        key: 'advanced',
        label: (
          <span className={styles.foldSummary}>
            <span className={styles.foldCount}>{t('app.widgets.form.optional-settings', { count: entries.length })}</span>
            {searchable ? (
              <span className={styles.foldChips}>
                {changedKeys.size > 0 ? <Tag className={`${styles.foldChip} ${styles.foldChipChanged}`}>{t('app.widgets.form.optional-n-changed', { count: changedKeys.size })}</Tag> : null}
                <Tag className={styles.foldChip}>{t('app.widgets.form.optional-n-unchanged', { count: entries.length - changedKeys.size })}</Tag>
              </span>
            ) : (
              <span className={styles.foldChips}>
                {shown.map((chip) => <Tag className={chip.changed ? `${styles.foldChip} ${styles.foldChipChanged}` : styles.foldChip} key={chip.key}>{chip.text}</Tag>)}
                {more > 0 ? <Tag className={styles.foldChip}>{t('app.widgets.form.optional-more', { count: more })}</Tag> : null}
              </span>
            )}
          </span>
        ),
      }]}
      onChange={(keys) => { onChange(Array.isArray(keys) ? keys : [keys]) }}
    />
  )
}

/**
 * "Required if you use this group": the tag on an optional object whose own required field is owed
 * only once the object holds a value (`requiredInGroup`, schemaRules.ts), beside its heading, so the
 * `*` inside it is not read as owed always.
 */
export const RequiredIfUsedTag = (): React.ReactNode => {
  useTranslation()
  return <Tag className={styles.conditionalTag} icon={<SubnodeOutlined />}>{t('app.widgets.form.required-if-used')}</Tag>
}
