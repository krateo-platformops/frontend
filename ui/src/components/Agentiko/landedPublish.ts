/**
 * The agent path's tail once a publish claim was applied: only a claim that LANDED (a chip without a failure)
 * marks the draft's record published and is watched in the rail. A refused write has no claim to read — its
 * chip already carries the failure, and watching it would only end in a wrong "not created yet".
 */

import type { Config } from '../../context/ConfigContext'

import type { BlueprintDraftHeld } from './blueprintDraftStore'
import { trackPublishStatus, type PublishStatusClaim } from './builderPublishStatus'
import type { AgentikoActionChip, AgentikoMessage } from './types'
import type { DraftAutosave } from './useDraftAutosave'

export const landedPublish = (args: {
  chip: AgentikoActionChip | null
  claim: PublishStatusClaim | undefined
  config: Config | undefined
  deepLink: string | null
  draftAutosave: Pick<DraftAutosave, 'markPublishCommitted' | 'markPublished'>
  held: BlueprintDraftHeld | null
  randomId: () => string
  setMessages: (updater: (prev: AgentikoMessage[]) => AgentikoMessage[]) => void
}): void => {
  const { chip, claim, config, deepLink, draftAutosave, held, randomId, setMessages } = args
  if (!claim || !chip || chip.failure) { return }
  if (held) { void draftAutosave.markPublished(held, claim, deepLink) }
  const onCommitted = (): void => {
    if (held) { void draftAutosave.markPublishCommitted(held) }
  }
  trackPublishStatus(config, claim, setMessages, randomId, { onCommitted })
}
