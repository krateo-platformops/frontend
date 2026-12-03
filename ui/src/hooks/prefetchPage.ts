/**
 * THE PAGE ROOT'S READ, STARTED BY THE ROUTE (approved with the page-read-at-NAV change).
 *
 * WidgetPage mounts in the Layout widget's content slot, so its read used to start only after the
 * shell's own answer had been fetched AND rendered, ~320 ms after NAV had already said which page the
 * address shows (snowplow bench run 32, frontend 1.8.97). Once NAV answers, the shell starts that read
 * itself, under the key WidgetPage's own query will use, so WidgetPage finds it in flight or cached and
 * makes none of its own.
 *
 * The cascade below the root is prefetchChildren's, with ONE difference: whether a read is still wanted
 * is a statement about the ROUTE (the address still shows this page), not about an observer. There is no
 * observer before WidgetPage mounts, and requiring one stopped the cascade after a single level. When the
 * address leaves the page, the next level is simply not started. No timer decides anything.
 *
 * The key is `widgetQueryKey(endpoint, extrasParam)`, the root's key in useWidgetQuery: the page scope's
 * extras (search, route params, identity) and no fragment extras (the root is read before its own
 * declaration is known; PageRootContext). A paged endpoint keeps fetching on mount, like a paged child.
 */
import type { QueryClient } from '@tanstack/react-query'

import { type CapturedFragment, fragmentKeysOf, pickFragment } from '../context/pageFragment'
import type { WidgetTransport } from '../transport/widgetTransport'
import { markTiming, TIMING_PAGE_ANSWER, TIMING_PAGE_READ_START } from '../utils/userTiming'

import { prefetchChildren } from './prefetchChildren'
import { fetchWidgetPage, type WidgetRead, widgetQueryKey } from './widgetRequest'
import { shouldRetryWidgetFetch, widgetFetchRetryDelay } from './widgetRetry'

/** Whether the endpoint's own parameters ask for a page: read from the params, never from the string's order. */
const isPaged = (endpoint: string): boolean => {
  const queryStart = endpoint.indexOf('?')
  if (queryStart === -1) { return false }
  const params = new URLSearchParams(endpoint.slice(queryStart + 1))
  return params.has('page') || params.has('perPage')
}

export interface PageReadContext {
  readonly baseUrl: string
  /** The extras the page root sends: what useWidgetQuery builds for the root at page scope. */
  readonly extrasParam: string
  /** The extras a child of the root sends, given the fragment extras the root's answer declares. */
  readonly childExtrasParam: (fragmentExtras: Readonly<Record<string, string>>) => string
  /** The fragment the page was opened with (PageRootProvider captures the same one on mount). */
  readonly fragment: CapturedFragment
  /** Whether live refresh may be armed for a read (the install's switch and a signed-in transport). */
  readonly liveRefresh: boolean
  readonly search: URLSearchParams
  readonly transport: Pick<WidgetTransport, 'fetch' | 'onUnauthorized'>
  /** The address still shows this page. Checked before the root's retries and before every level below it. */
  readonly isWanted: () => boolean
}

/**
 * Start the page root's read, and its first-render subtree's as each level answers. No-op for a paged
 * endpoint or a key already known; "known" is the canonical widgetQueryKey, so the NAV spelling of a page
 * and the ref spelling of it are one.
 */
export const prefetchPage = (queryClient: QueryClient, endpoint: string, context: PageReadContext): void => {
  if (isPaged(endpoint)) { return }
  const queryKey = widgetQueryKey(endpoint, context.extrasParam)
  if (queryClient.getQueryState(queryKey)) { return }
  const read: WidgetRead = {
    extrasInBody: false,
    extrasParam: context.extrasParam,
    refreshWidgetId: context.liveRefresh ? JSON.stringify(queryKey) : undefined,
    transport: context.transport,
    url: `${context.baseUrl}${endpoint}`,
  }
  const retry = (failureCount: number, error: unknown) => context.isWanted() && shouldRetryWidgetFetch(failureCount, error)
  const queryFn = async ({ pageParam, signal }: { pageParam: { page?: number; perPage?: number }; signal: AbortSignal }) => {
    markTiming(TIMING_PAGE_READ_START, endpoint)
    const widget = await fetchWidgetPage(read, pageParam, signal)
    markTiming(TIMING_PAGE_ANSWER, endpoint)
    const childFragment = typeof widget.status === 'object' ? pickFragment(context.fragment, fragmentKeysOf(widget)) : {}
    const childExtrasInBody = Object.keys(childFragment).length > 0
    prefetchChildren(queryClient, widget, {
      baseUrl: context.baseUrl,
      childExtrasParam: context.childExtrasParam(childFragment),
      extrasInBody: childExtrasInBody,
      isWanted: context.isWanted,
      liveRefresh: context.liveRefresh && !childExtrasInBody,
      search: context.search,
      transport: context.transport,
    })
    return widget
  }
  void queryClient.prefetchInfiniteQuery({ initialPageParam: {}, queryFn, queryKey, retry, retryDelay: widgetFetchRetryDelay })
}
