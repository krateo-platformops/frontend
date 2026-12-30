import { useContext, useEffect, useRef } from 'react'

import { RoutesContext } from '../context/routesContextObject'
import { templatedRouteOf } from '../otel/route'

import { recordLiveList } from './liveListTelemetry'
import type { RefreshCredential } from './refreshCredential'
import { refreshManager, type RefreshEntry } from './refreshSse'
import { snowplowTakesRefreshKey } from './snowplowCapabilities'

/**
 * Arm a single widget on the tab-wide `/refreshes` stream while it is mounted and
 * has a captured refresh entry (its coords + the key its events arrive under,
 * recorded from the `/call` response headers — see refreshSse.recordRefreshHeaders).
 *
 * `entry` is referentially stable between identical refetches (recordRefreshHeaders
 * replaces the stored object only when the key/coords change), so the effect
 * re-arms only when the widget's subscription actually changes — not on every
 * refetch. Disarms on unmount via the cleanup. No-ops when the feature is off,
 * the response wasn't cache-keyed (no entry), the base URL is missing, or there is no
 * `credential` — the signed-in transport's session, which a public page does not have.
 */
export const useWidgetLiveRefresh = (
  widgetId: string,
  entry: RefreshEntry | undefined,
  refetch: () => unknown,
  baseUrl: string | undefined,
  enabled: boolean,
  credential: RefreshCredential | undefined,
  isFetching?: () => boolean,
  /** Another value each time a read of the query has ended, retries used up; the same one while a read runs. */
  ended = '',
): void => {
  // Read through a ref: a new function on every render must not re-arm the widget.
  const fetchingRef = useRef(isFetching)
  fetchingRef.current = isFetching
  // The same for the routes: they only name the page in the count of a list that did not arrive whole.
  const routes = useContext(RoutesContext)?.routes
  const routesRef = useRef(routes)
  routesRef.current = routes
  useEffect(() => {
    if (!enabled || !entry || !baseUrl || !credential) { return undefined }
    refreshManager.configure(baseUrl, credential, snowplowTakesRefreshKey, (outcome) => { recordLiveList(outcome, templatedRouteOf(routesRef.current, window.location.pathname)) })
    return refreshManager.arm(widgetId, entry.coords, entry.key, refetch, entry.bodyOnly, () => fetchingRef.current?.() === true, entry.quiet)
  }, [enabled, widgetId, entry, baseUrl, refetch, credential])
  useEffect(() => {
    if (ended) { refreshManager.readEnded(widgetId) }
  }, [widgetId, ended])
}
