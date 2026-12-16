import { useEffect, useState } from 'react'

import type { ActionFailure } from '../../hooks/actionFailure'
import { t, useTranslation } from '../../i18n'

import styles from './Form.module.css'
import type { PostAnswer } from './postOutcome'

/** `submitCooldown`: how long the submit button rests after a write is accepted; `seconds` absent = only a server-asked wait rests it. */
export interface SubmitCooldown { seconds?: number | undefined }

const TICK_MS = 250

/**
 * A Form's submit cooldown, client-side only (a reload ends it). It starts when a submit is accepted
 * (for `seconds`, if the CR gives them) and when the server answers 429 with a Retry-After (for the
 * seconds it asks); until it ends the primary button is disabled and the action bar says how long is
 * left. Without `submitCooldown` every function here does nothing and `remaining` is 0.
 */
export const useSubmitCooldown = (spec: SubmitCooldown | undefined) => {
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const start = (seconds: number | undefined) => {
    if (!spec || !seconds || !(seconds > 0)) { return }
    const at = Date.now()
    setNow(at)
    setUntil(at + (seconds * 1000))
  }
  useEffect(() => {
    if (until <= Date.now()) { return undefined }
    const timer = setInterval(() => { setNow(Date.now()) }, TICK_MS)
    return () => { clearInterval(timer) }
  }, [until])

  const remaining = Math.max(0, Math.ceil((until - now) / 1000))
  const asked = (status: number, retryAfter: number | undefined) => (status === 429 ? retryAfter : undefined)
  return {
    /** an allow-listed post was answered */
    onAnswer: (answer: PostAnswer) => {
      if (answer.status >= 200 && answer.status < 300) { start(spec?.seconds) }
      start(asked(answer.status, answer.retryAfter))
    },
    remaining,
    /** a write was refused or failed: a 429 that asks for a wait starts the cooldown, then `next` shows the failure */
    wrapFailed: <R,>(next: (failure: ActionFailure) => R) => (failure: ActionFailure): R => {
      if (failure.kind === 'http') { start(asked(failure.status, failure.retryAfter)) }
      return next(failure)
    },
    /** a write was accepted: the cooldown starts, then `next` runs */
    wrapSucceeded: (next: () => void) => () => {
      start(spec?.seconds)
      next()
    },
  }
}

/** The action bar's reason for the disabled primary button, counting down; nothing when it is free. */
export const CooldownStatus = ({ remaining }: { remaining: number }): React.ReactNode => {
  useTranslation()
  if (remaining <= 0) { return null }
  return <span aria-live='off' className={styles.cooldown} data-form-cooldown>{t('app.widgets.form.cooldown-wait', { count: remaining })}</span>
}
