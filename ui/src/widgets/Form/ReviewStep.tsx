import { Segmented, Typography } from 'antd'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import { buildReview } from './reviewModel'
import { ReviewRail } from './ReviewRail'
import { ReviewSummary, type ReviewSummaryProps } from './ReviewSummary'

/** Which values the review lists: the ones the person set, or every one (defaults marked). */
export type ReviewFilter = 'all' | 'yours'

/**
 * The Review step as the Form shows it: what will happen to what, how many values that is (the same
 * numbers the action bar counts), the sections as the form has them with a map beside them, and a
 * switch between the person's own values and all of them. The page's stepper already says this is the
 * last step, so the Review draws none of its own. It stays on screen while the form is being sent;
 * only the action bar goes busy.
 */
export const ReviewStep = ({ eyebrow, title, version, ...summary }: Omit<ReviewSummaryProps, 'showDefaults'> & {
  /** what is being reviewed — the blueprint or kind — or nothing */
  eyebrow?: string | undefined
  /** what will happen to what, e.g. "Create orders-db in team-payments" */
  title: string
  /** the version of what is being reviewed, when the form knows it */
  version?: string | undefined
}): React.ReactNode => {
  useTranslation()
  const [filter, setFilter] = useState<ReviewFilter>('all')
  const titleId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const section = useRef<HTMLElement>(null)
  const { agentKeys, hide, model: given, optionLabels, schema, secretPaths, values } = summary
  const model = useMemo(() => given ?? buildReview({ agentKeys, hide, optionLabels, schema, secretPaths, values }), [given, agentKeys, hide, optionLabels, schema, secretPaths, values])
  const [current, setCurrent] = useState(model.groups[0]?.id ?? '')

  // Entering the review: the form that was in view is gone, so focus moves to what replaced it.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    section.current?.scrollIntoView?.({ block: 'start' })
  }, [])

  const goTo = (id: string) => {
    setCurrent(id)
    const target = [...(section.current?.querySelectorAll<HTMLElement>('[data-review-group]') ?? [])].find((node) => node.dataset.reviewGroup === id)
    target?.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  }

  // What is being reviewed, never the step: the stepper and the title already say "Review". With no name there is no eyebrow.
  let eyebrowText: string | undefined
  if (eyebrow) { eyebrowText = version ? t('app.widgets.form.review-eyebrow-version', { label: eyebrow, version }) : t('app.widgets.form.review-eyebrow', { label: eyebrow }) }
  const mapped = model.groups.length > 1

  return (
    <section aria-labelledby={titleId} className={styles.reviewStep} data-form-review ref={section}>
      <div className={styles.reviewHead}>
        <div className={styles.reviewHeadText}>
          {eyebrowText ? <Typography.Text className={styles.reviewEyebrow} type='secondary'>{eyebrowText}</Typography.Text> : null}
          <Typography.Title className={styles.reviewTitle} id={titleId} level={3} ref={heading} tabIndex={-1}>{title}</Typography.Title>
          <Typography.Paragraph className={styles.reviewSubtitle} type='secondary'>{t('app.widgets.form.review-subtitle')}</Typography.Paragraph>
          <ul aria-label={t('app.widgets.form.review-facts')} className={styles.reviewFacts} data-form-review-facts>
            <li className={styles.reviewFact}>{t('app.widgets.form.review-fact-set', { count: model.set })}</li>
            <li className={styles.reviewFact}>{t('app.widgets.form.review-fact-defaults', { count: model.defaults })}</li>
            {model.unset ? <li className={styles.reviewFact}>{t('app.widgets.form.review-fact-unset', { count: model.unset })}</li> : null}
          </ul>
        </div>
        <Segmented<ReviewFilter>
          aria-label={t('app.widgets.form.review-filter')}
          onChange={setFilter}
          options={[{ label: t('app.widgets.form.review-filter-yours'), value: 'yours' }, { label: t('app.widgets.form.review-filter-all'), value: 'all' }]}
          value={filter}
        />
      </div>
      <div className={mapped ? styles.reviewBody : styles.reviewBodyFlat}>
        {mapped ? <ReviewRail current={current} groups={model.groups} onSelect={goTo} /> : null}
        <ReviewSummary {...summary} model={model} showDefaults={filter === 'all'} />
      </div>
    </section>
  )
}
