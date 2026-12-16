/**
 * WHETHER THE CHANGE REQUEST A PUBLISH OPENED HAS MERGED — polled while the answer is on screen.
 *
 * Reads the request's own object (changeRequestState) with the caller's rights. No time-based cap: it
 * stops when the request is merged or when the alert goes away; the cadence backs off while nothing
 * changes (cadence is not a cap). With no claim to read (a refusal, a caller that did not say) it reads
 * nothing and answers `unknown`.
 */
import { useContext, useEffect, useState } from 'react'

import { type ChangeRequestState, readChangeRequestState } from '../../components/Agentiko/changeRequestState'
import { ConfigContext } from '../../context/ConfigContext'

const FIRST_DELAY_MS = 5000
const MAX_DELAY_MS = 60000

export const useChangeRequestState = (claim: { namespace: string; publishName: string } | undefined, delays = { first: FIRST_DELAY_MS, max: MAX_DELAY_MS }): ChangeRequestState => {
  // `useContext`, not a throwing hook: a builder mounts bare in tests.
  const config = useContext(ConfigContext)?.config
  const [state, setState] = useState<ChangeRequestState>('unknown')
  const namespace = claim?.namespace
  const publishName = claim?.publishName

  useEffect(() => {
    if (!namespace || !publishName) { return undefined }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async (delay: number): Promise<void> => {
      const next = await readChangeRequestState(config, { namespace, publishName })
      if (cancelled) { return }
      setState(next)
      if (next === 'merged') { return }
      timer = setTimeout(() => { void poll(Math.min(Math.ceil(delay * 1.5), delays.max)) }, delay)
    }
    void poll(delays.first)
    return () => {
      cancelled = true
      if (timer) { clearTimeout(timer) }
    }
  }, [config, delays.first, delays.max, namespace, publishName])

  return state
}
