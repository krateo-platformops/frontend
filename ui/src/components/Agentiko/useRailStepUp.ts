/**
 * Step-up for the Agentiko rail.
 *
 * A rail tool that the cluster gates answers a refusal as TEXT inside its tool-result frame, not as an HTTP
 * status: `krateo:step-up-required acr=<acr> capability=<id>; <label>` (found as a substring, see
 * findStepUpRequired). On that text this offers the portal's own verification dialog for the acr
 * (runVerifyingConfirm, the one a gated action uses). On success the transcript gets the Verified line and ONE
 * suggestion chip, "Retry the step that needed verification": a prompt the person sends with a click. Nothing is
 * ever re-sent for them. A failed or cancelled verification changes nothing.
 *
 * From then on the rail carries the step-up token (transport.ts railToken).
 */
import useApp from 'antd/es/app/useApp'
import { useCallback, useRef } from 'react'

import { useConfigContext } from '../../context/ConfigContext'
import { getLocale, t } from '../../i18n'
import { credentialStatus } from '../../stepup/stepUpCredential'
import { findStepUpRequired, verifiedLineOf } from '../../stepup/stepUpGate'
import { runVerifyingConfirm } from '../../stepup/verifyConfirm'
import { getUserInfo } from '../../utils/getUserInfo'

import type { AgentikoMessage } from './types'

/** An unanswered dialog counts as Cancel after this long, as for a gated action. */
const DIALOG_TIMEOUT_MS = 5 * 60 * 1000

type SetMessages = (updater: (previous: AgentikoMessage[]) => AgentikoMessage[]) => void

export const useRailStepUp = (setMessages: SetMessages, newId: () => string): ((output: unknown) => void) => {
  const { modal } = useApp()
  const { config } = useConfigContext()
  const authnBase = config?.api.AUTHN_API_BASE_URL ?? ''
  const inFlight = useRef(false)

  return useCallback((output: unknown) => {
    const refusal = findStepUpRequired(output)
    // One verification at a time: a second refusal while the dialog is up is the same ask.
    if (refusal === null || inFlight.current) { return }
    inFlight.current = true

    const verifiedMessage = (): AgentikoMessage | null => {
      const status = credentialStatus(refusal.acr, getUserInfo().username)
      if (status.state !== 'valid') { return null }
      const { until, username } = verifiedLineOf(status.credential, getLocale())
      return { createdAt: Date.now(), id: newId(), role: 'assistant', suggestions: [t('app.agentiko.stepup.retry')], text: t('app.stepup.verified-line.text', { until, username }) }
    }

    void (async () => {
      try {
        const verified = await runVerifyingConfirm({
          authnBase,
          base: (line) => ({
            content: line ? t('app.stepup.verified-line.text', { until: line.until, username: line.username }) : refusal.label ?? '',
            okText: t('app.agentiko.stepup.done'),
            title: t('app.stepup.prompt.title'),
          }),
          host: modal,
          request: { acr: refusal.acr, label: refusal.label, reopen: null },
          returnTo: `${window.location.pathname}${window.location.search}`,
          timeoutMs: DIALOG_TIMEOUT_MS,
        })
        const message = verified ? verifiedMessage() : null
        if (message) { setMessages((previous) => [...previous, message]) }
      } finally {
        inFlight.current = false
      }
    })()
  }, [authnBase, modal, newId, setMessages])
}
