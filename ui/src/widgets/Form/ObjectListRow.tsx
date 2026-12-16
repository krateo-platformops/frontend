import { ArrowDownOutlined, ArrowUpOutlined, CloseOutlined, DownOutlined, RightOutlined } from '@ant-design/icons'
import { Form as AntdForm, Button, Card, Space } from 'antd'
import { useState } from 'react'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import styles from './Form.module.css'

const startsWith = (path: Array<string | number>, prefix: Array<string | number>): boolean =>
  prefix.every((key, index) => path[index] === key)

/**
 * One row of a list of objects: a Card titled by the row's title field ("Hosts 2 · api.example.com")
 * that collapses to that title. Collapsed, its fields stay mounted — they validate and submit —
 * and a row holding a validation error opens itself, so an error is never hidden.
 */
export const ObjectListRow = ({ children, fixed, flat, index, label, listPath, move, onRemove, removable, startCollapsed, titleKey }: {
  children: React.ReactNode
  /** a row of a fixed list is named by its title alone, with no number and no Remove */
  fixed?: boolean
  /** the row's one field sits in its header: nothing folds, so there is no toggle and no body */
  flat?: boolean
  index: number
  label: string
  listPath: FieldPath
  /** Move up and Move down, when the list is reorderable; `last` says whether Move down is spent */
  move?: { down: () => void; last: boolean; up: () => void }
  onRemove: () => void
  removable: boolean
  startCollapsed: boolean
  titleKey?: string
}): React.ReactNode => {
  useTranslation()
  const form = AntdForm.useFormInstance()
  const [collapsed, setCollapsed] = useState(startCollapsed)
  const rowPath = [...listPath, index]
  const title = AntdForm.useWatch((values: unknown) => {
    if (!titleKey) { return undefined }
    const row = rowPath.reduce<unknown>((at, key) => (at && typeof at === 'object' ? (at as Record<string | number, unknown>)[key] : undefined), values)
    const value = titleKey.split('.').reduce<unknown>((at, key) => (at && typeof at === 'object' ? (at as Record<string, unknown>)[key] : undefined), row)
    return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined
  }, { form, preserve: true })
  const name = `${label} ${index + 1}`
  const shownName = fixed && title ? '' : name

  return (
    <AntdForm.Item noStyle shouldUpdate>
      {() => {
        const hasError = form.getFieldsError().some(({ errors, name: at }) => errors.length > 0 && startsWith(at, rowPath))
        const open = !collapsed || hasError
        return (
          <Card
            classNames={{ extra: styles.listRowExtra }}
            extra={(
              <Space size='small'>
                {flat ? <span className={styles.listRowFlatField}>{children}</span> : null}
                {move ? (
                  <>
                    <Button aria-label={t('app.widgets.form.move-up', { name: title ?? name })} disabled={index === 0} icon={<ArrowUpOutlined />} onClick={move.up} size='small' type='text' />
                    <Button aria-label={t('app.widgets.form.move-down', { name: title ?? name })} disabled={move.last} icon={<ArrowDownOutlined />} onClick={move.down} size='small' type='text' />
                  </>
                ) : null}
                {fixed ? null : (
                  <Button
                    aria-label={t('app.widgets.form.remove', { name })}
                    disabled={!removable}
                    icon={<CloseOutlined />}
                    onClick={onRemove}
                    size='small'
                    type='text'
                  />
                )}
              </Space>
            )}
            size='small'
            title={flat ? (
              <span className={`${styles.listRowToggle} ${styles.listRowStatic}`}>
                {shownName ? <span>{shownName}</span> : null}
                {title ? <span className={styles.listRowName}>{title}</span> : null}
              </span>
            ) : (
              <button
                aria-expanded={open}
                className={styles.listRowToggle}
                onClick={() => { setCollapsed(open) }}
                type='button'
              >
                {open ? <DownOutlined /> : <RightOutlined />}
                {shownName ? <span>{shownName}</span> : null}
                {title ? <span className={fixed ? styles.listRowName : styles.listRowTitle}>{title}</span> : null}
              </button>
            )}
          >
            {flat ? null : <div style={open ? undefined : { display: 'none' }}>{children}</div>}
          </Card>
        )
      }}
    </AntdForm.Item>
  )
}
