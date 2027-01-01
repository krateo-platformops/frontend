/**
 * THE BROWSER'S BACK. A document left by a full load (a sign-out, a trip to the sign-in provider) may be kept whole by the browser and put back
 * as it was, texts and memory included, when somebody goes back to it. So it is hidden as it is put away, and shown again only when what it
 * holds is still right. Hidden before, not after: a page put back is drawn at once.
 *
 *   - Somebody else, or nobody, is signed in now: it is loaded again.
 *   - The same person, with a newer sign-in than the one the page holds (they signed out and in again, or their session ended on this very
 *     page): it is loaded again. When that would lose something unsaved it stays. A page that stays, also because the person chose to when the
 *     browser asked, takes the newer sign-in, and an open "session expired" dialog goes.
 *
 * Only a page put back is looked at, and a page loaded again is not one, so this cannot repeat.
 */
import { invalidateAccessTokenCache, isHeldTokenOutdated } from './getAccessToken'
import { announceSessionRestored } from './sessionResume'
import { leaveIfPersonGone, reloadTab } from './signInSession'
import { hasUnsavedWork } from './unsavedWork'

const hide = (): void => {
  const { style } = document.documentElement
  style.visibility = 'hidden'
  // Something open on the page (a tooltip, a tour) says `visible` of itself and would show through, and a part that eases its changes stays
  // visible for a moment longer; nothing undoes this one.
  style.opacity = '0'
}
const show = (): void => {
  const { style } = document.documentElement
  style.visibility = ''
  style.opacity = ''
}

/** Asks code of the forms and the Builders: when that fails nobody knows what a load would lose, so nothing is loaded. */
const mayLoseWork = (): boolean => {
  try {
    return hasUnsavedWork()
  } catch {
    return true
  }
}

const onPageHide = (event: PageTransitionEvent): void => {
  if (event.persisted) { hide() }
}

const onPageShow = (event: PageTransitionEvent): void => {
  if (!event.persisted || leaveIfPersonGone()) { return }
  if (isHeldTokenOutdated()) {
    if (!mayLoseWork()) { reloadTab() }
    // Also when the load was asked for: the browser may ask the person first, and "Stay" keeps this page.
    invalidateAccessTokenCache()
    announceSessionRestored()
  }
  show()
}

export const installPagePutBack = (): void => {
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
}
