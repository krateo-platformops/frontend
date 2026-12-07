import { Checkbox, Steps, Typography } from 'antd'
import { useEffect, useId, useRef, useState } from 'react'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import { ReviewSummary, type ReviewSummaryProps } from './ReviewSummary'

/**
 * The Review step as the Form shows it (mockup screen 08): what will happen to what, the steps, the
 * "Show defaults" toggle, and the values grouped as the form is. It stays on screen while the form
 * is being sent; only the action bar goes busy.
 */
export const ReviewStep = ({ eyebrow, title, ...summary }: Omit<ReviewSummaryProps, 'showDefaults'> & {
  /** what is being reviewed — the blueprint or kind — or nothing */
  eyebrow?: string | undefined
  /** what will happen to what, e.g. "Create orders-db in team-payments" */
  title: string
}): React.ReactNode => {
  useTranslation()
  const [showDefaults, setShowDefaults] = useState(true)
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const section = useRef<HTMLElement>(null)

  // Entering the review: the form that was in view is gone, so focus moves to what replaced it.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    section.current?.scrollIntoView?.({ block: 'start' })
  }, [])

  return (
    <section aria-labelledby={titleId} className={styles.reviewStep} data-form-review ref={section}>
      <div className={styles.reviewHead}>
        <div className={styles.reviewHeadText}>
          <Typography.Text className={styles.reviewEyebrow} type='secondary'>
            {eyebrow ? t('app.widgets.form.review-eyebrow', { label: eyebrow }) : t('app.widgets.form.review-step')}
          </Typography.Text>
          <Typography.Title className={styles.reviewTitle} id={titleId} level={3} ref={heading} tabIndex={-1}>{title}</Typography.Title>
          <Typography.Paragraph className={styles.reviewSubtitle} type='secondary'>{t('app.widgets.form.review-subtitle')}</Typography.Paragraph>
        </div>
        <div className={styles.reviewAside}>
          <Steps
            className={styles.reviewSteps}
            current={1}
            items={[{ title: t('app.widgets.form.review-step-configure') }, { title: t('app.widgets.form.review-step') }]}
            responsive={false}
            size='small'
          />
          <Checkbox checked={showDefaults} onChange={(event) => { setShowDefaults(event.target.checked) }}>{t('app.widgets.form.review-show-defaults')}</Checkbox>
        </div>
      </div>
      <ReviewSummary {...summary} showDefaults={showDefaults} />
    </section>
  )
}
