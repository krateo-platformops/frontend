import { Button } from 'antd'

import { t, useTranslation } from '../../i18n'

import { type AttentionField, firstLabels } from './fieldAttention'
import styles from './Form.module.css'

/**
 * The action bar's status, left of the buttons: how many fields still need the person, the first
 * of their names, and a link that walks them. A polite live region that is always mounted, so a
 * screen reader hears the count change when a submit fails or a field is fixed.
 *
 * `refused` is every one of them a refusal of the cluster: "The cluster refused N values".
 */
export const AttentionStatus = ({ fields, onNext, refused }: { fields: readonly AttentionField[]; onNext: () => void; refused: boolean }): React.ReactNode => {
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
    </div>
  )
}
