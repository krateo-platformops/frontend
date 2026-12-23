/**
 * Persisted publish tracking — what lets a reload keep the rail's publish status alive.
 *
 * The poll lives in a closure; a reload used to lose it and the rail kept only the last render. So each
 * tracked publish is written to sessionStorage (per tab, gone with the tab — a publish nobody can see
 * again is not worth resuming) and re-started on provider mount. The same coordinates ride the draft
 * record (`publish.claim`), so a record read back from the cluster says which claim it published.
 */

import { mayWritePersonalData } from '../../utils/signInSession'

import type { PublishStatusTarget } from './builderPublishStatus'

const STORAGE_KEY = 'krateo.publish-tracking'

/** Everything needed to address a publish's objects again. */
export interface TrackedPublish {
  /** The rail message that shows it — stable, so a resumed tracker updates the message a restored thread already has. */
  statusId: string
  namespace: string
  /** The claim's name (== the chart's `name`). */
  publishName: string
  paths: string[]
  target: PublishStatusTarget
  /** `group/version` of the BuilderPublish claim. */
  apiVersion?: string
  resource?: string
  /** The claim was read at least once: a later 404 means removed, not "not visible yet". */
  claimSeen?: boolean
}

const storage = (): Storage | null => {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage
  } catch {
    return null
  }
}

export const loadTracking = (): TrackedPublish[] => {
  try {
    const parsed: unknown = JSON.parse(storage()?.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is TrackedPublish => !!entry && typeof entry === 'object'
        && typeof (entry as TrackedPublish).statusId === 'string'
        && typeof (entry as TrackedPublish).publishName === 'string'
        && typeof (entry as TrackedPublish).namespace === 'string'
        && Array.isArray((entry as TrackedPublish).paths)
        && !!(entry as TrackedPublish).target)
      : []
  } catch {
    return []
  }
}

const write = (entries: TrackedPublish[]): void => {
  if (!mayWritePersonalData()) { return }
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(entries))
  } catch {
    /* storage full / blocked — tracking just does not survive a reload */
  }
}

export const saveTracking = (entry: TrackedPublish): void => {
  write([...loadTracking().filter((existing) => existing.statusId !== entry.statusId), entry])
}

export const clearTracking = (statusId: string): void => {
  write(loadTracking().filter((existing) => existing.statusId !== statusId))
}
