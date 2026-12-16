import { useMemo } from 'react'

import { useConfigContext } from '../../context/ConfigContext'

import { useCreditWords } from './CreditNotice'
import { creditHoldsSend } from './llmCredit'
import { useLlmCredit } from './useLlmCredit'

/**
 * The tenant's LLM credit for the WHOLE app, read once (AgentikoProvider calls this): `state` is what the rail holds Send on
 * (it takes it from the context instead of reading again), `note` is the reason every agent entry point outside the rail
 * (the Button widget) is drawn locked with while the credit is suspended, or undefined while it is not.
 */
export const useAgentikoCredit = ({ licensed, open }: { licensed: boolean; open: boolean }) => {
  const { config } = useConfigContext()
  const { credit, phase } = useLlmCredit({ always: true, enabled: licensed, endpoint: config?.api.TENANT_CREDIT, open, snowplowBaseUrl: config?.api.SNOWPLOW_API_BASE_URL })
  const words = useCreditWords(credit, phase)
  const state = useMemo(() => ({ credit, phase }), [credit, phase])
  const note = creditHoldsSend(phase) && words ? `${words.title}. ${words.text}` : undefined

  return { note, state }
}
