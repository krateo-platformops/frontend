/**
 * Step-up for the Agentiko rail.
 *
 * A rail tool that the cluster gates answers a refusal as TEXT inside its tool-result frame, not as an HTTP
 * status: `krateo:step-up-required acr=<acr> capability=<id>; <label>` (found as a substring, see
 * findStepUpRequired). Returns the handler the provider calls with each tool result's text.
 *
 *   - The turn went out WITHOUT the credential the refusal asks for: the portal's own verification dialog is
 *     offered for the acr (runVerifyingConfirm, the one a gated action uses). On success the transcript gets the
 *     Verified line and ONE chip, "Retry the step that needed verification", which puts that prompt in the
 *     composer. It never sends; the person does.
 *   - The turn went out WITH a credential of that level and was refused anyway: a verification cannot fix that,
 *     so there is no dialog, only a line saying it did not take effect (the likely cause is the identity path
 *     being off on this cluster). A held credential of ANOTHER level is the first case: it is not enough.
 *
 * A failed or cancelled verification changes nothing. From then on the rail carries the step-up token
 * (transport.ts railToken).
 */
import useApp from 'antd/es/app/useApp'
import { useCallback, useRef } from 'react'

import { useConfigContext } from '../../context/ConfigContext'
import { getLocale, t } from '../../i18n'
import { credentialStatus, dropCredential } from '../../stepup/stepUpCredential'
import { findStepUpRequired, verifiedLineOf } from '../../stepup/stepUpGate'
import { defaultActionLabel } from '../../stepup/stepUpPrompt'
import { runVerifyingConfirm } from '../../stepup/verifyConfirm'
import { getUserInfo } from '../../utils/getUserInfo'
import { randomId } from '../../utils/utils'

import { agentikoConversationStore } from './conversationStore'
import { turnCredentialAcr, turnSerial } from './railTurnCredential'
import type { AgentikoMessage } from './types'

/** An unanswered dialog counts as Cancel after this long, as for a gated action. */
const DIALOG_TIMEOUT_MS = 5 * 60 * 1000

/**
 * What a tool result says when the hop's step-up Secret is gone: the verification expired server-side while the
 * client still held it. Only read while the turn went out WITH a step-up credential; elsewhere it is left alone.
 */
const SERVER_EXPIRED = 'the server has asked for the client to provide credentials'

const append = (message: AgentikoMessage): void => {
  agentikoConversationStore.setMessages((previous) => [...previous, message])
}

export const useRailStepUp = (): ((output: unknown) => void) => {
  const { modal } = useApp()
  const { config } = useConfigContext()
  const authnBase = config?.api?.AUTHN_API_BASE_URL ?? ''
  const inFlight = useRef(false)

  const promptedTurn = useRef<number | undefined>(undefined)

  /** The dialog for `acr`; on success the Verified line and the draft chip. One at a time. */
  const verify = useCallback((acr: string, label: string | undefined) => {
    inFlight.current = true
    void (async () => {
      try {
        const verified = await runVerifyingConfirm({
          authnBase,
          base: (line) => ({
            content: line ? t('app.stepup.verified-line.text', { until: line.until, username: line.username }) : label ?? '',
            okText: t('app.agentiko.stepup.done'),
            title: t('app.stepup.prompt.title'),
          }),
          host: modal,
          request: { acr, label, reopen: null },
          returnTo: `${window.location.pathname}${window.location.search}`,
          timeoutMs: DIALOG_TIMEOUT_MS,
        })
        const status = verified ? credentialStatus(acr, getUserInfo().username) : null
        if (status?.state === 'valid') {
          const { until, username } = verifiedLineOf(status.credential, getLocale())
          append({ createdAt: Date.now(), draftSuggestions: [t('app.agentiko.stepup.retry')], id: randomId(), role: 'assistant', text: t('app.stepup.verified-line.text', { until, username }) })
        }
      } finally {
        inFlight.current = false
      }
    })()
  }, [authnBase, modal])

  return useCallback((output: unknown) => {
    // One verification at a time: a second refusal while the dialog is up is the same ask.
    if (inFlight.current) { return }

    const sent = turnCredentialAcr()
    if (sent !== undefined && typeof output === 'string' && output.includes(SERVER_EXPIRED)) {
      // The verification expired on the server: say so and ask again, ONCE per turn.
      if (promptedTurn.current === turnSerial()) { return }
      promptedTurn.current = turnSerial()
      dropCredential(sent)
      append({ createdAt: Date.now(), id: randomId(), role: 'assistant', text: t('app.agentiko.stepup.expired') })
      verify(sent, undefined)
      return
    }

    const refusal = findStepUpRequired(output)
    if (refusal === null) { return }
    if (sent === refusal.acr) {
      const action = refusal.label ?? defaultActionLabel()
      append({ createdAt: Date.now(), id: randomId(), role: 'assistant', text: t('app.agentiko.stepup.not-effective', { action }) })
      return
    }
    verify(refusal.acr, refusal.label)
  }, [verify])
}
