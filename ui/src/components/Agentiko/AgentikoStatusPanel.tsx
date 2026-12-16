/**
 * The rail's status panel while the agent cannot be used (licensed, but connecting, refused for this user, or not
 * answering). One panel names which of the three it is and what to do, in a live region so a change (connecting
 * to not reachable, not reachable to back) is announced, with "Check again" so nobody waits for the window to be
 * focused. Nothing else in the portal needs the agent, and the panel says so.
 *
 * HTTP codes are shown in plain words with the code in brackets, never as raw text.
 */
import { useEffect, useRef, useState } from 'react'
import { CopyToClipboard } from 'react-copy-to-clipboard-ts'

import { getLocale, useTranslation } from '../../i18n'

import styles from './AgentikoRail.module.css'
import type { AvailabilityCause } from './availability'

export interface StatusPanelState {
  cause: AvailabilityCause | null
  checkedAt: Date | undefined
  recheck: () => void
  rechecking: boolean
  status: number | undefined
}

/** HH:MM in the viewer's language. */
const clock = (at: Date | undefined): string => (at ? new Intl.DateTimeFormat(getLocale(), { hour: '2-digit', minute: '2-digit' }).format(at) : '')

const StatusPanel = ({ state }: { state: StatusPanelState }) => {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const { cause, checkedAt, recheck, rechecking, status } = state
  const time = clock(checkedAt)
  const code = status === undefined ? '' : ` (HTTP ${status})`
  if (cause === null) { return null }

  const title = {
    connecting: t('app.agentiko.status.connecting.title'),
    'not-permitted': t('app.agentiko.status.not-permitted.title'),
    unreachable: t('app.agentiko.status.unreachable.title'),
  }[cause]
  const body = {
    connecting: t('app.agentiko.status.connecting.body'),
    'not-permitted': t('app.agentiko.status.not-permitted.body', { code }),
    unreachable: t('app.agentiko.status.unreachable.body', { code, time }),
  }[cause]
  const note = t('app.agentiko.status.not-permitted.note', { code, time })

  return (
    <div className={`${styles.apStatus} ${cause === 'not-permitted' ? styles.apStatusRed : ''} ${cause === 'connecting' ? styles.apStatusQuiet : ''}`} data-testid='agentiko-unavailable' id='agentiko-status-panel' tabIndex={-1}>
      <b className={styles.apStatusTitle}>{title}</b>
      <p className={styles.apStatusBody}>{body}</p>
      <div className={styles.apStatusActions}>
        {cause === 'not-permitted' ? (
          <CopyToClipboard onCopy={() => { setCopied(true) }} text={note}>
            <button className={styles.apStatusBtn} type='button'>{copied ? t('app.agentiko.status.not-permitted.copied') : t('app.agentiko.status.not-permitted.copy')}</button>
          </CopyToClipboard>
        ) : null}
        {cause === 'connecting' ? null : (
          <button aria-busy={rechecking} className={styles.apStatusBtn} disabled={rechecking} onClick={recheck} type='button'>
            {rechecking ? t('app.agentiko.status.checking-again') : t('app.agentiko.status.check-again')}
          </button>
        )}
      </div>
      {cause !== 'connecting' && time ? <p className={styles.apStatusMeta}>{t('app.agentiko.status.last-checked', { time })}</p> : null}
      {cause !== 'connecting' ? (
        <p className={styles.apStatusFree} data-testid='agentiko-status-free'>
          <b>{t('app.agentiko.status.free.title')}</b> {t('app.agentiko.status.free.body')}
        </p>
      ) : null}
    </div>
  )
}

/**
 * The live region the panel sits in. It is always in the page, so what it announces is a CHANGE: the panel
 * appearing, its cause changing, and, once the agent is usable again after a failure, one quiet sentence.
 */
const AgentikoStatusPanel = ({ state }: { state: StatusPanelState | null }) => {
  const { t } = useTranslation()
  const failed = useRef(false)
  const [recovered, setRecovered] = useState(false)
  const cause = state?.cause ?? null
  useEffect(() => {
    if (cause !== null && cause !== 'connecting') {
      failed.current = true
      setRecovered(false)
    } else if (cause === null && failed.current) {
      failed.current = false
      setRecovered(true)
    }
  }, [cause])
  // A context built without a probe and with a usable agent has nothing to say, so it draws nothing at all.
  if (state === null) { return null }

  return (
    <div aria-live='polite' className={styles.apStatusHost} role='status'>
      <StatusPanel state={state} />
      {state.cause === null && recovered ? <p className={styles.apStatusBack}>{t('app.agentiko.status.back')}</p> : null}
    </div>
  )
}

export default AgentikoStatusPanel
