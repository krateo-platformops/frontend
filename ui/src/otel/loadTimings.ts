/**
 * WHAT A HARD LOAD SPENT BEFORE THE PAGE COULD START, as attributes of `krateo.page.ready` (pageReady.ts).
 *
 * `krateo.page.ready` for a hard load is dated from `performance.timeOrigin`, so its duration holds the download of the program, its
 * start-up, the configuration, the route table and the widget reads, in one number. These attributes cut that number where this code
 * can see the cuts, so the slow part can be named from the data:
 *
 * - `krateo.page.app_start_ms`: the first line of our own code ran. Whole milliseconds since the time origin; what comes before is the
 *   network and the browser's parse of the program (and of the vendor files the first line depends on). `index.tsx` imports this module
 *   FIRST, so it is the first of our own modules to run.
 * - `krateo.page.routes_ready_ms`: the route table arrived (the first registration of the navigation's routes, RoutesProvider).
 * - `krateo.page.signed_in_ms`: only when this document took a sign-in (`writeSignIn`, utils/signInSession.ts); otherwise absent.
 * - `krateo.page.program_bytes`: the sum of `transferSize` of the same-origin `/assets/` files this document had fetched when the span
 *   ended (the program, its styles, its fonts and the chunks the page asked for). A file served from the cache adds 0.
 * - `krateo.page.program_cached`: boolean. `true` when every such file with a body came from the cache (`transferSize` 0, `decodedBodySize`
 *   above 0), `false` when at least one crossed the network. Same origin, so `transferSize` is not hidden by Timing-Allow-Origin.
 *
 * A value that is not known is LEFT OUT, never 0: no resource entry, no `performance`, a counter that did not run. Hard loads only: an
 * in-app navigation carries none of them (the caller passes nothing). No address and no name goes into any of them.
 *
 * Integers and a real boolean, because the wire type is an OTLP int only for an integer number and a mis-typed flag is forwarded without
 * it (the ATTR_ABANDONED note in spanContract.ts). The browser's resource timing buffer holds 250 entries by default; the program's files
 * are the first requests of the document, so the buffer filling with widget reads later does not drop them.
 */
// NO IMPORT in this file, on purpose: it has to be the first of our own modules to run (see above). The attribute names are
// re-exported by spanContract.ts, where the rest of the contract lives.
export const ATTR_APP_START_MS = 'krateo.page.app_start_ms'
export const ATTR_ROUTES_READY_MS = 'krateo.page.routes_ready_ms'
export const ATTR_SIGNED_IN_MS = 'krateo.page.signed_in_ms'
export const ATTR_PROGRAM_BYTES = 'krateo.page.program_bytes'
export const ATTR_PROGRAM_CACHED = 'krateo.page.program_cached'

export type LoadAttributes = Record<string, boolean | number>

const sinceOrigin = (): number | undefined =>
  (typeof performance === 'undefined' || typeof performance.now !== 'function' ? undefined : Math.max(0, Math.round(performance.now())))

// Evaluated when this module runs: the first of our own modules (index.tsx imports it first).
let appStart: number | undefined = sinceOrigin()
let routesReady: number | undefined
let signedIn: number | undefined

/** The route table is there. The first call counts. */
export const noteRoutesReady = (): void => { routesReady ??= sinceOrigin() }

/** This document took a sign-in. The first call counts. */
export const noteSignedIn = (): void => { signedIn ??= sinceOrigin() }

/** This document took a sign-in (so the time since its start holds a person typing, not loading). */
export const hasSignedIn = (): boolean => signedIn !== undefined

/** Test seam: a fresh document. */
export const resetLoadTimingsForTests = (): void => {
  appStart = sinceOrigin()
  routesReady = undefined
  signedIn = undefined
}

/** The program's transfer so far: undefined when no `/assets/` entry is known. */
export const programTransfer = (): { bytes: number; cached: boolean | undefined } | undefined => {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function' || typeof window === 'undefined') { return undefined }
  const own = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((entry) => {
    try {
      const url = new URL(entry.name, window.location.href)
      return url.origin === window.location.origin && url.pathname.startsWith('/assets/') && entry.responseEnd > 0
    } catch { return false }
  })
  if (own.length === 0) { return undefined }
  const bytes = own.reduce((sum, entry) => sum + Math.max(0, Math.trunc(entry.transferSize || 0)), 0)
  const withBody = own.filter((entry) => entry.decodedBodySize > 0)
  const cached = withBody.length === 0 ? undefined : withBody.every((entry) => entry.transferSize === 0)
  return { bytes, cached }
}

/** What to add to a hard load's `krateo.page.ready`. Only what is known. */
export const hardLoadAttributes = (): LoadAttributes => {
  const attributes: LoadAttributes = {}
  if (appStart !== undefined) { attributes[ATTR_APP_START_MS] = appStart }
  if (routesReady !== undefined) { attributes[ATTR_ROUTES_READY_MS] = routesReady }
  if (signedIn !== undefined) { attributes[ATTR_SIGNED_IN_MS] = signedIn }
  const program = programTransfer()
  if (program) {
    attributes[ATTR_PROGRAM_BYTES] = program.bytes
    if (program.cached !== undefined) { attributes[ATTR_PROGRAM_CACHED] = program.cached }
  }
  return attributes
}
