import { Alert, Collapse } from 'antd'
import { useEffect, useRef } from 'react'

import type { ActionFailure } from '../../hooks/actionFailure'
import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import { failureText } from './submitFailure'

/**
 * A submit the cluster (or the network) did not accept, inline above the action bar: a title by
 * status, what to do, and the server's own answer one click away. It says the values are kept,
 * because the form is exactly as the person left it. It replaces the bottom-left toast, which was
 * away from the form and easy to miss; the success toast stays.
 */
export const SubmitFailureAlert = ({ failure }: { failure: ActionFailure }): React.ReactNode => {
  useTranslation()
  const { advice, detailsLabel, raw, retry, title } = failureText(failure)
  const anchor = useRef<HTMLDivElement>(null)
  // A long form puts the action bar below the fold: the answer is brought into view.
  useEffect(() => { anchor.current?.scrollIntoView?.({ block: 'nearest' }) }, [failure])
  return (
    <div ref={anchor}>
      <Alert
        className={styles.failure}
        data-form-failure={failure.kind === 'http' ? failure.status : failure.kind}
        description={(
          <>
            {/* The advice is the server's own text, passed through as it came and perhaps with no final stop, so the
                sentences this form adds are a line of their own and never run on from it. */}
            {advice ? <p className={styles.failureAdvice}>{advice}</p> : null}
            <p className={styles.failureAdvice}>{t('app.widgets.form.failure.kept')}{retry ? ` ${t('app.widgets.form.failure.retry')}` : ''}</p>
            {raw
              ? <Collapse ghost items={[{ children: <pre className={styles.noticeDetails}>{raw}</pre>, key: 'response', label: detailsLabel }]} size='small' />
              : null}
          </>
        )}
        role='alert'
        showIcon
        title={title}
        type='error'
      />
    </div>
  )
}
