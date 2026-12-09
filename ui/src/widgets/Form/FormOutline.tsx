import { Select } from 'antd'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import type { Outline, OutlineItem } from './outlineModel'

/** The class of an outline item's state icon: a ring, a tick, a filled ring or an alert. */
const stateClass = (state: OutlineItem['state']): string => {
  if (state === 'done') { return styles.secDone }
  if (state === 'left') { return styles.secTodo }
  if (state === 'errors') { return styles.secErr }
  return ''
}

/** What an item says on its right: its error count, its required fields left, or its field count. */
const Meta = ({ item }: { item: OutlineItem }): React.ReactNode => {
  if (item.state === 'errors') {
    return <span className={styles.secBadge} data-section-error>{t('app.widgets.form.errors-count', { count: item.errors })}</span>
  }
  if (item.state === 'left') {
    return <span className={styles.secLeft} data-section-left>{t('app.widgets.form.outline-left', { count: item.left })}</span>
  }
  // How many fields it has: for a glance, not a name (the item's accessible name stays its label).
  return item.state === 'plain' && item.fields > 0 ? <span aria-hidden='true' className={styles.secCount}>{item.fields}</span> : null
}

/**
 * The form's map (mockup screen 01): one item per section with its state, and under them how many of
 * the required fields have a value. An item scrolls its section into view; the section in view is
 * marked `aria-current`. On a phone it is a select ("Section 2 of 6") that sticks above the fields.
 */
export const FormOutline = ({ current, onSelect, outline }: { current: string; onSelect: (id: string) => void; outline: Outline }): React.ReactNode => {
  useTranslation()
  const { filled, total } = outline.progress
  const position = Math.max(0, outline.items.findIndex((item) => item.id === current))
  const name = outline.items[position]?.label ?? ''
  return (
    <>
      <nav aria-label={t('app.widgets.form.sections')} className={styles.secNav}>
        <div aria-hidden='true' className={styles.secNavHead}>{t('app.widgets.form.sections')}</div>
        {outline.items.map((item) => (
          <button
            aria-current={current === item.id ? 'true' : undefined}
            className={[styles.secItem, current === item.id ? styles.secActive : '', stateClass(item.state)].filter(Boolean).join(' ')}
            data-outline-state={item.state}
            key={item.id}
            onClick={() => { onSelect(item.id) }}
            type='button'
          >
            <span className={styles.secLabel}>{item.label}</span>
            <Meta item={item} />
          </button>
        ))}
        {total > 0
          ? (
            <div className={styles.secFoot} data-outline-progress>
              {t('app.widgets.form.outline-progress', { filled, total })}
              <div aria-hidden='true' className={styles.secBar}><i style={{ width: `${Math.round((filled / total) * 100)}%` }} /></div>
            </div>
          )
          : null}
      </nav>
      {/* Phone (575px and under): the map is one select that says where you are and jumps. After the nav so Tab
          meets the nav first on a wide screen, where the select is not drawn; CSS puts it first on a phone. */}
      <div className={styles.secPhone}>
        <Select
          aria-label={t('app.widgets.form.sections')}
          className={styles.secPhoneSelect}
          labelRender={() => (
            <span className={styles.secPhoneLabel}>
              <span className={styles.secPhoneName}>{name}</span>
              <span className={styles.secPhoneOf}>{t('app.widgets.form.section-of', { n: position + 1, total: outline.items.length })}</span>
            </span>
          )}
          onChange={onSelect}
          optionRender={(option) => {
            const item = outline.items.find((candidate) => candidate.id === option.value)
            return (
              <span className={styles.secPhoneOption} data-outline-state={item?.state}>
                <span className={styles.secPhoneName}>{option.label}</span>
                {item ? <Meta item={item} /> : null}
              </span>
            )
          }}
          options={outline.items.map((item) => ({ label: item.label, value: item.id }))}
          value={current}
        />
      </div>
    </>
  )
}
