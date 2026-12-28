import { Form as AntdForm } from 'antd'
import type { JSONSchema4 } from 'json-schema'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import { fieldHeader, type Marks } from './fieldPresentation'
import styles from './Form.module.css'
import { text } from './reviewModel'
import { hasValue } from './schemaRules'

const SCALARS = new Set(['boolean', 'integer', 'number', 'string'])

/**
 * A scalar the schema marks `readOnly` (JSON Schema): the person reads it, cannot change it, and the
 * form still sends it. A list or an object keeps its control: what a read-only row of one would be is
 * not settled.
 */
export const isReadOnlyScalar = (node: JSONSchema4): boolean =>
  (node as { readOnly?: unknown }).readOnly === true && typeof node.type === 'string' && SCALARS.has(node.type)

/**
 * The value of a read-only field, as the Review says it. It is the Form.Item's child, so the item still
 * holds the value (it is submitted) and hands it here; nothing here can change it.
 */
export const ReadOnlyValue = ({ id, value }: { id?: string; value?: unknown }): React.ReactNode => {
  useTranslation()
  return (
    <span className={styles.readOnlyValue} data-form-read-only id={id}>
      {hasValue(value) ? text(value) : t('app.widgets.form.review-not-set')}
    </span>
  )
}

/** A read-only field's row: its header, its value, no control and no rules (nothing the person does could satisfy one). */
export const readOnlyItem = (key: string, node: JSONSchema4, path: FieldPath, marks: Marks): React.ReactNode => (
  <AntdForm.Item className={styles.field} colon={false} key={path.join('.')} label={fieldHeader(key, node, false, marks)} labelCol={{ span: 24 }} name={path} wrapperCol={{ span: 24 }}>
    <ReadOnlyValue />
  </AntdForm.Item>
)
