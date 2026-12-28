import { Button, Space, Typography } from 'antd'

import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'

interface ReviewButtonsProps {
  /** the write is on its way: Back is disabled and the primary goes busy */
  busy: boolean
  buttonConfig?: WidgetType['spec']['widgetData']['buttonConfig']
  /** how many fields the Review leaves at their defaults and how many it sets; none draws no count */
  counts: { defaults: number; set: number } | null
  /** the primary is drawn as danger (a destructive submit) */
  danger?: boolean
  /** back from the Review to the fields */
  onBack: () => void
  /** send what the Review shows */
  onSubmit: () => void
  /** the primary button's text */
  primaryLabel: React.ReactNode
  /** the send is blocked (pristine, typed confirmation, or `submitDisabled` from the data) */
  submitDisabled?: boolean
}

/** The action row under a form's Review: how many values it sets, then Back and the primary. */
export const ReviewButtons = ({ busy, buttonConfig, counts, danger, onBack, onSubmit, primaryLabel, submitDisabled }: ReviewButtonsProps) => {
  useTranslation()
  return (
    <div className={styles.actionRow}>
      <div className={styles.actionLeft}>
        {counts
          ? <Typography.Text className={styles.reviewCounts} data-form-review-counts type='secondary'>{t('app.widgets.form.review-counts', { defaults: counts.defaults, set: counts.set })}</Typography.Text>
          : null}
      </div>
      <Space>
        <Button disabled={busy} htmlType='button' onClick={onBack} type='default'>
          {buttonConfig?.reviewBack?.label || t('app.widgets.form.back')}
        </Button>
        <Button
          danger={danger || undefined}
          disabled={submitDisabled || undefined}
          htmlType='button'
          loading={busy}
          onClick={onSubmit}
          type='primary'
        >
          {primaryLabel}
        </Button>
      </Space>
    </div>
  )
}
