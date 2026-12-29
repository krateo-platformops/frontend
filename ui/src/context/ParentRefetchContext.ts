import { createContext } from 'react'

/**
 * The refetch of the nearest widget above: the one whose status listed this child. A part snowplow
 * reported as failed is a line in its PARENT's resourcesRefs, so "Try again" (components/RefChild/
 * FailedPart) re-reads the parent. Its own module so WidgetRenderer and RefChild can both import it
 * without a cycle (RefChild imports WidgetRenderer). It returns the read's promise, for whoever must not start a
 * second one while it runs (hooks/useSseStream).
 */
export const ParentRefetchContext = createContext<(() => unknown) | null>(null)
