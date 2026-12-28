/**
 * The step-up gate as the action dispatcher uses it: `decide` before the confirm, `require` when a write needs a
 * verification the portal does not hold. Built per render from the hook's own pieces (config, the session's
 * token getter, the app's modal), so the dispatcher stays a plain function that tests drive with a stub.
 */
import useApp from 'antd/es/app/useApp'
import { useMemo, useRef } from 'react'

import { useConfigContext } from '../context/ConfigContext'
import { confirmWithTimeout } from '../hooks/confirmModalProps'
import { getLocale, t } from '../i18n'
import { getUserInfo } from '../utils/getUserInfo'

import { DEFAULT_GATED_ACTIONS_PATH, readGatedActions, readGatedLabels } from './gatedActionsRead'
import { gatedLabelOf } from './gatedLabel'
import { credentialStatus } from './stepUpCredential'
import { noticeForNoOffer, resolveStepUpOffer, startStepUp } from './stepUpFlow'
import { decideGate, type GateConfig, type GateDecision, recheckGate } from './stepUpGate'
import { showStepUpNotice } from './stepUpNotice'
import { afterOf, type PendingAction, requestResume } from './stepUpPending'
import { buildStepUpPromptProps } from './stepUpPrompt'
import { showTimeoutNotice } from './timeoutNotice'

/** How long an unanswered "verification required" dialog waits before it counts as Cancel. */
const PROMPT_TIMEOUT_MS = 5 * 60 * 1000

export interface StepUpRequirement {
  /** The level to verify for. Absent (a bare 401): the first one the sign-in method advertises. */
  acr?: string
  label?: string
  /** The capability the cluster named in its refusal (the 403 path): the entry of the list with it gives the action's name in the viewer's language. */
  capability?: string
  /** When an earlier verification ran out, for the "ran out at" wording. */
  expiredAt?: number
  /** Ops of a write set that were already written before the refusal (not rolled back); the prompt says so. */
  applied?: number
  /** What to reopen on return; null when the origin cannot be reopened. */
  action: PendingAction | null
  /** The action fires from a Form: when nothing reopens, the way back says that what was entered was not kept. */
  fromForm?: boolean
}

/** What `runRest` needs of the gate. Absent on a context built without one: nothing is gated. */
export interface StepUpGate {
  decide: (method: string, url: string, resumedAcr?: string) => Promise<GateDecision>
  recheck: (decision: GateDecision) => GateDecision
  /** Ask for a verification, then go and get it. Resolves when the person cancels, or a notice was shown; a trip never resolves (the page leaves). */
  require: (requirement: StepUpRequirement) => Promise<void>
}

type Prompt = (props: ReturnType<typeof buildStepUpPromptProps>) => { destroy: () => void }

/** Ask for the verification the requirement names, and go and get it. See StepUpGate.require. */
const ask = async (
  requirement: StepUpRequirement,
  { authnBase, locale, prompt }: { authnBase: string; locale?: string; prompt: Prompt },
): Promise<void> => {
  const offer = await resolveStepUpOffer(authnBase)
  if (!offer.ok) {
    showStepUpNotice(noticeForNoOffer(offer))

    return
  }
  const acr = requirement.acr ?? offer.acrValues[0]
  if (!acr) {
    showStepUpNotice({ kind: 'not-configured' })

    return
  }
  // A valid verification for this level is already held (the cluster asked for it on a write the list does
  // not name): no new trip, just the dialog again, which now carries the Verified line.
  if (credentialStatus(acr, getUserInfo().username).state === 'valid' && requirement.action) {
    requestResume({ acr, action: requirement.action })

    return
  }
  const proceed = await confirmWithTimeout(
    (onOk, onCancel) => prompt(buildStepUpPromptProps({ applied: requirement.applied, expiredAt: requirement.expiredAt, label: requirement.label, locale }, onOk, onCancel)),
    PROMPT_TIMEOUT_MS,
    undefined,
    // Said, and held until closed. Earlier ops of the set may already be written (`applied`): then the notice says that, never "nothing was sent".
    () => { showTimeoutNotice('confirm', { action: requirement.label, applied: requirement.applied }) },
  )
  if (!proceed) { return }
  const started = await startStepUp(offer, {
    acr,
    action: requirement.action,
    // Nothing reopens: the way back says what happened (afterOf).
    after: afterOf(requirement),
    returnTo: `${window.location.pathname}${window.location.search}`,
  })
  if (!started) {
    showStepUpNotice({ kind: 'failed', text: t('app.auth.social-login.needs-secure-context'), title: t('app.stepup.prompt.title') })
  }
}

export const useStepUpGate = (config: GateConfig & { authnBase: string; locale?: string }): StepUpGate => {
  const { modal } = useApp()
  const inFlight = useRef(false)
  const { apiBaseUrl, authnBase, gatedPath, getAccessToken, locale } = config

  return useMemo<StepUpGate>(() => ({
    decide: (method, url, resumedAcr) => decideGate({ apiBaseUrl, gatedPath, getAccessToken }, method, url, resumedAcr),
    recheck: (decision) => recheckGate(decision),
    require: async (requirement) => {
      const subjectOf = async (capability: string): Promise<string | undefined> => {
        const entry = (await readGatedActions(apiBaseUrl, gatedPath, getAccessToken)).find((one) => one.capability === capability)
        const fromList = gatedLabelOf(entry)
        if (fromList !== undefined) { return fromList }

        return gatedLabelOf((await readGatedLabels(apiBaseUrl, gatedPath, getAccessToken)).find((one) => one.capability === capability))
      }
      // One verification at a time: a second ask while one is being set up or answered is the same ask.
      if (inFlight.current) { return }
      inFlight.current = true
      try {
        // The 403 path carries the capability and the policy's English sentence: the sentence is never the subject. The list's entry names the
        // action in the viewer's language, then the names list does, and with neither the window says "this action". A requirement with no
        // capability comes from the list itself and carries a label already in the viewer's language.
        const named = requirement.capability ? { ...requirement, label: await subjectOf(requirement.capability) } : requirement
        await ask(named, { authnBase, locale, prompt: (props) => modal.confirm(props) })
      } finally {
        // The flag is a plain latch: nothing else writes it, so an interleaved write cannot be lost.
        // eslint-disable-next-line require-atomic-updates
        inFlight.current = false
      }
    },
  }), [apiBaseUrl, authnBase, getAccessToken, gatedPath, locale, modal])
}

/** The gate, configured from the portal's runtime config (SNOWPLOW and AUTHN base URLs, `STEP_UP_GATED_ACTIONS`). */
export const useConfiguredStepUpGate = (getAccessToken: () => string): StepUpGate => {
  const { config } = useConfigContext()

  return useStepUpGate({
    apiBaseUrl: config?.api.SNOWPLOW_API_BASE_URL ?? '',
    authnBase: config?.api.AUTHN_API_BASE_URL ?? '',
    // Unset: the platform's default list. Set to "": no list is read, so nothing is gated by the portal.
    gatedPath: config?.api.STEP_UP_GATED_ACTIONS ?? DEFAULT_GATED_ACTIONS_PATH,
    getAccessToken,
    locale: getLocale(),
  })
}
