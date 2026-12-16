import { useCallback, useEffect, useRef, useState } from 'react'

import { useWidgetTransport } from '../../transport/widgetTransport'
import { nowMs, scheduleAt } from '../../utils/clock'
import { toInstant } from '../../utils/dateFormat'

import { registerCreditRefresh } from './creditRefresh'
import { CREDIT_ACTIVE, creditPhase, type CreditPhase, type LlmCredit, readCredit } from './llmCredit'

interface Args {
  /** `config.api.TENANT_CREDIT`: unset reads nothing and the rail never says anything about credit. */
  endpoint: string | undefined
  /** The rail is licensed and the read may happen. */
  enabled: boolean
  open: boolean
  /** Read as soon as the hook mounts, not only when the rail opens: set by the one app-level caller (AgentikoProvider), whose answer every agent entry point reads. */
  always?: boolean
  snowplowBaseUrl: string | undefined
}

/**
 * The tenant's LLM credit: read when the rail opens, and again on demand (`refresh`, called when a turn fails).
 * No polling and no interval: the only clock is the page's own, one boundary at the instant a monthly limit resumes
 * (utils/clock `scheduleAt`, cancelled when the state changes or the rail unmounts), where the rail reads once more.
 * A failed read keeps what was known: an unreachable RESTAction never invents a suspension, nor hides one.
 */
export const useLlmCredit = ({ always, enabled, endpoint, open, snowplowBaseUrl }: Args): { credit: LlmCredit; phase: CreditPhase; refresh: () => void } => {
  const { fetch } = useWidgetTransport()
  const [credit, setCredit] = useState<LlmCredit>(CREDIT_ACTIVE)
  const [, setTick] = useState(0)
  const latest = useRef(0)
  const live = enabled && Boolean(endpoint) && Boolean(snowplowBaseUrl)

  const refresh = useCallback(() => {
    if (!live || !endpoint || !snowplowBaseUrl) { return }
    latest.current += 1
    const mine = latest.current
    readCredit(fetch, snowplowBaseUrl, endpoint).then(
      (read) => { if (mine === latest.current) { setCredit(read) } },
      (error: unknown) => { console.error('agentiko: could not read the LLM credit, so the rail keeps what it knew:', error) },
    )
  }, [endpoint, fetch, live, snowplowBaseUrl])

  useEffect(() => {
    if (open || always) { refresh() }
  }, [always, open, refresh])

  useEffect(() => registerCreditRefresh(refresh), [refresh])

  useEffect(() => () => { latest.current += 1 }, [])

  // The instant a monthly limit resumes: render again (the notice becomes the quiet line, Send is let go) and read once.
  const until = credit.kind === 'monthly_limit' ? toInstant(credit.until ?? '')?.getTime() : undefined
  useEffect(() => {
    if (until === undefined || until <= nowMs()) { return undefined }
    return scheduleAt(until, () => {
      setTick((tick) => tick + 1)
      refresh()
    })
  }, [refresh, until])

  return { credit, phase: creditPhase(credit, nowMs()), refresh }
}
