import { Select } from 'antd'
import { useId } from 'react'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import type { Outline, OutlineItem } from './outlineModel'

/** What a section says beside its name: its errors, its required fields left, or that it is done; and how many values in it changed. */
const meta = (item: OutlineItem, changed: number): { err: boolean; text: string } | null => {
  const parts: string[] = []
  if (item.state === 'errors') { parts.push(t('app.widgets.form.errors-count', { count: item.errors })) }
  if (item.state === 'left') { parts.push(t('app.widgets.form.outline-left', { count: item.left })) }
  if (item.state === 'done') { parts.push(t('app.widgets.form.outline-done')) }
  if (changed > 0) { parts.push(t('app.widgets.form.jump-changed', { count: changed })) }
  return parts.length ? { err: item.state === 'errors', text: parts.join(' · ') } : null
}

/**
 * The form's outline where there is no room for one (mockup "Editing in a drawer"): a select of its
 * sections, each saying the state the outline's item does, and a choice scrolls that section into view.
 */
export const JumpTo = ({ changed, current, onSelect, outline }: { changed: ReadonlyMap<string, number>; current: string; onSelect: (id: string) => void; outline: Outline }): React.ReactNode => {
  useTranslation()
  // Its own: two forms on one page (a drawer form over a page form) each show this select.
  const labelId = useId()
  return (
    <div className={styles.jump} data-form-jump>
      <span id={labelId}>{t('app.widgets.form.jump-to')}</span>
      <Select
        aria-labelledby={labelId}
        onChange={onSelect}
        options={outline.items.map((item) => {
          const said = meta(item, changed.get(item.id) ?? 0)
          return {
            label: (
              <span className={styles.jumpOption} data-outline-state={item.state}>
                <span>{item.label}</span>
                {said ? <span className={said.err ? `${styles.jumpMeta} ${styles.jumpMetaErr}` : styles.jumpMeta}>{said.text}</span> : null}
              </span>
            ),
            value: item.id,
          }
        })}
        value={current}
      />
    </div>
  )
}
