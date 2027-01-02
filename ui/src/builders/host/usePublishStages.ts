/**
 * THE FOUR STAGES OF A PUBLISH, read from the objects while the answer is on screen.
 *
 * Claim, repository, files, change request: each read with the caller's own rights (publishStages names every
 * state and the platform's own reason when one is stuck). Nothing is stored but WHICH publish this is, so a reload
 * or a new tab reads the same objects and shows the same picture. No time-based cap: it stops when the change
 * request merged, when a stage is stuck on a failure (a person acts, and a new Publish is a new claim), or when
 * the alert goes away; the cadence backs off while nothing changes (cadence is not a cap).
 */
import { useContext, useEffect, useMemo, useState } from 'react'

import { resolveBuilderPublishGvr } from '../../components/Agentiko/builderPublishGvr'
import { publishStages, publishVerdict, readPublishStages, stagesSettled, type PublishStage, type PublishVerdict, type StageReads } from '../../components/Agentiko/builderPublishStatus'
import { ConfigContext } from '../../context/ConfigContext'
import { useLocale } from '../../i18n'

const FIRST_DELAY_MS = 2500
const MAX_DELAY_MS = 30000

export const usePublishStages = (
  claim: { namespace: string; publishName: string } | undefined,
  hasLink: boolean,
  delays = { first: FIRST_DELAY_MS, max: MAX_DELAY_MS },
): { locale: string; stages: PublishStage[]; verdict: PublishVerdict } | null => {
  // `useContext`, not a throwing hook: a builder mounts bare in tests.
  const config = useContext(ConfigContext)?.config
  const [reads, setReads] = useState<StageReads | null>(null)
  const locale = useLocale()
  const namespace = claim?.namespace
  const publishName = claim?.publishName

  useEffect(() => {
    if (!namespace || !publishName) { return undefined }
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async (delay: number, previous: string, gvr: { apiVersion: string; resource: string } | null): Promise<void> => {
      const resolved = gvr ?? await (async () => {
        const found = await resolveBuilderPublishGvr(config)
        return found ? { apiVersion: found.apiVersion, resource: found.gvr.resource } : null
      })()
      const answer = await readPublishStages(config, { claimApiVersion: resolved?.apiVersion, claimResource: resolved?.resource, hasLink, namespace, publishName })
      if (cancelled) { return }
      const next = publishStages(answer)
      setReads(answer)
      if (stagesSettled(next)) { return }
      const key = JSON.stringify(next)
      const wait = key === previous ? Math.min(Math.ceil(delay * 1.5), delays.max) : delays.first
      timer = setTimeout(() => { void poll(wait, key, resolved) }, wait)
    }
    void poll(delays.first, '', null)
    return () => {
      cancelled = true
      if (timer) { clearTimeout(timer) }
    }
  }, [config, delays.first, delays.max, hasLink, namespace, publishName])

  // The WORDS are made at draw time from what was read: a change of language (the person's own arrives after the first read) rewrites them,
  // also for a publish that is settled and will not be read again.
  return useMemo(() => {
    if (!reads) { return null }
    const stages = publishStages(reads)
    return { locale, stages, verdict: publishVerdict(reads, stages) }
  }, [locale, reads])
}
