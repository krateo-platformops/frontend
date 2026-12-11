import { Select } from 'antd'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import type { GroupState, ReviewGroup } from './reviewModel'

/** What a section holds, in the words the rail and its legend use. */
export const stateText = (group: Pick<ReviewGroup, 'defaults' | 'set' | 'state'>): string => {
  if (group.state === 'set') { return t('app.widgets.form.review-counts', { defaults: group.defaults, set: group.set }) }
  if (group.state === 'defaults') { return t('app.widgets.form.review-rail-defaults', { count: group.defaults }) }
  return t('app.widgets.form.review-rail-none')
}

const Dot = ({ state }: { state: GroupState }) => <span aria-hidden='true' className={`${styles.reviewDot} ${styles[`reviewDot_${state}`] ?? ''}`} data-review-dot={state} />

/**
 * The Review's map, as the Configure step has one: a section per item, marked by what it holds (your
 * values, defaults only, nothing set), a click brings it into view. In a narrow form it is a select.
 */
export const ReviewRail = ({ current, groups, onSelect }: { current: string; groups: readonly ReviewGroup[]; onSelect: (id: string) => void }): React.ReactNode => {
  useTranslation()
  return (
    <>
      <nav aria-label={t('app.widgets.form.sections')} className={styles.reviewNav}>
        <div aria-hidden='true' className={styles.secNavHead}>{t('app.widgets.form.sections')}</div>
        {groups.map((group) => (
          <button
            aria-current={current === group.id ? 'true' : undefined}
            className={current === group.id ? `${styles.reviewNavItem} ${styles.secActive}` : styles.reviewNavItem}
            data-review-nav-state={group.state}
            key={group.id}
            onClick={() => { onSelect(group.id) }}
            type='button'
          >
            <Dot state={group.state} />
            <span className={styles.reviewNavText}>
              <span>{group.title}</span>
              <small>{stateText(group)}</small>
            </span>
          </button>
        ))}
        <div className={styles.reviewKey}>
          <div><Dot state='set' />{t('app.widgets.form.review-key-set')}</div>
          <div><Dot state='defaults' />{t('app.widgets.form.review-key-defaults')}</div>
          <div><Dot state='none' />{t('app.widgets.form.review-key-none')}</div>
        </div>
      </nav>
      <div className={styles.reviewPhone}>
        <Select
          aria-label={t('app.widgets.form.sections')}
          className={styles.secPhoneSelect}
          onChange={onSelect}
          options={groups.map((group) => ({ label: <span className={styles.secPhoneOption}><span className={styles.secPhoneName}>{group.title}</span><span className={styles.secPhoneOf}>{stateText(group)}</span></span>, value: group.id }))}
          value={current}
        />
      </div>
    </>
  )
}
