import { useCallback, useEffect, useRef, useState } from 'react'

import type { AuthModeType, AuthResponseType } from '../../pages/Login/Login.types'
import { startSocialSignIn } from '../../pages/Login/SocialLogin/SocialLogin'

import { openResumeWindow, type ResumeBusy, type ResumeSession } from './resumeWindow'

/** Where the sign-in in a window stands, for the dialog to say: nothing started, waiting for the window, or why it did not finish. */
export type ResumeWindowState = 'blocked' | 'closed' | 'failed' | 'idle' | 'second-step' | 'waiting'

/** How each way the window can end without a session reads in the dialog. */
const STATE_OF = { closed: 'closed', failed: 'failed', 'second-step': 'second-step', unavailable: 'blocked' } as const

/**
 * The session dialog's sign-in in a small window (resumeWindow.ts) as dialog state. `start` is called from the click itself. A session that
 * comes back is handed to `onSignedIn`; everything else leaves the dialog where it was, with the reason in `state` (and a refusal's own sentence
 * in `refusal`; `busy` when the service was, with the moment a new attempt may start), and `redirect` as the second way: the page's own sign-in, which leaves the page.
 */
export const useResumeWindow = ({ authnBase, onSignedIn }: { authnBase: string | undefined; onSignedIn: (login: AuthResponseType, method: AuthModeType) => void }) => {
  const [state, setState] = useState<ResumeWindowState>('idle')
  const [refusal, setRefusal] = useState<string | null>(null)
  const [busy, setBusy] = useState<ResumeBusy | null>(null)
  const [method, setMethod] = useState<AuthModeType | null>(null)
  const current = useRef<ResumeSession | null>(null)

  const cancel = useCallback(() => {
    const session = current.current
    current.current = null
    setState('idle')
    session?.cancel()
  }, [])

  const start = useCallback((next: AuthModeType) => {
    if (!authnBase) { return }
    setMethod(next)
    setRefusal(null)
    setBusy(null)
    const session = openResumeWindow(next, authnBase)
    if (session === null) {
      setState('blocked')
      return
    }
    // A second press while the window is open brings it forward (openResumeWindow); one answer is handled once.
    if (current.current === session) { return }
    current.current = session
    setState('waiting')
    void session.done.then((outcome) => {
      if (current.current !== session) { return }
      current.current = null
      if (outcome.kind === 'signed-in') {
        setState('idle')
        onSignedIn(outcome.login, next)
        return
      }
      if (outcome.kind === 'failed' && outcome.refusal) { setRefusal(outcome.refusal) }
      if (outcome.kind === 'failed' && outcome.busy) { setBusy(outcome.busy) }
      setState(STATE_OF[outcome.kind])
    })
  }, [authnBase, onSignedIn])

  /** The page's own sign-in for the same method: the page goes to the provider and comes back, and what was typed and not saved is lost. */
  const redirect = useCallback(() => {
    const address = method?.extensions?.authCodeURL
    if (!method || !address || !authnBase) { return }
    void startSocialSignIn({ address, authnBase, kind: method.kind })
  }, [authnBase, method])

  useEffect(() => () => {
    const session = current.current
    current.current = null
    session?.cancel()
  }, [])

  return { busy, cancel, method, redirect, refusal, start, state }
}
