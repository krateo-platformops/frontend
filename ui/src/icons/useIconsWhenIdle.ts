import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { loadEveryIcon } from './registry'

/** Every widget read the portal makes is cached under this key's prefix (`useWidgetQuery`). */
const WIDGET_READS = ['widgets'] as const

/**
 * The file with every icon (registry.ts) is fetched by itself once the first page has been read and drawn and the browser has nothing else
 * to do, not only when an icon outside the carried ones is asked for: a page a customer writes, or a chart naming an icon by string, then
 * finds the file already there. "The first page is read" is a page with widget reads and none of them in flight; "idle" is the browser's
 * own idle callback (a browser without one takes the next macrotask: the page has already drawn by then). A failed download leaves the
 * place of the icon empty and tells nobody (loadEveryIcon forgets it; the next asked icon tries again).
 */
export const useIconsWhenIdle = (): void => {
  const queryClient = useQueryClient()
  const inFlight = useIsFetching({ queryKey: WIDGET_READS })

  useEffect(() => {
    if (inFlight > 0 || queryClient.getQueryCache().findAll({ queryKey: WIDGET_READS }).length === 0) { return undefined }
    if (typeof window.requestIdleCallback === 'function') {
      const handle = window.requestIdleCallback(loadEveryIcon)

      return () => { window.cancelIdleCallback(handle) }
    }
    const timer = setTimeout(loadEveryIcon)

    return () => { clearTimeout(timer) }
  }, [inFlight, queryClient])
}
