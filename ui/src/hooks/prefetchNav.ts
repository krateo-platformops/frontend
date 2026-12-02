/**
 * THE NAVIGATION MENU'S READ, STARTED OUTSIDE REACT, AND ITS ANSWER HANDED ON IN THE SAME TASK.
 *
 * The page the address shows is known from the NAV answer alone (it maps every path to its page widget).
 * Until now the answer was acted on from React: a query update re-rendered `NavRoutesFromMenu`, its
 * effect set the route state, the provider re-rendered, and only a second effect started the page read.
 * Two commits and two effect flushes, behind every render the shell had queued: on snowplow's bench
 * (frontend 1.8.143) NAV answered at +122 ms and the page was requested at +479 ms, after the shell's
 * levels 2 and 3 had been rendered, with every /call itself answering in 5-28 ms. A landing on `/` is
 * worse: the redirect to the landing page is a router transition, which the same renders keep restarting.
 *
 * Here the read is a plain `prefetchInfiniteQuery`, started by a mount effect, under the key the Menu's
 * own `useWidgetQuery` uses (chrome scope: the same `chromeExtrasParam`, the same `widgetQueryKey`), so
 * the Menu, `NavRoutesFromMenu` and WidgetPage all join it: NAV is read once. `onAnswer` runs in the
 * promise that resolved the read, before React is told anything.
 *
 * Not repeated here: the children of the NAV Menu (a Menu names pages, which are routes, not children:
 * components/RefChild/renderedChildren.ts), and retry beyond the widget policy.
 */
import type { QueryClient } from '@tanstack/react-query'

import type { WidgetTransport } from '../transport/widgetTransport'
import type { Widget } from '../types/Widget'
import { markTiming, TIMING_NAV_ANSWER } from '../utils/userTiming'

import { chromeExtrasParam } from './useWidgetQuery'
import { fetchWidgetPage, type WidgetRead, widgetQueryKey } from './widgetRequest'
import { shouldRetryWidgetFetch, widgetFetchRetryDelay } from './widgetRetry'

export interface NavReadContext {
  readonly baseUrl: string
  readonly displayName: string | undefined
  readonly username: string | undefined
  readonly injectIdentity: boolean
  readonly liveRefresh: boolean
  readonly transport: Pick<WidgetTransport, 'fetch' | 'onUnauthorized'>
  /** Called with the Menu's answer, in the task that received it (or at once, for an answer already cached). */
  readonly onAnswer: (menu: Widget) => void
}

/** The NAV read's react-query key: what the Menu's own `useWidgetQuery(endpoint)` uses at chrome scope. */
export const navQueryKey = (endpoint: string, context: Pick<NavReadContext, 'displayName' | 'username' | 'injectIdentity'>) =>
  widgetQueryKey(endpoint, chromeExtrasParam(context.displayName, context.username, context.injectIdentity))

/** The last page of an infinite-query entry, as `useWidgetQuery`'s `select` shows it. */
const lastPageOf = (data: unknown): Widget | undefined => {
  const pages = (data as { pages?: Widget[] } | undefined)?.pages
  return pages?.[pages.length - 1]
}

export const prefetchNav = (queryClient: QueryClient, endpoint: string, context: NavReadContext): void => {
  const queryKey = navQueryKey(endpoint, context)
  // `onAnswer` runs once, whichever way the answer reaches us: this read's own queryFn (the same task as
  // the response), or the settled entry when another read of the key was already in flight.
  let delivered = false
  const deliver = (menu: Widget) => {
    if (delivered) { return }
    delivered = true
    try {
      context.onAnswer(menu)
    } catch (error) {
      // What is done with the answer is not the read: a fault there must not turn a good answer into a failed query.
      console.error('[nav] acting on the navigation answer failed:', error)
    }
  }
  // Already answered (a remount of the shell): there is no new answer to wait for. NOT "the entry exists":
  // the Menu's observer creates the entry while it renders, before any effect has started a read.
  const cached = lastPageOf(queryClient.getQueryData(queryKey))
  if (cached) {
    deliver(cached)
    return
  }
  const read: WidgetRead = {
    extrasInBody: false,
    extrasParam: chromeExtrasParam(context.displayName, context.username, context.injectIdentity),
    refreshWidgetId: context.liveRefresh ? JSON.stringify(queryKey) : undefined,
    transport: context.transport,
    url: `${context.baseUrl}${endpoint}`,
  }
  const queryFn = async ({ pageParam, signal }: { pageParam: { page?: number; perPage?: number }; signal: AbortSignal }) => {
    const menu = await fetchWidgetPage(read, pageParam, signal)
    markTiming(TIMING_NAV_ANSWER, endpoint)
    deliver(menu)
    return menu
  }
  void queryClient.prefetchInfiniteQuery({
    initialPageParam: {},
    queryFn,
    queryKey,
    retry: shouldRetryWidgetFetch,
    retryDelay: widgetFetchRetryDelay,
  }).then(() => {
    const settled = lastPageOf(queryClient.getQueryData(queryKey))
    if (settled) { deliver(settled) }
  })
}
