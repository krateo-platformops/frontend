/**
 * The words the rail uses for why it cannot be used, and for the header pill: one place, so the chat input's
 * placeholder, the starter prompts' caption and the pill say the same thing as the status panel.
 */
import { useTranslation } from '../../i18n'

import type { AvailabilityContext } from './availability'

type Cause = 'connecting' | 'not-permitted' | 'unreachable'

export const useRailStatusWords = ({ availability, checking, creditHold, reachable, streaming }: AvailabilityContext & { checking: boolean; creditHold: boolean; reachable: boolean; streaming: boolean }) => {
  const { t } = useTranslation()
  const fallback: Cause = checking ? 'connecting' : 'unreachable'
  const causeOf: Cause | null = reachable ? null : (availability?.cause ?? fallback)
  const unavailableWords = causeOf === null ? undefined : {
    connecting: t('app.agentiko.rail.chat-input.placeholder.connecting'),
    'not-permitted': t('app.agentiko.rail.chat-input.placeholder.not-permitted'),
    unreachable: t('app.agentiko.rail.chat-input.placeholder.unreachable'),
  }[causeOf]

  // Why the starter prompts are off, said beside them (and as their description), or undefined while they are live.
  // While the agent is not usable the rail shows its status panel INSTEAD of the greeting and its prompts, so this is
  // only the out-of-credit case.
  const starterOff = creditHold ? t('app.agentiko.rail.starters-off.credit') : undefined

  // The pill is for exceptions only: streaming, offline; the first that applies. Out of credit has no pill: the notice
  // above the chat input already says it, with why and until when.
  const pillWord = [
    streaming ? t('app.agentiko.rail.streaming') : null,
    causeOf !== null && !checking ? t('app.agentiko.rail.offline') : null,
  ].find((word) => word !== null) ?? null

  return { causeOf, pillWord, starterOff, unavailableWords }
}
