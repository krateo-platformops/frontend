import { SubnodeOutlined } from '@ant-design/icons'
import { Form as AntdForm, Collapse, Tag } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useContext, useMemo } from 'react'

import { t, useTranslation } from '../../i18n'

import type { FieldPath } from './fieldDependencies'
import styles from './Form.module.css'
import { SchemaRootContext } from './schemaRoot'
import { type SettingChip, settingChip } from './settingsSummary'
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
export const OptionalFold = ({ children, entries, onChange, open, scope }: {
  children: React.ReactNode
  entries: ReadonlyArray<[string, JSONSchema4]>
  onChange: (keys: string[]) => void
  open: string[]
  /** the absolute path of the object the settings belong to */
  scope: FieldPath
}): React.ReactNode => {
  useTranslation()
  const form = AntdForm.useFormInstance()
  const values = AntdForm.useWatch(scope, { form, preserve: true }) as unknown
  const root = useContext(SchemaRootContext)
  const { options: registry } = useContext(FormRefsContext)
  const defaults = useMemo(() => (root ? getDefaultsFromSchema(root.schema) : {}), [root])
  // `values` is the object the settings belong to; the chips read it at the field's path inside it.
  const chips = entries.map(([key, node]) => settingChip({ defaults, key, node, path: [...scope, key], registry, values: scope.length ? nest(scope, values) : values }))
  const { more, shown } = shownChips(chips)
  return (
    <Collapse
      activeKey={open}
      className={styles.optionalFold}
      items={[{
        children,
        forceRender: true,
        key: 'advanced',
        label: (
          <span className={styles.foldSummary}>
            <span className={styles.foldCount}>{t('app.widgets.form.optional-settings', { count: entries.length })}</span>
            <span className={styles.foldChips}>
              {shown.map((chip) => <Tag className={chip.changed ? `${styles.foldChip} ${styles.foldChipChanged}` : styles.foldChip} key={chip.key}>{chip.text}</Tag>)}
              {more > 0 ? <Tag className={styles.foldChip}>{t('app.widgets.form.optional-more', { count: more })}</Tag> : null}
            </span>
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
