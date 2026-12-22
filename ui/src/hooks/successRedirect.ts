/**
 * A write's success redirect (`onSuccessNavigateTo`) is for the person who is still where the write started. It runs after the
 * write, the cache refetch and sometimes a jq resolution, and any of those can take seconds. A person who clicks something else in
 * the meantime has chosen where to go: the late redirect must not take them back (acmp acceptance on /blueprints/onboard: Validate's
 * redirect to `?step=validate` fired 25 ms after the person's own click on "Continue to Sandbox test", `?step=sandbox`).
 *
 * "Where the write started" is the address, path and query, read when the action begins and again just before the redirect. A
 * fragment is not part of it (the frontend itself clears a page's fragment from the bar). The write has succeeded either way, and
 * the success toast has said so.
 */

/** The address the person is on: path and query, as the browser has it now. */
export const addressNow = (): string => (typeof window === 'undefined' ? '' : `${window.location.pathname}${window.location.search}`)

/** Is the person still at the address the action started at? */
export const stillAt = (startedAt: string): boolean => addressNow() === startedAt
