import type { Query } from '@tanstack/react-query'

import type { WidgetAction } from '../types/Widget'
import { getResourceRef } from '../utils/utils'

import { refuseMissingRef } from './actionNavigate'
import type { ActionRuntime } from './actionRuntime'
import type { ActionContext } from './useHandleActions'
import { canonicalWidgetEndpoint } from './widgetRequest'

type RefreshAction = Extract<WidgetAction, { type: 'refresh' }>

/**
 * Which widget reads a refresh reaches: every widget read (key `['widgets', endpoint, ...]`) whose endpoint is one of
 * `endpoints`, compared in their canonical form (canonicalWidgetEndpoint), so a ref written with its parameters in
 * another order still names the same read. Every page of a classic-pager widget is reached, and so is every extras
 * variant: a refresh is about the widget, not about the one page of it that was last shown.
 */
export const refreshMatcher = (endpoints: readonly string[]) => {
  const wanted = new Set(endpoints.map(canonicalWidgetEndpoint))
  return (query: Pick<Query, 'queryKey'>): boolean => query.queryKey[0] === 'widgets' && typeof query.queryKey[1] === 'string' && wanted.has(query.queryKey[1])
}

/**
 * The `refresh` action: read data again where it is shown, without reloading the page. Nothing is written, and the
 * address stays as it is, so what the person typed, opened or scrolled to stays where it was.
 *
 * With `resourceRefId` it reads again the widget that ref points at (one of the button's own `resourcesRefs`, the
 * widget whose read failed for a Retry), and the RESTAction that widget's data comes from with it: snowplow resolves
 * it on every read. Without one it reads again every widget of the page. A ref the button does not carry is reported
 * as any other action's missing ref, and nothing is read.
 *
 * It ends when the reads it started have ended, so a button that shows its in-flight indicator (`loading`) spins
 * until the data is there. A read that fails again is shown by the widget that made it, as the first failure was.
 */
export const runRefresh = async (action: RefreshAction, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  if (!action.resourceRefId) {
    await ctx.invalidateQueries()
    ctx.setLoading(false)

    return
  }
  const ref = getResourceRef(action.resourceRefId, runtime.resourcesRefs)
  if (!ref?.path) {
    refuseMissingRef(action, runtime, ctx)

    return
  }
  await ctx.invalidateQueries([ref.path])
  ctx.setLoading(false)
}
