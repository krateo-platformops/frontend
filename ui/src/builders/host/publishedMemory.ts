/**
 * WHICH PUBLISH THE ALERT IS ABOUT, remembered so a reload or a new tab shows it again.
 *
 * Only the coordinates are kept (the claim's namespace and name, and the change request's link), never a status:
 * the four stages are read from the objects each time (usePublishStages). Kept per kind of draft, in localStorage
 * (shared by every tab of this browser), and dropped when the alert is closed or the draft goes. A refusal is
 * not remembered: it names no publish.
 */
import type { PublishedAnswer } from './PublishedAlert'

const KEY_PREFIX = 'krateo.published.'

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export const rememberPublished = (draftKind: string, answer: PublishedAnswer | null): void => {
  try {
    if (answer && answer.denial === null && answer.claim) {
      storage()?.setItem(`${KEY_PREFIX}${draftKind}`, JSON.stringify({ claim: answer.claim, deepLink: answer.deepLink }))
    } else {
      storage()?.removeItem(`${KEY_PREFIX}${draftKind}`)
    }
  } catch {
    /* storage full or blocked: the alert just does not survive a reload */
  }
}

export const recallPublished = (draftKind: string): PublishedAnswer | null => {
  try {
    const parsed = JSON.parse(storage()?.getItem(`${KEY_PREFIX}${draftKind}`) ?? 'null') as { claim?: { namespace?: unknown; publishName?: unknown }; deepLink?: unknown } | null
    const claim = parsed?.claim
    if (typeof claim?.namespace !== 'string' || typeof claim.publishName !== 'string') { return null }
    return { claim: { namespace: claim.namespace, publishName: claim.publishName }, deepLink: typeof parsed?.deepLink === 'string' ? parsed.deepLink : null, denial: null }
  } catch {
    return null
  }
}
