import { Button, Typography } from 'antd'
import { useEffect, useId, useRef, useState } from 'react'

import { t, useTranslation } from '../../i18n'

import type { ChangeModel, ChangeRow } from './changeModel'
import styles from './Form.module.css'

/** One value, old to new: what it was struck through, an arrow, what it is. A value that had none says only what it is. */
const Diff = ({ row }: { row: ChangeRow }): React.ReactNode => {
  const gone = t('app.widgets.form.review-not-set')
  if (row.before === undefined) {
    return <ins>{row.after}</ins>
  }
  return (
    <span className={styles.diff}>
      <del>{row.before}</del>
      <span aria-hidden='true' className={styles.diffArrow}>→</span>
      <ins>{row.after ?? gone}</ins>
    </span>
  )
}

/**
 * The Review of an edit in a drawer (mockup "Editing in a drawer"): only what changes, each value old
 * to new, with "Show unchanged" one click away. The rest of the values then follow, as they are.
 */
export const ChangeReview = ({ model }: { model: ChangeModel }): React.ReactNode => {
  useTranslation()
  const [showUnchanged, setShowUnchanged] = useState(false)
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)

  // Entering the review: the form that was in view is gone, so focus moves to what replaced it.
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])

  const rows = model.rows.filter((row) => row.changed || showUnchanged)
  // The changes first, then the values that stay: a reader scanning the card meets what matters first.
  const ordered = [...rows.filter((row) => row.changed), ...rows.filter((row) => !row.changed)]

  return (
    <section aria-labelledby={titleId} className={styles.changeReview} data-form-change-review data-form-review>
      {/* a card's heading row inside its frame, not a screen header (ScreenHeader's job), as the review groups' */}
      <div className={styles.changeHead}>
        <Typography.Title className={styles.changeTitle} id={titleId} level={4} ref={heading} tabIndex={-1}>
          {t('app.widgets.form.changes-count', { count: model.changed })}
        </Typography.Title>
        {model.unchanged > 0
          ? (
            <Button aria-expanded={showUnchanged} htmlType='button' onClick={() => { setShowUnchanged((shown) => !shown) }} size='small' type='link'>
              {t(showUnchanged ? 'app.widgets.form.hide-unchanged' : 'app.widgets.form.show-unchanged', { count: model.unchanged })}
            </Button>
          )
          : null}
      </div>
      <dl className={styles.changeRows}>
        {ordered.map((row) => (
          <div className={row.changed ? styles.changeRow : `${styles.changeRow} ${styles.changeRowSame}`} data-change={row.changed ? 'changed' : 'same'} key={row.path.join('.')}>
            <dt>{row.label}</dt>
            <dd>{row.changed ? <Diff row={row} /> : row.after}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
