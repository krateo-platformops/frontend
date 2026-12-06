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
 * marked `aria-current`. On a phone it is a scrolling row of chips above the fields.
 */
export const FormOutline = ({ current, onSelect, outline }: { current: string; onSelect: (id: string) => void; outline: Outline }): React.ReactNode => {
  useTranslation()
  const { filled, total } = outline.progress
  return (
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
  )
}
