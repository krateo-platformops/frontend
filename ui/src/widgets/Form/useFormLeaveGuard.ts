import { useEffect, useRef } from 'react'

import { type LeaveScope, registerLeaveEntry } from '../../utils/leaveGuard'
import { isSessionEnding } from '../../utils/sessionEnding'
import { isLeaving } from '../../utils/signInSession'

interface Held {
  /** How many values differ right now, read when the question is asked. */
  changed: () => number
  /** The same, as the last render saw it: it decides whether the browser's prompt is armed. */
  count: number
  name: () => string | undefined
  /** Absent when the form offers no draft. */
  saveDraft: (() => boolean) | undefined
  scope: LeaveScope
  verb: () => 'create' | 'update'
}

/**
 * The Form tells the page what it would lose (utils/leaveGuard.ts), for as long as it is mounted. And
 * for the one door the page cannot ask at, closing the tab or reloading, it asks the browser to put
 * its own prompt up: browsers allow that prompt and nothing else there, with a text of their own.
 */
export const useFormLeaveGuard = (held: Held) => {
  const latest = useRef(held)
  useEffect(() => { latest.current = held })
  const offersDraft = held.saveDraft !== undefined

  useEffect(() => registerLeaveEntry({
    changed: () => latest.current.changed(),
    name: () => latest.current.name(),
    saveDraft: offersDraft ? () => latest.current.saveDraft?.() === true : undefined,
    scope: held.scope,
    verb: () => latest.current.verb(),
  }), [held.scope, offersDraft])

  const holdingChanges = held.count > 0
  useEffect(() => {
    if (!holdingChanges) { return undefined }
    const warn = (event: BeforeUnloadEvent) => {
      // Another person signed in and this page is being loaded again for them: the earlier person's form goes with it, and the browser's
      // prompt must not be able to keep it in front of the new one ("Stay"). A sign-out is the
      // same: the session is over by the time the page leaves. The same person leaving otherwise is asked as ever.
      if (isLeaving() || isSessionEnding()) { return }
      event.preventDefault()
      // Older browsers need a value set; none shows this text.
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => { window.removeEventListener('beforeunload', warn) }
  }, [holdingChanges])
}
