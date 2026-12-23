import { isPathOfThisApp } from '../transport/sameOriginPath'

/**
 * Where the page goes after a sign-in, and how.
 *
 * The same person signing in again keeps the page as it is: the router moves to the target and nothing is reloaded. ANOTHER person gets a
 * full load of the target instead, so the page's memory (stores, caches, open streams of the earlier person) is empty. That load is the
 * LAST thing the sign-in does: everything it has to write (the session, the sign-out mark, the note of whose session this is, the
 * provider's logout address) is written before this is called, because a load replaces the page and ends whatever runs after it.
 *
 * Only an address of this portal is ever loaded: one leading slash, no `//host`, no backslash before the query, no scheme, and, on the
 * address as the browser finishes it, the same origin. Anything else goes home. The router has no base path (`createBrowserRouter`
 * without `basename`), so the target is used as it is; if one is ever added, it belongs here and nowhere else.
 */
const HOME = '/'

/** The address that may be loaded for `target`: itself when it is an address of this portal, else home. */
export const safeLoadTarget = (target: string, origin: string): string => {
  if (!isPathOfThisApp(target)) { return HOME }
  let finished: URL
  try {
    finished = new URL(target, origin)
  } catch {
    return HOME
  }
  if (finished.origin !== origin) { return HOME }

  return `${finished.pathname}${finished.search}${finished.hash}`
}

let loader: (to: string) => void = (to) => { window.location.replace(to) }
/** Tests replace the full load (jsdom has none to run). */
export const setLoaderForTests = (load: (to: string) => void): void => { loader = load }

export const landAfterSignIn = (target: string, anotherPerson: boolean, navigate: (to: string) => void): void => {
  if (!anotherPerson) {
    navigate(target)

    return
  }
  loader(safeLoadTarget(target, window.location.origin))
}
