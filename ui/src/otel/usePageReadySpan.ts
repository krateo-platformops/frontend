/**
 * `krateo.page.ready` (pageReady.ts), from the routed page.
 *
 * WHEN A NAVIGATION STARTS. Whenever the address changes to one that resolves to a templated route: the landing address (a hard
 * load, dated from `timeOrigin`: the route table arrives after sign-in, so the span is started once it can be named, and still
 * dates from the navigation) or any later one (in-app, dated from now). An address with no templated route starts nothing, and a
 * route that is not one yet when the page loads starts its span when it becomes one.
 *
 * WHEN IT ENDS, as `krateo.composition.open` ends: at the first moment no widget read is in flight, held for one macrotask so the
 * children a resolved page mounts have started theirs (the same reason, see useCompositionOpenSpan). Or at the cap, or when the user
 * leaves, whichever comes first, and only the first counts.
 *
 * The widget counts are the reads on screen at that moment: react-query's ACTIVE `widgets` queries, errored being those in the error
 * state. A read that failed is resolved, so it ends the wait like any other.
 */
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { hardLoadAttributes, hasSignedIn } from './loadTimings'
import { PAGE_READY_CAP_MS, startPageReady, type PageReadySpan, type WidgetCounts } from './pageReady'

/** Every widget read the portal makes is cached under this key's prefix (`useWidgetQuery`). */
const WIDGET_READS = ['widgets'] as const

/** The address the document was loaded at, and whether its hard load has been reported: one hard load per document. */
let landing = typeof window === 'undefined' ? '' : window.location.pathname
let hardReported = false

/** Test seam: a fresh document, optionally one loaded at another address. */
export const resetPageReadyForTests = (landingPath?: string): void => {
  hardReported = false
  if (landingPath !== undefined) { landing = landingPath }
}

/**
 * Whether the page that just resolved is the document's own load. Two ways:
 * - it is at the address the document was loaded at (a load, a reload);
 * - the document was loaded at `/`, the address that sends a person to their first page: the first page it resolves IS the load, dated from
 *   the real start and named by the page the person lands on. Not when the document took a sign-in first: the person then typed a password,
 *   and that time is not loading (the page is an in-app navigation, as every page after a sign-in always was).
 * A page restored from the browser's back-forward cache is the same document and the same JS: `hardReported` is already set, so it is not a load again.
 */
const isHardLoad = (pathname: string): boolean =>
  !hardReported && (pathname === landing || (landing === '/' && !hasSignedIn()))

export const usePageReadySpan = (route: string | null, pathname: string): void => {
  const queryClient = useQueryClient()
  const inFlight = useIsFetching({ queryKey: WIDGET_READS })
  const span = useRef<PageReadySpan | null>(null)
  const confirming = useRef<ReturnType<typeof setTimeout> | null>(null)

  const counts = (): WidgetCounts => {
    const reads = queryClient.getQueryCache().findAll({ queryKey: WIDGET_READS, type: 'active' })

    return { errored: reads.filter((read) => read.state.status === 'error').length, widgets: reads.length }
  }
  const countsRef = useRef(counts)
  countsRef.current = counts

  // A navigation starts a span; leaving (another address, or the page unmounting) before it is ready abandons it.
  useEffect(() => {
    if (route === null) {
      return undefined
    }
    const hard = isHardLoad(pathname)
    if (hard) { hardReported = true }
    const startedAt = hard ? performance.timeOrigin : Date.now()
    const current = startPageReady({ loadAttributes: hard ? hardLoadAttributes : undefined, navigation: hard ? 'hard' : 'in-app', route, startedAt })
    span.current = current
    // The cap counts from the start: a hard load dated from `timeOrigin` has already spent some of it.
    const cap = setTimeout(() => {
      if (span.current === current) {
        current.incomplete(countsRef.current())
        span.current = null
      }
    }, Math.max(0, startedAt + PAGE_READY_CAP_MS - Date.now()))

    return () => {
      clearTimeout(cap)
      if (confirming.current !== null) {
        clearTimeout(confirming.current)
        confirming.current = null
      }
      if (span.current === current) {
        current.abandoned(countsRef.current())
        span.current = null
      }
    }
  }, [route, pathname])

  useEffect(() => {
    if (span.current === null) { return }
    if (inFlight > 0) {
      if (confirming.current !== null) {
        clearTimeout(confirming.current)
        confirming.current = null
      }

      return
    }
    if (confirming.current !== null) { return }
    confirming.current = setTimeout(() => {
      confirming.current = null
      span.current?.ready(countsRef.current())
      span.current = null
    })
  }, [inFlight, route, pathname])
}
