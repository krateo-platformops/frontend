import { Button, Tag, Typography } from 'antd'
import type { JSONSchema4 } from 'json-schema'

import { t, useTranslation } from '../../i18n'
import type { SecretPath } from '../../utils/secretFields'

import type { OptionRegistry } from './fieldOptions'
import styles from './Form.module.css'
import { buildReview, type ReviewGroup, type ReviewModel, type ReviewRow } from './reviewModel'

/**
 * The review step's body: the values that WILL be sent, grouped by the form's sections in the form's
 * order, with the fields Agentiko authored marked as such.
 *
 * WHY THE MARK MATTERS. "The agent fills, the human submits" is only a safeguard if the human
 * can tell WHICH values came from the agent. Without it the review reads as the user's own
 * form, and an agent-authored value is approved on the strength of a glance — the reviewer has
 * no way to know which lines deserve a second look. The tag is the difference between review
 * and rubber-stamp.
 *
 * `agentKeys` carries only the keys, never the values: what the agent proposed is already the
 * value on screen, and the mark is about PROVENANCE, not content.
 *
 * Every value is plain text: markup in a value shows as typed.
 */
export interface ReviewSummaryProps {
  agentKeys?: readonly string[]
  /** the Edit links are disabled while the review is being sent */
  busy?: boolean
  /** the fields the form does not show (`propertiesToHide`) */
  hide?: readonly string[] | undefined
  /** the model, when the caller already built it (the action bar reads its counts) */
  model?: ReviewModel
  /** Edit: go back to the form at this section */
  onEdit?: (section: string) => void
  /** the labels option fields showed, keyed by field (see OptionRegistry) */
  optionLabels?: OptionRegistry
  schema?: JSONSchema4
  /** secret fields beyond the schema's own (a composable Form's password Inputs) */
  secretPaths?: readonly SecretPath[]
  showDefaults?: boolean
  values: Record<string, unknown>
}

/** A group's rows with the defaults left out, and a heading left out when nothing stands under it. */
const visibleRows = (rows: readonly ReviewRow[], showDefaults: boolean): ReviewRow[] => {
  const kept = rows.filter((row) => showDefaults || row.kind === 'heading' || !row.isDefault)
  return kept.filter((row, index) => row.kind === 'row' || kept[index + 1]?.kind === 'row')
}

const GroupView = ({ busy, group, onEdit, showDefaults }: { busy: boolean; group: ReviewGroup; onEdit?: ((section: string) => void) | undefined; showDefaults: boolean }) => {
  const rows = visibleRows(group.rows, showDefaults)
  const headingId = `review-group-${group.id}`

  return (
    <section aria-labelledby={headingId} className={styles.reviewGroup} data-review-group={group.id}>
      <header className={styles.reviewGroupHead}>
        <Typography.Title className={styles.reviewGroupTitle} id={headingId} level={4}>
          {group.title}
          {group.agent
            // eslint-disable-next-line no-restricted-syntax -- the product name, which is never translated
            ? <Tag className={styles.agentTag}>Agentiko</Tag>
            : null}
        </Typography.Title>
        {onEdit
          ? <Button aria-label={t('app.widgets.form.review-edit-group', { group: group.title })} disabled={busy} htmlType='button' onClick={() => { onEdit(group.id) }} type='link'>{t('app.widgets.form.review-edit')}</Button>
          : null}
      </header>
      <dl className={styles.reviewRows}>
        {rows.map((row, index) => (row.kind === 'heading'
          ? <div key={index}><dd className={styles.reviewSubheading}>{row.label}</dd></div>
          : (
            <div className={styles.reviewRow} data-default={row.isDefault || undefined} key={index}>
              <dt className={row.indent ? styles.reviewIndented : undefined}>
                {row.label}
                {row.agent
                  // eslint-disable-next-line no-restricted-syntax -- the product name, which is never translated
                  ? <Tag className={styles.agentTag}>Agentiko</Tag>
                  : null}
              </dt>
              <dd>
                <span className={row.isDefault ? styles.reviewDefaultValue : undefined}>{row.value}</span>
                {row.isDefault ? <Tag className={styles.reviewDefaultTag}>{t('app.widgets.form.review-default')}</Tag> : null}
              </dd>
            </div>
          )))}
        {group.unset.length
          ? (
            <div className={`${styles.reviewRow} ${styles.reviewUnset}`}>
              <dt>{group.unset.join(', ')}</dt>
              <dd>{t('app.widgets.form.review-not-set')}</dd>
            </div>
          )
          : null}
        {!rows.length && !group.unset.length
          ? <div><dd className={styles.reviewUnset}>{t('app.widgets.form.review-all-defaults')}</dd></div>
          : null}
      </dl>
    </section>
  )
}

export const ReviewSummary = ({ agentKeys, busy = false, hide, model, onEdit, optionLabels, schema, secretPaths, showDefaults = true, values }: ReviewSummaryProps): React.ReactNode => {
  useTranslation()
  const review = model ?? buildReview({ agentKeys, hide, optionLabels, schema, secretPaths, values })

  return (
    <div className={styles.reviewSummary} data-form-review-groups>
      {review.authored
        ? <Typography.Text className={styles.reviewAgentNote} type='secondary'>{t('app.widgets.form.review-agentiko', { authored: review.authored, total: review.topLevel })}</Typography.Text>
        : null}
      {review.groups.map((group) => <GroupView busy={busy} group={group} key={group.id} onEdit={onEdit} showDefaults={showDefaults} />)}
    </div>
  )
}
