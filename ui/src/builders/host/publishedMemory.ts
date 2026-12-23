/**
 * WHICH PUBLISH THE ALERT IS ABOUT, remembered so a reload or a new tab shows it again.
 *
 * Only the coordinates are kept (the claim's namespace and name, and the change request's link), never a status:
 * the four stages are read from the objects each time (usePublishStages). Kept per person and per kind of draft, in localStorage
 * (shared by every tab of this browser, and by every person who uses it, hence the username in the key; signing out clears it), and dropped when the alert is closed or the draft goes. A refusal is
 * not remembered: it names no publish.
 */
import { getUserInfo } from '../../utils/getUserInfo'
import { mayWritePersonalData } from '../../utils/signInSession'

import type { PublishedAnswer } from './PublishedAlert'

const KEY_PREFIX = 'krateo.published.'

/** The key is per person AND per kind: localStorage is shared by everyone who uses this browser. No signed-in person, no key: nothing is remembered or recalled. */
const keyOf = (draftKind: string): string | null => {
  const { username } = getUserInfo()
  return username ? `${KEY_PREFIX}${encodeURIComponent(username)}.${draftKind}` : null
}

const storage = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export const rememberPublished = (draftKind: string, answer: PublishedAnswer | null): void => {
  try {
    const key = keyOf(draftKind)
    if (!key) { return }
    if (answer && answer.denial === null && answer.claim) {
      if (!mayWritePersonalData()) { return }
      storage()?.setItem(key, JSON.stringify({ claim: answer.claim, deepLink: answer.deepLink }))
    } else {
      if (!mayWritePersonalData()) { return }
      storage()?.removeItem(key)
    }
  } catch {
    /* storage full or blocked: the alert just does not survive a reload */
  }
}

export const recallPublished = (draftKind: string): PublishedAnswer | null => {
  try {
    const key = keyOf(draftKind)
    if (!key) { return null }
    const parsed = JSON.parse(storage()?.getItem(key) ?? 'null') as { claim?: { namespace?: unknown; publishName?: unknown }; deepLink?: unknown } | null
    const claim = parsed?.claim
    if (typeof claim?.namespace !== 'string' || typeof claim.publishName !== 'string') { return null }
    return { claim: { namespace: claim.namespace, publishName: claim.publishName }, deepLink: typeof parsed?.deepLink === 'string' ? parsed.deepLink : null, denial: null }
  } catch {
    return null
  }
}
