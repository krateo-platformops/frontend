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
import { hiddenBySource, sourcePathOf } from '../utils/publicSource'
import { writtenExtras } from '../utils/writtenExtras'
import { preloadWidgetForResource } from '../widgets/registry'

import { sharedSourceRead } from './usePublicSource'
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
  readonly transport: Pick<WidgetTransport, 'fetch' | 'get' | 'onUnauthorized'>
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
 * The envelope of a child whose Flex entry hands it `extras` (`items[].extras`). They are caller extras, which buildExtrasParam writes last and over a
 * key that is there, in place: assigning them to the parsed envelope gives the same string, which is the child's own query key.
 */
const withItemExtras = (param: string, extras: Readonly<Record<string, string>>): string => JSON.stringify({ ...(param ? JSON.parse(param) as Record<string, unknown> : {}), ...extras })

/** What each drawn child of `widget` is read with: the shared context, or one of its own for a Flex entry with `extras`, which then also holds for what is under it. */
const childReads = (widget: Widget, context: ChildReadContext): { context: ChildReadContext; endpoint: string }[] => {
  const status = typeof widget.status === 'object' ? widget.status : undefined
  const items = widget.kind === 'Flex' ? (status?.widgetData as { items?: { extras?: Record<string, unknown>; resourceRefId: string }[] } | undefined)?.items ?? [] : []
  const refs = status?.resourcesRefs?.items ?? []
  return prefetchableChildEndpoints(widget, context.search).flatMap((endpoint) => {
    const handed = items.filter((item) => refs.find(({ id }) => id === item.resourceRefId)?.path === endpoint).map((item) => writtenExtras(item.extras))
    if (!handed.some(Boolean)) { return [{ context, endpoint }] }
    return handed.map((extras) => ({ context: extras ? { ...context, childExtrasParam: withItemExtras(context.childExtrasParam, extras) } : context, endpoint }))
  })
}

/** Start the reads of the children `widget` draws, each with what its entry hands it. */
const startDrawn = (widget: Widget, context: ChildReadContext, start: (endpoints: readonly string[], context: ChildReadContext, optional: ReadonlySet<string>) => void): void => {
  const optional = optionalChildEndpoints(widget)
  for (const read of childReads(widget, context)) { start([read.endpoint], read.context, optional) }
}

/**
 * Whether the renderer will draw `widget` (the part the public source decides, `visibleWhenSource`): ONLY the rule of utils/publicSource `hiddenBySource`,
 * given what the renderer would hold, the widget's own `publicSource` read, which is the SAME shared read (usePublicSource.sharedSourceRead: one request
 * per page, whoever asks first). A source that is not named, cannot be read or is not an object is `undefined` to the renderer and so hides the widget here.
 * A widget with no `visibleWhenSource` is not gated: true at once.
 */
const drawnBySource = async (widget: Widget, context: ChildReadContext): Promise<boolean> => {
  const data = typeof widget.status === 'object' ? widget.status.widgetData : undefined
  if (!hiddenBySource(data, undefined)) { return true }
  const path = sourcePathOf(data)
  const read = path && context.transport.get ? await sharedSourceRead(context.transport.get, path) : undefined
  return !hiddenBySource(data, read?.data)
}

/** Run `start` (the reads of `parent`'s first-render children); for a widget the public source may hide, only once the source says it is drawn. */
const whenDrawn = (parent: Widget, context: ChildReadContext, start: () => void): void => {
  const data = typeof parent.status === 'object' ? parent.status.widgetData : undefined
  if (!hiddenBySource(data, undefined)) {
    start()

    return
  }
  void drawnBySource(parent, context).then((drawn) => {
    if (drawn && context.isWanted()) { start() }
  })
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
  const prefetchAnswer = (parent: Widget): void => {
    whenDrawn(parent, context, () => {
      startDrawn(parent, context, (drawn, childContext, optional) => { prefetchWidgets(queryClient, drawn, childContext, optional) })
    })
  }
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
  whenDrawn(widget, context, () => {
    startDrawn(widget, context, (drawn, childContext, optional) => { prefetchWidgets(queryClient, drawn, childContext, optional) })
  })
}
