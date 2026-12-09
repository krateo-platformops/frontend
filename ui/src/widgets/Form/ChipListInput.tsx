import { CloseOutlined } from '@ant-design/icons'
import { ConfigProvider, Input, Tag } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useState } from 'react'

import { t, useTranslation } from '../../i18n'

import { chipProblem, chipValue, isNumberItem } from './chipRules'
import styles from './Form.module.css'

/**
 * Editor for a list of short strings or numbers: each value is a chip, typed in and added with Enter
 * (or a comma, so a pasted list splits), removed with its ×. Every chip is checked against the item
 * schema as it is added, and one that fails is drawn as an error with its reason as its tooltip; the
 * field's own rule (`chipListRule`) names it under the field and holds the submit.
 *
 * A number chip is sent as a number. Text that is not a number is kept as typed, so the bad chip
 * stays on screen to be removed or retyped, and the rule rejects it — nothing typed is dropped.
 * A value already in the list is not added twice.
 */
export const ChipListInput = ({ id, item, label, onChange, placeholder, value }: {
  id?: string
  item: JSONSchema4
  /** the list's label, which its chips' messages name */
  label: string
  onChange?: (next: Array<string | number> | undefined) => void
  placeholder?: string
  value?: unknown
}): React.ReactNode => {
  useTranslation()
  // The form's `disabled` reaches antd's own controls; the chips' × and the keyboard shortcuts are ours.
  const { componentDisabled: disabled } = ConfigProvider.useConfig()
  const entries = Array.isArray(value) ? value.filter((entry): entry is string | number => typeof entry === 'string' || typeof entry === 'number') : []
  const [draft, setDraft] = useState('')
  const numbers = isNumberItem(item)

  // A list emptied by removing its chips is `[]` for text, as the tags Select it replaces sent; the
  // JSON box a number list was sent nothing for an empty one, and so does this.
  const commit = (next: Array<string | number>) => {
    if (disabled) { return }
    onChange?.(next.length || !numbers ? next : undefined)
  }

  const add = (texts: string[]) => {
    if (disabled) { return }
    const added = texts.map((text) => text.trim()).filter(Boolean).map((text) => chipValue(item, text))
    const fresh = added.filter((entry, at) => !entries.includes(entry) && added.indexOf(entry) === at)
    if (fresh.length) { commit([...entries, ...fresh]) }
    setDraft('')
  }

  return (
    <div className={styles.chips}>
      {entries.map((entry, index) => {
        const problem = chipProblem(label, item, entry)
        return (
          <Tag
            className={styles.chip}
            closable={!disabled}
            closeIcon={<CloseOutlined aria-label={t('app.widgets.form.remove-value', { value: String(entry) })} role='button' />}
            color={problem ? 'error' : undefined}
            data-chip-error={problem ? '' : undefined}
            key={`${index}:${String(entry)}`}
            onClose={(event) => {
              event.preventDefault()
              commit(entries.filter((_, at) => at !== index))
            }}
            title={problem}
          >
            {String(entry)}
          </Tag>
        )
      })}
      <Input
        className={styles.chipInput}
        disabled={disabled}
        id={id}
        inputMode={numbers ? 'decimal' : undefined}
        onBlur={() => { add([draft]) }}
        onChange={(event) => {
          const text = event.target.value
          if (text.includes(',')) {
            add(text.split(','))
          } else {
            setDraft(text)
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            add([draft])
          }
          if (event.key === 'Backspace' && draft === '' && entries.length) { commit(entries.slice(0, -1)) }
        }}
        placeholder={placeholder ?? t(numbers ? 'app.widgets.form.chips-placeholder-number' : 'app.widgets.form.chips-placeholder')}
        value={draft}
        variant='borderless'
      />
    </div>
  )
}
