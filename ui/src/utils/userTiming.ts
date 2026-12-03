/**
 * THE PAGE-LOAD MARKS A BENCH CAN READ (User Timing).
 *
 * Three stable names, written with `performance.mark`, which is a few microseconds and a no-op where
 * the API is missing. Read them with `new PerformanceObserver(...).observe({ type: 'mark', buffered: true })`
 * or `performance.getEntriesByName(name)`; every mark's `detail` carries the endpoint it is about.
 *
 *   krateo:nav-answer       the navigation Menu's /call answered (first load: the read the shell starts
 *                           at mount, components/Shell/NavRoutesPrefetch). The page read is started in
 *                           this same task, so `page-read-start - nav-answer` is the time the frontend
 *                           itself spends between knowing the page and asking for it.
 *   krateo:page-read-start  just before the page root's /call is issued (hooks/prefetchPage, or the page
 *                           root's own query when nothing started it earlier).
 *   krateo:page-answer      the page root's /call answered (before its children are read).
 *
 *   krateo:page-drawn       the page root's first commit with its answer: the page content is on screen
 *                           (its children draw as their own answers arrive). On a landing on `/` this is
 *                           what the synchronous landing redirect moves earlier.
 *
 * `nav-answer` is written once per NAV read this module starts; the page marks are written once per page
 * read, so after a navigation there are more of them. A bench of a first load takes the first of each.
 */
export const TIMING_NAV_ANSWER = 'krateo:nav-answer'
export const TIMING_PAGE_READ_START = 'krateo:page-read-start'
export const TIMING_PAGE_ANSWER = 'krateo:page-answer'
export const TIMING_PAGE_DRAWN = 'krateo:page-drawn'

export const markTiming = (name: string, endpoint?: string): void => {
  try {
    performance.mark(name, endpoint === undefined ? undefined : { detail: { endpoint } })
  } catch {
    // Observability only: a missing or refusing Performance API must never fail a read.
  }
}
