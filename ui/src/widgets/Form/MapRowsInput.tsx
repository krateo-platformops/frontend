import { CloseOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, ConfigProvider, Input } from 'antd'
import { cloneElement, isValidElement, useEffect, useState } from 'react'
import type { ReactElement } from 'react'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import styles from './Form.module.css'
import { fromText } from './FreeObjectListInput'
import { isRecord } from './reviewModel'
import { YamlValueInput } from './YamlValueInput'

interface Row { key: string; value: unknown }

/** A control's onChange argument as a value: an input's event carries it in `target.value`. */
const valueOf = (arg: unknown): unknown => {
  const target = (arg as { target?: { value?: unknown } } | null)?.target
  return target && 'value' in target ? target.value : arg
}

const isScalar = (value: unknown): boolean => ['string', 'number', 'boolean'].includes(typeof value)

/** A map rows can hold: every value a scalar. Anything nested is edited as YAML. */
const holdsInRows = (value: unknown): boolean => !isRecord(value) || Object.values(value).every(isScalar)

/** An untyped value as the text a row shows: nothing is empty, a scalar is itself. */
const textOf = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '')

const toRows = (value: unknown): Row[] => (isRecord(value) ? Object.entries(value).map(([key, entry]) => ({ key, value: entry })) : [])

/**
 * What the entries are called, from the field's label: "Tags" is "tags" and, one by one, "tag". A label
 * that does not read as a plural ("Labels and notes") says "entries" and "entry".
 */
export const nounsOf = (label: string): { one: string; other: string } => {
  const lower = label.trim().toLowerCase()
  const plural = /^[\p{L}][\p{L}-]*s$/u.test(lower) && !/(ss|us|is)$/u.test(lower)
  if (!plural) { return { one: t('app.widgets.form.entry-one'), other: t('app.widgets.form.entry-other') } }
  return { one: lower.replace(/ies$/u, 'y').replace(/(?<!y)s$/u, ''), other: lower }
}

/**
 * Editor for a MAP — `type: object` with `additionalProperties`, and no fixed keys a form could name:
 * a PieChart's `colorMap`, a resource's `tags` or `labels`. It is a grid of key and value rows, "Add
 * <item>" under it, and a count above with "Edit as YAML" for a person who would rather paste. The
 * submitted value is the plain object; a row with no key is not an entry, and no entries is no value.
 *
 * `valueControl` is the VALUE's own control (an enum is a Select, a number an InputNumber). With
 * `untyped` there is none declared: a value is read as the number or boolean it is written as,
 * else text (`fromText`), and a map with a nested value opens as YAML, which can say what rows cannot.
 */
export const MapRowsInput = ({ fieldPath, id, label, noYaml, onChange, untyped, value, valueControl }: {
  /** the field's absolute path, which a YAML problem is held under */
  fieldPath: FieldPath
  id?: string
  label: string
  /** no YAML alternative: its values are secrets, which YAML would show in clear */
  noYaml?: boolean
  onChange?: (next: Record<string, unknown> | undefined) => void
  untyped?: boolean
  value?: unknown
  valueControl: ReactElement
}): React.ReactNode => {
  useTranslation()
  const { componentDisabled: disabled } = ConfigProvider.useConfig()
  const [asYaml, setAsYaml] = useState(() => !holdsInRows(value))
  const [problem, setProblem] = useState<string | undefined>()
  const [rows, setRows] = useState<Row[]>(() => toRows(value))

  // A form reset (a fresh create) clears the value from outside; the rows follow it. Only an
  // outside change can produce this state — while any row has a key, the value this emits is set.
  useEffect(() => {
    if (value === undefined && rows.some((row) => row.key.trim())) { setRows([]) }
  }, [rows, value])

  const commit = (next: Row[]) => {
    setRows(next)
    const entries = next.filter((row) => row.key.trim())
    onChange?.(entries.length
      ? Object.fromEntries(entries.map((row) => [row.key.trim(), untyped && typeof row.value === 'string' ? fromText(row.value) : row.value]))
      : undefined)
  }
  const edit = (index: number, change: Partial<Row>) => { commit(rows.map((each, at) => (at === index ? { ...each, ...change } : each))) }

  const nouns = nounsOf(label)
  const entered = asYaml ? Object.keys(isRecord(value) ? value : {}).length : rows.filter((row) => row.key.trim()).length
  const count = entered
  const leave = () => {
    setRows(toRows(value))
    setAsYaml(false)
  }
  let toggle: React.ReactNode = null
  if (!noYaml && !asYaml) {
    toggle = <Button onClick={() => { setAsYaml(true) }} size='small' type='link'>{t('app.widgets.form.edit-yaml')}</Button>
  } else if (!noYaml) {
    // With text that does not parse, leaving says what it does: the edit is dropped, the last valid value stays.
    toggle = (
      <Button disabled={disabled || !holdsInRows(value)} onClick={leave} size='small' type='link'>
        {t(problem ? 'app.widgets.form.yaml-discard' : 'app.widgets.form.edit-rows')}
      </Button>
    )
  }

  return (
    <div className={styles.listRows} id={asYaml ? undefined : id}>
      <div className={styles.gridToolbar}>
        <span className={styles.gridCount}>{t('app.widgets.form.map-count', { count, noun: count === 1 ? nouns.one : nouns.other })}</span>
        {toggle}
      </div>
      {asYaml
        ? <YamlValueInput fieldPath={fieldPath} id={id} kind='map' onChange={(next) => { onChange?.(isRecord(next) ? next : undefined) }} onProblem={setProblem} value={value} />
        : (
          <div className={styles.grid} style={{ '--grid-cols': '2' } as React.CSSProperties}>
            <div className={styles.gridHead}>
              <span />
              <span>{t('app.widgets.form.key-header')}</span>
              <span>{t('app.widgets.form.value-header')}</span>
              <span />
            </div>
            {rows.map((row, index) => (
              <div className={styles.gridRow} key={index}>
                <span className={styles.gridNum}>{index + 1}</span>
                <Input
                  aria-label={t('app.widgets.form.entry-key', { index: index + 1 })}
                  className={styles.gridKey}
                  onChange={(event) => { edit(index, { key: event.target.value }) }}
                  placeholder={t('app.widgets.form.key')}
                  value={row.key}
                />
                {isValidElement(valueControl)
                  ? cloneElement(valueControl as ReactElement<Record<string, unknown>>, {
                    'aria-label': t('app.widgets.form.entry-value', { index: index + 1 }),
                    onChange: (next: unknown) => { edit(index, { value: valueOf(next) }) },
                    value: untyped ? textOf(row.value) : row.value,
                  })
                  : null}
                <Button aria-label={t('app.widgets.form.remove-entry', { index: index + 1 })} icon={<CloseOutlined />} onClick={() => { commit(rows.filter((_, at) => at !== index)) }} size='small' type='text' />
              </div>
            ))}
            <div className={styles.gridAdd}>
              <Button icon={<PlusOutlined />} onClick={() => { setRows([...rows, { key: '', value: undefined }]) }} size='small' type='link'>
                {t('app.widgets.form.add-noun', { noun: nouns.one })}
              </Button>
            </div>
          </div>
        )}
    </div>
  )
}
