import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useContext, useEffect, useState } from 'react'

import { RoutesContext } from '../context/routesContextObject'
import { templatedRouteOf } from '../otel/route'
import { firstReport, installActionListeners, noteCommit, observeReadKey, type ReadLoopReport, retryReadKey } from '../utils/readKeyGuard'

import { recordReadLoop } from './readLoopTelemetry'
import { canonicalWidgetEndpoint } from './widgetRequest'

const describe = (report: ReadLoopReport): string =>
  `A widget kept changing its read key without anybody acting, and was stopped: ${report.widget} on ${report.page} (${report.changes} changes, ${report.returns} back to a key it had). Parameters that alternated: ${report.names.join(', ') || '(none by name)'}`

/**
 * The guard of one widget's read key (utils/readKeyGuard). Give it the key the widget would read with; it gives back the
 * key to read with: the same one, or, once the widget is stopped, the last key that had content. In a test it throws.
 */
export const useReadKeyGuard = (widgetEndpoint: string, extrasParam: string): { extrasParam: string; stopped: boolean; retry: () => void } => {
  installActionListeners()
  const queryClient = useQueryClient()
  const [, setRetried] = useState(0)
  const routes = useContext(RoutesContext)?.routes
  const widget = canonicalWidgetEndpoint(widgetEndpoint)
  const hasContent = (key: string): boolean => queryClient.getQueryCache().findAll({ queryKey: ['widgets', widget, key] }).some((query) => query.state.data !== undefined)
  const observation = observeReadKey(queryClient, widget, extrasParam, hasContent, typeof window === 'undefined' ? '' : window.location.pathname)
  const { report } = observation
  useEffect(() => {
    if (!report || !firstReport(queryClient, report)) { return }
    // The browser's log: widget, page and the names of the parameters that alternated; and one span, marked as a fault.
    console.error(describe(report))
    recordReadLoop(report, templatedRouteOf(routes, report.page))
  }, [queryClient, report, routes])
  // Every render tells the guard whether the page is at rest: nothing in flight, no key changed anywhere for a while.
  useEffect(() => { noteCommit(queryClient.isFetching() === 0) })
  if (observation.stopped && import.meta.env.MODE === 'test') {
    // A loop in a page under test is a fault to fix, never to hide. It throws on EVERY render while the widget is stopped, not once:
    // React renders again at once after a throw, and a second render that found nothing wrong would let the page go on as if nothing
    // had happened. The log and the span above stay once.
    throw new Error(report ? describe(report) : `A widget kept changing its read key without anybody acting, and was stopped: ${widget}`)
  }
  const retry = useCallback(() => {
    retryReadKey(queryClient, widget)
    setRetried((count) => count + 1)
  }, [queryClient, widget])
  return { extrasParam: observation.stopped ? (observation.holdKey ?? extrasParam) : extrasParam, retry, stopped: observation.stopped }
}
