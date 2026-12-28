import { Alert, Collapse } from 'antd'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'

import type { ActionFailure, FailureCause } from '../../hooks/actionFailure'
import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import { failureText } from './submitFailure'

/** What stands in the way of a change to a service, one line each; a cause with a link goes to that page of the portal. Only drawn when there are causes, so a form with none needs no router. */
const FailureCauses = ({ causes }: { causes: readonly FailureCause[] }): React.ReactNode => {
  const navigate = useNavigate()

  return (
    <>
      <p className={styles.failureAdvice}>{t('app.common.actions.service.blocked-by')}</p>
      <ul className={styles.failureCauses}>
        {causes.map((cause, index) => (
          <li key={`${cause.label}-${index}`}>
            {cause.path === null
              ? cause.label
              : <a href={cause.path} onClick={(event) => { event.preventDefault(); void navigate(cause.path!) }}>{cause.label}</a>}
            {cause.message ? `: ${cause.message}` : ''}
          </li>
        ))}
      </ul>
    </>
  )
}

/**
 * A submit the cluster (or the network) did not accept, inline above the action bar: a title by
 * status, what to do, and the server's own answer one click away. It says the values are kept,
 * because the form is exactly as the person left it. It replaces the bottom-left toast, which was
 * away from the form and easy to miss; the success toast stays.
 */
export const SubmitFailureAlert = ({ failure }: { failure: ActionFailure }): React.ReactNode => {
  useTranslation()
  const { advice, detailsLabel, help, raw, retry, says, title, tone } = failureText(failure)
  const anchor = useRef<HTMLDivElement>(null)
  const causes = failure.kind === 'http' ? (failure.causes ?? []) : []
  const wait = failure.kind === 'http' && failure.saysWhenToRetry ? failure.retryAfter : undefined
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
            {wait === undefined ? null : <p className={styles.failureAdvice}>{t('app.common.actions.service.retry-after', { seconds: wait })}</p>}
            {causes.length === 0 ? null : <FailureCauses causes={causes} />}
            {says === 'kept' ? null : <p className={styles.failureAdvice}>{t('app.widgets.form.failure.kept')}{retry ? ` ${t('app.widgets.form.failure.retry')}` : ''}</p>}
            {raw || help
              ? (
                <Collapse
                  ghost
                  items={[{
                    children: (
                      <>
                        {/* The action's own help (`errorDetails`) comes first, then the response for whoever needs to quote it. */}
                        {help ? <p className={styles.failureAdvice} data-testid='form-failure-help' style={{ whiteSpace: 'pre-wrap' }}>{help}</p> : null}
                        {raw ? <pre className={styles.noticeDetails}>{raw}</pre> : null}
                      </>
                    ),
                    key: 'response',
                    label: detailsLabel,
                  }]}
                  size='small'
                />
              )
              : null}
          </>
        )}
        role={tone === 'info' ? 'status' : 'alert'}
        showIcon
        title={title}
        type={tone ?? 'error'}
      />
    </div>
  )
}
