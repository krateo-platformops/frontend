/**
 * PREFETCH CHILDREN ON ANSWER (approved 2026-11-22).
 *
 * A child's /call used to leave only after its parent's answer had been rendered and the child had
 * mounted: 22 ms after the landing's first round and 12-13 ms after each later one on the profiled
 * landing (1.8.69, stubbed snowplow), and ~72 ms a round on the demo cluster's heavier pages (snowplow's bench).
 * So the moment a widget's answer arrives, this starts the reads of the children it will draw on first
 * render (components/RefChild/renderedChildren.ts), under exactly the key each child's own query uses
 * (hooks/widgetRequest.ts). The child then finds its answer in the cache, or the read in flight, and
 * makes none of its own (react-query dedups by key; staleTime 30 s keeps it fresh until mount).
 *
 * What is not prefetched, so nothing is read that would not have been:
 *   - kinds that are not containers, and children a container does not draw on first render;
 *   - a ref that is not allowed, carries an error (a failed part), or is not a GET;
 *   - a paged child (its endpoint carries page/perPage): it keeps fetching on mount (v1);
 *   - a key already cached or in flight.
 * A failed prefetch is not retried here: it leaves an error entry, and the child's own query retries
 * on mount exactly as it does without a prefetch. A prefetched child prefetches its own children, so
 * the whole first-render tree is in flight, each level as soon as its parent answers.
 */
import type { QueryClient } from '@tanstack/react-query'

import { optionalChildRefIds, renderedChildRefIds } from '../components/RefChild/renderedChildren'
import type { WidgetTransport } from '../transport/widgetTransport'
import type { Widget } from '../types/Widget'
import { preloadWidgetForResource } from '../widgets/registry'

import { fetchWidgetPage, type WidgetRead, widgetQueryKey } from './widgetRequest'
import { shouldRetryWidgetFetch, widgetFetchRetryDelay } from './widgetRetry'

/** What a child's read shares with its parent's: the install, the transport, and the extras a widget with no caller extras sends. */
export interface ChildReadContext {
  readonly baseUrl: string
  /** buildExtrasParam with NO caller extras: what a child rendered by RefChild sends. */
  readonly childExtrasParam: string
  readonly extrasInBody: boolean
  readonly liveRefresh: boolean
  /** The search params the parent's widgets see (Tabs reads `?tab=` from them). */
  readonly search: URLSearchParams
  readonly transport: Pick<WidgetTransport, 'fetch' | 'onUnauthorized'>
  /**
   * Whether the widget whose answer started this is still displayed (its query has an observer).
   * Checked before every level, so a page left before its answers arrive starts no reads for it, and
   * a cascade under it stops. Without it a prefetch outlived its page: the next page (a test's next
   * case) saw a read it never asked for.
   */
  readonly isWanted: () => boolean
}

const PAGED = /[?&](page|perPage)=/
const NO_ENDPOINTS: ReadonlySet<string> = new Set()

/** The endpoints of the children `widget` draws on first render, that a prefetch may read. */
export const prefetchableChildEndpoints = (widget: Widget, search: URLSearchParams): string[] => {
  const status = typeof widget.status === 'object' ? widget.status : undefined
  if (!status) { return [] }
  const refs = status.resourcesRefs?.items ?? []
  return renderedChildRefIds(widget.kind, status.widgetData, search).flatMap((id) => {
    const ref = refs.find((item) => item.id === id)
    if (!ref || !ref.allowed || ref.error || ref.verb !== 'GET' || !ref.path || PAGED.test(ref.path)) { return [] }
    return [ref.path]
  })
}

/** The endpoints, among `prefetchableChildEndpoints`, of the children `widget` allows to not exist. */
const optionalChildEndpoints = (widget: Widget): Set<string> => {
  const status = typeof widget.status === 'object' ? widget.status : undefined
  const refs = status?.resourcesRefs?.items ?? []
  return new Set(optionalChildRefIds(widget.kind, status?.widgetData).flatMap((id) => refs.find((item) => item.id === id)?.path ?? []))
}

/**
 * A child's page fetch for one read, then `onAnswer` with what came back. The key (endpoint, child
 * extras) determines the read; the base URL and the transport are the query client's own, as in
 * useWidgetQuery's fetchPage.
 */
const childPages = (read: WidgetRead, onAnswer: (widget: Widget) => void) => async ({ pageParam, signal }: { pageParam: { page?: number; perPage?: number }; signal: AbortSignal }) => {
  const widget = await fetchWidgetPage(read, pageParam, signal)
  onAnswer(widget)
  return widget
}

/**
 * Start the reads of `endpoints`, each under the key its widget's own query uses, then the reads of
 * the children each answer draws on first render, level by level. The shared core of prefetchChildren
 * (the endpoints are a widget's drawn children) and of a caller that knows endpoints on its own.
 */
export const prefetchWidgets = (queryClient: QueryClient, endpoints: readonly string[], context: ChildReadContext, optionalEndpoints: ReadonlySet<string> = NO_ENDPOINTS): void => {
  // A prefetched child prefetches ITS first-render children in turn, with the same context: only the
  // page root changes the context it hands down, and the page root is never a prefetched child (the
  // route reads it). Without this the gain stopped one level down (the landing's sider Flex was
  // prefetched; its logo still waited a render).
  const prefetchAnswer = (parent: Widget): void => { prefetchWidgets(queryClient, prefetchableChildEndpoints(parent, context.search), context, optionalChildEndpoints(parent)) }
  if (!context.isWanted()) { return }
  for (const endpoint of endpoints) {
    // A code-split child (a chart) fetches its code now, beside its data, not when it mounts.
    preloadWidgetForResource(new URLSearchParams(endpoint.split('?')[1] ?? '').get('resource') ?? '')
    const queryKey = widgetQueryKey(endpoint, context.childExtrasParam)
    if (queryClient.getQueryState(queryKey)) { continue }
    const refreshWidgetId = context.liveRefresh ? JSON.stringify(queryKey) : undefined
    const read: WidgetRead = { extrasInBody: context.extrasInBody, extrasParam: context.childExtrasParam, refreshWidgetId, transport: context.transport, url: `${context.baseUrl}${endpoint}` }
    const initialPageParam: { page?: number; perPage?: number } = {}
    // The child's own retry policy (widgetRetry.ts): a child that mounts while this read is in flight
    // joins it, and would otherwise show a backend that is not ready yet as a failure at once. Only while the page is displayed, like every other read started here.
    // An optional child (a Layout's effect) that does not exist answers 404 once and is left at that.
    const optional = optionalEndpoints.has(endpoint)
    const retry = (failureCount: number, error: unknown) => context.isWanted() && shouldRetryWidgetFetch(failureCount, error, false, optional)
    void queryClient.prefetchInfiniteQuery({ initialPageParam, queryFn: childPages(read, prefetchAnswer), queryKey, retry, retryDelay: widgetFetchRetryDelay })
  }
}

export const prefetchChildren = (queryClient: QueryClient, widget: Widget, context: ChildReadContext): void => {
  prefetchWidgets(queryClient, prefetchableChildEndpoints(widget, context.search), context, optionalChildEndpoints(widget))
}
