import { CloseOutlined, MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import { Button, Card, Input, Space } from 'antd'
import { useEffect, useState } from 'react'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import styles from './Form.module.css'
import { YamlValueInput } from './YamlValueInput'

type Entry = { key: string; value: string }
type Scalar = string | number | boolean

const isScalar = (value: unknown): value is Scalar =>
  typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'

/** A list every row of which is a flat object of scalars — what rows can edit without losing anything. */
export const isFlatObjectList = (value: unknown): value is Array<Record<string, Scalar>> =>
  Array.isArray(value) && value.every((row) =>
    !!row && typeof row === 'object' && !Array.isArray(row) && Object.values(row as object).every(isScalar))

const toEntries = (row: Record<string, Scalar>): Entry[] =>
  Object.entries(row).map(([key, value]) => ({ key, value: String(value) }))

/**
 * A typed value back from its text. The item declares no types, so `true`/`false` and a number
 * written in its canonical form (`300`, not `0300`) are sent as such — a toleration's
 * `tolerationSeconds` is a number — and everything else as the string typed. "Edit as YAML"
 * gives exact control when that guess is wrong.
 */
export const fromText = (text: string): Scalar => {
  if (text === 'true') { return true }
  if (text === 'false') { return false }
  const number = Number(text)
  return text.trim() !== '' && String(number) === text ? number : text
}

const toValue = (rows: Entry[][]): Array<Record<string, Scalar>> | undefined => {
  const objects = rows
    .map((entries) => entries.filter((entry) => entry.key.trim()))
    .filter((entries) => entries.length)
    .map((entries) => Object.fromEntries(entries.map((entry) => [entry.key.trim(), fromText(entry.value)])))
  return objects.length ? objects : undefined
}

/**
 * Editor for a list of objects whose items declare NO fields — `imagePullSecrets: [{ name }]`,
 * `tolerations` — that used to be a JSON textarea. Each item is a card of key/value rows, so
 * `[{"name": "regcred"}]` is written as one row instead of typed as JSON from memory. A list that
 * rows cannot hold (a nested object or list inside an item) opens as YAML, and "Edit as YAML" is
 * always one click away. The submitted value is the plain list either way.
 */
export const FreeObjectListInput = ({ fieldPath, id, label = 'Item', onChange, value }: {
  /** the field's absolute path, which a YAML problem is held under */
  fieldPath: FieldPath
  id?: string
  label?: string
  onChange?: (next: unknown) => void
  value?: unknown
}): React.ReactNode => {
  useTranslation()
  const [asYaml, setAsYaml] = useState(() => value !== undefined && value !== null && !isFlatObjectList(value))
  const [problem, setProblem] = useState<string | undefined>()
  const [rows, setRows] = useState<Entry[][]>(() => (isFlatObjectList(value) ? value.map(toEntries) : []))

  // A form reset (a fresh create) clears the value from outside; the rows follow it.
  useEffect(() => {
    if (value === undefined && rows.some((entries) => entries.some((entry) => entry.key.trim()))) {
      setRows([])
    }
  }, [rows, value])

  const commit = (next: Entry[][]) => {
    setRows(next)
    onChange?.(toValue(next))
  }
  const editRow = (index: number, entries: Entry[]) => { commit(rows.map((each, at) => (at === index ? entries : each))) }

  const toggle = asYaml
    ? (
      <Button disabled={value !== undefined && !isFlatObjectList(value)} onClick={() => { setRows(isFlatObjectList(value) ? value.map(toEntries) : []); setAsYaml(false) }} size='small' type='link'>
        {t(problem ? 'app.widgets.form.yaml-discard' : 'app.widgets.form.edit-rows')}
      </Button>
    )
    : <Button onClick={() => { setAsYaml(true) }} size='small' type='link'>{t('app.widgets.form.edit-yaml')}</Button>

  if (asYaml) {
    return (
      <div className={styles.listRows}>
        <YamlValueInput fieldPath={fieldPath} id={id} kind='list' onChange={onChange} onProblem={setProblem} value={value} />
        <div>{toggle}</div>
      </div>
    )
  }

  return (
    <div className={styles.listRows} id={id}>
      {rows.map((entries, index) => (
        <Card
          extra={<Button aria-label={t('app.widgets.form.remove-item', { index: index + 1, label })} icon={<CloseOutlined />} onClick={() => { commit(rows.filter((_, at) => at !== index)) }} size='small' type='text' />}
          key={index}
          size='small'
          title={t('app.widgets.form.item-title', { index: index + 1, label })}
        >
          {entries.map((entry, at) => (
            <Space align='baseline' className={styles.mapRow} key={at}>
              <Space.Compact className={styles.mapRowFields}>
                <Input
                  aria-label={t('app.widgets.form.item-key', { at: at + 1, index: index + 1, label })}
                  onChange={(event) => { editRow(index, entries.map((each, i) => (i === at ? { ...each, key: event.target.value } : each))) }}
                  placeholder={t('app.widgets.form.key')}
                  value={entry.key}
                />
                <Input
                  aria-label={t('app.widgets.form.item-value', { at: at + 1, index: index + 1, label })}
                  onChange={(event) => { editRow(index, entries.map((each, i) => (i === at ? { ...each, value: event.target.value } : each))) }}
                  placeholder={t('app.widgets.form.value')}
                  value={entry.value}
                />
              </Space.Compact>
              <MinusCircleOutlined aria-label={t('app.widgets.form.remove-item-key', { at: at + 1, index: index + 1, label })} onClick={() => { editRow(index, entries.filter((_, i) => i !== at)) }} />
            </Space>
          ))}
          <Button icon={<PlusOutlined />} onClick={() => { setRows(rows.map((each, at) => (at === index ? [...each, { key: '', value: '' }] : each))) }} size='small' type='dashed'>
            {t('app.widgets.form.add-key')}
          </Button>
        </Card>
      ))}
      <Button block icon={<PlusOutlined />} onClick={() => { setRows([...rows, [{ key: '', value: '' }]]) }} type='dashed'>
        {t('app.widgets.form.add-item', { label })}
      </Button>
      <div>{toggle}</div>
    </div>
  )
}
