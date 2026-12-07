import { CheckOutlined } from '@ant-design/icons'
import { Button } from 'antd'

import { getLocale, t, useTranslation } from '../../i18n'

import { type AttentionField, firstLabels } from './fieldAttention'
import styles from './Form.module.css'

/** "Database name and Storage size": the first three, said as a list, with "+N" for the rest. */
const leftNames = (labels: readonly string[], max = 3): string => {
  const list = new Intl.ListFormat(getLocale(), { type: 'conjunction' }).format(labels.slice(0, max))
  return labels.length > max ? `${list} +${labels.length - max}` : list
}

/**
 * The action bar's status, left of the buttons: how many fields still need the person, the first
 * of their names, and a link that walks them. A polite live region that is always mounted, so a
 * screen reader hears the count change when a submit fails or a field is fixed.
 *
 * `refused` is every one of them a refusal of the cluster: "The cluster refused N values".
 */
export const AttentionStatus = ({ allFilled = false, changed = 0, fields, left = [], onNext, refused }: { allFilled?: boolean; changed?: number; fields: readonly AttentionField[]; left?: readonly string[]; onNext: () => void; refused: boolean }): React.ReactNode => {
  useTranslation()
  const count = fields.length
  return (
    <div aria-live='polite' className={styles.attention} data-form-attention role='status'>
      {count > 0
        ? (
          <>
            <span className={styles.attentionCount}>
              {refused ? t('app.widgets.form.attention.refused', { count }) : t('app.widgets.form.attention.count', { count })}
            </span>
            <span className={styles.attentionNames}>{firstLabels(fields)}</span>
            <Button className={styles.attentionNext} onClick={onNext} size='small' type='link'>
              {refused || count === 1 ? t('app.widgets.form.attention.go-to-it') : t('app.widgets.form.attention.go-to-next')}
            </Button>
          </>
        )
        : null}
      {count === 0 && left.length > 0
        ? (
          <>
            <span className={styles.leftCount}>{t('app.widgets.form.attention.left', { count: left.length })}</span>
            <span className={styles.attentionNames}>{`${leftNames(left)}.${changed > 0 ? ' ·' : ''}`}</span>
          </>
        )
        : null}
      {count === 0 && left.length === 0 && allFilled
        ? <span className={styles.filledStatus}><CheckOutlined aria-hidden />{t('app.widgets.form.attention.all-filled')}{changed > 0 ? <span aria-hidden>·</span> : null}</span>
        : null}
      {count === 0 && changed > 0
        ? <span className={styles.changedStatus}>{t('app.widgets.form.attention.changed', { count: changed })}</span>
        : null}
    </div>
  )
}
