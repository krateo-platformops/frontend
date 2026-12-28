import { CloseOutlined, PlusOutlined } from '@ant-design/icons'
import { Form as AntdForm, Button, ConfigProvider } from 'antd'
import type { FormListProps } from 'antd/es/form'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import styles from './Form.module.css'
import { nounsOf } from './MapRowsInput'

/** A column of the grid: one field of the row. */
export interface GridColumn {
  key: string
  label: string
  required: boolean
}

const startsWith = (path: ReadonlyArray<string | number>, prefix: FieldPath): boolean =>
  prefix.every((key, index) => path[index] === key)

/**
 * What is wrong in the grid's cells, one line each, under the grid: "Row 3: Host: Check the format of this value.". The
 * cells draw their error as a red border; the sentence lives here, once, where the eye is after
 * the grid, and not squeezed under a cell a third of the grid wide.
 */
const GridErrors = ({ columns, listPath }: { columns: readonly GridColumn[]; listPath: FieldPath }): React.ReactNode => {
  const form = AntdForm.useFormInstance()
  return (
    <AntdForm.Item noStyle shouldUpdate>
      {() => {
        const problems = form.getFieldsError()
          .filter(({ errors, name }) => errors.length > 0 && startsWith(name, listPath) && typeof name[listPath.length] === 'number')
          .flatMap(({ errors, name }) => errors.map((message) => ({ column: columns.find((each) => each.key === name[listPath.length + 1])?.label, message, row: Number(name[listPath.length]) + 1 })))
        return problems.length
          ? (
            <div className={styles.gridErrors}>
              {problems.map(({ column, message, row }, index) => (
                <p className={styles.gridError} key={index} role='alert'>{t(column ? 'app.widgets.form.grid-cell-error' : 'app.widgets.form.grid-row-error', { column: column ?? '', message, row })}</p>
              ))}
            </div>
          )
          : null
      }}
    </AntdForm.Item>
  )
}

/**
 * An array of objects with a few scalar fields, as an editable grid: a row per item, a column per
 * field, EVERY row in view — what will be sent is what is on the screen, not a title to open. The
 * rows are antd's own `Form.List`, named exactly as the card rows are, so the submitted list, the
 * rules, the attention count and "Go to next" are the same ones. `renderCell` draws a field of a row.
 */
export const ObjectGrid = ({ columns, label, listPath, max, min, name, newRow, renderCell, rules }: {
  columns: readonly GridColumn[]
  label: string
  /** the list's absolute path */
  listPath: FieldPath
  max: number
  min: number
  /** the list's antd name (relative inside an enclosing list row) */
  name: Array<string | number>
  /** the value a row starts from: the item schema's defaults */
  newRow: () => unknown
  renderCell: (key: string, row: number) => React.ReactNode
  rules: NonNullable<FormListProps['rules']>
}): React.ReactNode => {
  useTranslation()
  const { componentDisabled: disabled } = ConfigProvider.useConfig()
  return (
    <AntdForm.List name={name} rules={rules}>
      {(fields, { add, remove }, { errors }) => (
        <div className={styles.listRows}>
          <div className={columns.length > 2 ? `${styles.grid} ${styles.gridWide}` : styles.grid} style={{ '--grid-cols': String(columns.length) } as React.CSSProperties}>
            <div className={styles.gridHead}>
              <span />
              {columns.map((column) => <span key={column.key}>{column.required ? `${column.label} *` : column.label}</span>)}
              <span />
            </div>
            {fields.map((field) => (
              <div className={styles.gridRow} key={field.key}>
                <span className={styles.gridNum}>{field.name + 1}</span>
                {columns.map((column) => (
                  <div className={styles.gridCell} data-label={column.label} key={column.key}>{renderCell(column.key, field.name)}</div>
                ))}
                <Button
                  aria-label={t('app.widgets.form.remove', { name: `${label} ${field.name + 1}` })}
                  disabled={disabled || fields.length <= min}
                  icon={<CloseOutlined />}
                  onClick={() => { remove(field.name) }}
                  size='small'
                  type='text'
                />
              </div>
            ))}
            <div className={styles.gridAdd}>
              <Button disabled={disabled || fields.length >= max} icon={<PlusOutlined />} onClick={() => { add(newRow()) }} size='small' type='link'>
                {fields.length >= max ? t('app.widgets.form.at-most', { label, max }) : t('app.widgets.form.add-noun', { noun: nounsOf(label).one })}
              </Button>
            </div>
          </div>
          <GridErrors columns={columns} listPath={listPath} />
          <AntdForm.ErrorList errors={errors} />
        </div>
      )}
    </AntdForm.List>
  )
}
