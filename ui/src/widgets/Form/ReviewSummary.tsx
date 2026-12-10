import { DownOutlined, RightOutlined } from '@ant-design/icons'
import { Button, Tag, Typography } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useId, useState } from 'react'

import { t, useTranslation } from '../../i18n'
import type { SecretPath } from '../../utils/secretFields'

import type { OptionRegistry } from './fieldOptions'
import styles from './Form.module.css'
import { buildReview, type ReviewGroup, type ReviewModel, type ReviewRow, type UnsetField } from './reviewModel'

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

// eslint-disable-next-line no-restricted-syntax -- the product name, which is never translated
const AgentTag = () => <Tag className={styles.agentTag}>Agentiko</Tag>

/** Up to this many unset fields, a section that has values names them on one line; more fold. */
const INLINE_UNSET = 6

/** The unset fields grouped by the objects they sit in, in schema order: a name is never alone, its parents say whose it is. */
export const groupUnset = (fields: readonly UnsetField[]): Array<{ fields: UnsetField[]; parents: string[]; path: string }> => {
  const groups = new Map<string, { fields: UnsetField[]; parents: string[]; path: string }>()
  for (const field of fields) {
    const key = field.path.split('.').slice(0, -1).join('.')
    const found = groups.get(key)
    if (found) {
      found.fields.push(field)
    } else {
      groups.set(key, { fields: [field], parents: field.parents, path: key })
    }
  }
  return [...groups.values()]
}

const UnsetList = ({ fallback, fields }: { fallback: string; fields: readonly UnsetField[] }) => (
  <div className={styles.reviewUnsetList} data-review-unset-list>
    {groupUnset(fields).map((group) => (
      <div className={styles.reviewUnsetGroup} data-review-unset-group={group.path} key={group.path}>
        <div className={styles.reviewUnsetGroupHead}>
          <span>{group.parents.length ? group.parents.join(' › ') : fallback}</span>
          {group.path ? <code className={styles.reviewPath}>{group.path}</code> : null}
        </div>
        {group.fields.map((field) => (
          <div className={styles.reviewUnsetLeaf} key={field.path}>
            <span>{field.label}</span>
            <span className={styles.reviewNotSet}>{t('app.widgets.form.review-not-set')}</span>
            <code className={styles.reviewPath}>{field.path}</code>
          </div>
        ))}
      </div>
    ))}
  </div>
)

const EditLink = ({ busy, group, onEdit }: { busy: boolean; group: ReviewGroup; onEdit?: ((section: string) => void) | undefined }) => (onEdit
  ? <Button aria-label={t('app.widgets.form.review-edit-group', { group: group.title })} disabled={busy} htmlType='button' onClick={() => { onEdit(group.id) }} type='link'>{t('app.widgets.form.review-edit')}</Button>
  : null)

/** A section nothing was set in: one line, the blueprint's defaults apply, and its fields a click away, grouped by parent. */
const FoldedGroup = ({ busy, group, onEdit }: { busy: boolean; group: ReviewGroup; onEdit?: ((section: string) => void) | undefined }) => {
  const [open, setOpen] = useState(false)
  const headingId = `review-group-${group.id}`
  const listId = useId()
  return (
    <section aria-labelledby={headingId} className={styles.reviewFolded} data-review-group={group.id} data-review-state='none'>
      <div className={styles.reviewFoldedHead}>
        <Button aria-controls={listId} aria-expanded={open} className={styles.reviewFoldToggle} htmlType='button' onClick={() => { setOpen((was) => !was) }} type='text'>
          {open ? <DownOutlined aria-hidden='true' /> : <RightOutlined aria-hidden='true' />}
          <Typography.Text id={headingId} strong>{group.title}</Typography.Text>
          <Typography.Text type='secondary'>{t('app.widgets.form.review-folded', { count: group.unsetFields.length })}</Typography.Text>
        </Button>
        <span className={styles.reviewFoldAction}>{open ? t('app.widgets.form.review-hide-fields') : t('app.widgets.form.review-show-fields')}</span>
        <EditLink busy={busy} group={group} onEdit={onEdit} />
      </div>
      <div hidden={!open} id={listId}>
        {open ? <UnsetList fallback={group.title} fields={group.unsetFields} /> : null}
      </div>
    </section>
  )
}

const GroupView = ({ busy, group, onEdit, showDefaults }: { busy: boolean; group: ReviewGroup; onEdit?: ((section: string) => void) | undefined; showDefaults: boolean }) => {
  const [more, setMore] = useState(false)
  const moreId = useId()
  if (group.state === 'none') { return <FoldedGroup busy={busy} group={group} onEdit={onEdit} /> }
  const rows = visibleRows(group.rows, showDefaults)
  const headingId = `review-group-${group.id}`
  const inline = group.unsetFields.length <= INLINE_UNSET && group.unsetFields.every((field) => field.parents.length === 0)

  return (
    <section aria-labelledby={headingId} className={styles.reviewGroup} data-review-group={group.id} data-review-state={group.state}>
      {/* a section's heading row inside the group's frame, not a screen header (ScreenHeader's job) */}
      <div className={styles.reviewGroupHead}>
        <Typography.Title className={styles.reviewGroupTitle} id={headingId} level={4}>
          {group.title}
          {group.agent ? <AgentTag /> : null}
        </Typography.Title>
        <Typography.Text className={styles.reviewGroupCounts} type='secondary'>{t('app.widgets.form.review-counts', { defaults: group.defaults, set: group.set })}</Typography.Text>
        <EditLink busy={busy} group={group} onEdit={onEdit} />
      </div>
      <dl className={styles.reviewRows}>
        {rows.map((row, index) => (row.kind === 'heading'
          ? <div key={index}><dd className={styles.reviewSubheading}>{row.label}</dd></div>
          : (
            <div className={styles.reviewRow} data-default={row.isDefault || undefined} key={index}>
              <dt className={row.indent ? styles.reviewIndented : undefined}>
                <span>{row.label}</span>
                {row.agent ? <AgentTag /> : null}
                <code className={styles.reviewPath}>{row.path}</code>
              </dt>
              <dd>
                <span className={row.isDefault ? styles.reviewDefaultValue : undefined}>{row.value}</span>
                {row.isDefault ? <Tag className={styles.reviewDefaultTag}>{t('app.widgets.form.review-default')}</Tag> : null}
              </dd>
            </div>
          )))}
        {group.unsetFields.length && inline
          ? (
            <div className={`${styles.reviewRow} ${styles.reviewUnset}`}>
              <dt>{group.unset.join(', ')}</dt>
              <dd>{t('app.widgets.form.review-not-set')}</dd>
            </div>
          )
          : null}
        {!rows.length && !group.unsetFields.length
          ? <div><dd className={styles.reviewUnset}>{t('app.widgets.form.review-all-defaults')}</dd></div>
          : null}
      </dl>
      {group.unsetFields.length && !inline
        ? (
          <div className={styles.reviewUnsetMore}>
            <Button aria-controls={moreId} aria-expanded={more} htmlType='button' onClick={() => { setMore((was) => !was) }} type='link'>
              {t(more ? 'app.widgets.form.review-hide-unset' : 'app.widgets.form.review-show-unset', { count: group.unsetFields.length })}
            </Button>
            <div hidden={!more} id={moreId}>{more ? <UnsetList fallback={group.title} fields={group.unsetFields} /> : null}</div>
          </div>
        )
        : null}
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
