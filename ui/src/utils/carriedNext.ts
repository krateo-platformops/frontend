import { isPathOfThisApp } from '../transport/sameOriginPath'

import { resolveNextPath, SESSION_RESUME_NEXT_KEY } from './nextPath'

/**
 * THE PAGE A PERSON WANTED, carried through a provider sign-in that starts from the sign-in page.
 *
 * The in-place window over a page stashes the page's address itself (SessionResumeModal). A sign-in that starts on /login
 * carries it in `?next=`, which a provider round trip cannot: the sign-in page forgets the stash when it opens (so a plain
 * sign-in never inherits an old one), and the provider button used to start without writing it back. The page the person
 * wanted was lost; after a second factor asked again, and "Start the sign-in again", it was lost every time.
 *
 * Three rules, each with its test:
 *  - only an address of THIS portal (`resolveNextPath`, the check every `next` already passes), never the home page;
 *  - only for the same person: the name of whoever was signed in when it was written is kept beside it, and another person
 *    who finishes the sign-in does not get the earlier person's page;
 *  - once: it is removed when the sign-in finishes, whatever it finished as.
 */
export const SESSION_RESUME_NEXT_FOR_KEY = 'K_sessionResumeNextFor'

const storedUsername = (): string => {
  try {
    const parsed = JSON.parse(localStorage.getItem('K_user') ?? 'null') as { user?: { username?: unknown } } | null
    const name = parsed?.user?.username

    return typeof name === 'string' ? name : ''
  } catch {
    return ''
  }
}

/** Write the checked `next` of the sign-in page (`?next=`) where the /auth callback reads it. Nothing is written for the home page or an unsafe address. */
export const carryNextThroughProvider = (search: string): void => {
  const next = resolveNextPath(new URLSearchParams(search).get('next'))
  if (next === '/') { return }
  try {
    localStorage.setItem(SESSION_RESUME_NEXT_KEY, next)
    localStorage.setItem(SESSION_RESUME_NEXT_FOR_KEY, storedUsername())
  } catch { /* ignore */ }
}

/** The page to land on, spent: both keys are removed. Null when there is none, or when it was written for another person than `signedInAs`. */
export const takeCarriedNext = (signedInAs: string | undefined): string | null => {
  const next = localStorage.getItem(SESSION_RESUME_NEXT_KEY)
  const forPerson = localStorage.getItem(SESSION_RESUME_NEXT_FOR_KEY)
  localStorage.removeItem(SESSION_RESUME_NEXT_KEY)
  localStorage.removeItem(SESSION_RESUME_NEXT_FOR_KEY)
  // Written for nobody in particular (empty): anyone who signs in gets it. Written for somebody: only that somebody.
  if (forPerson !== null && forPerson !== '' && forPerson !== signedInAs) { return null }

  return next
}

/** Where "Start the sign-in again" goes: the sign-in page, with the page still wanted (if any, and safe) in `?next=` so the provider button can carry it again. */
export const startAgainTarget = (): string => {
  const stashed = localStorage.getItem(SESSION_RESUME_NEXT_KEY)
  const next = stashed !== null && isPathOfThisApp(stashed) ? resolveNextPath(stashed) : '/'

  return next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`
}
