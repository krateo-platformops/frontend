import type { WidgetActions } from './actions.generated'

/**
 * Why snowplow could not load a referenced part (snowplow >= 1.12.75): a k8s-style Status, present ONLY
 * on a failure entry (`allowed: false`, no `path`). A plain permission denial has `allowed: false` and
 * no `error`. snowplow builds `message` from the ref's coordinates only, never apiserver text or
 * identity, so it is safe to show. Classes: a type not installed (424 FailedDependency, cause
 * TypeNotInstalled), a failed discovery (the cluster's own code, else 500), an invalid apiVersion (500).
 */
export interface RefFailure {
  code?: number
  details?: { causes?: Array<{ field?: string; message?: string; reason?: string }>; group?: string; kind?: string }
  kind?: 'Status'
  message?: string
  reason?: string
  status?: 'Failure'
}

export interface ResourceRef {
  allowed: boolean
  /** Only on a part snowplow could not load; see RefFailure. */
  error?: RefFailure
  id: string
  path: string
  verb: 'GET' | 'POST' | 'DELETE' | 'PATCH' | 'PUT'
  payload: object
}

export type ResourcesRefs = {
  items: ResourceRef[]
  slice?: {
    page: number
    perPage: number
    continue: boolean
  }
}

export interface Widget<WidgetDataType = unknown> {
  /** Not from the server's answer as it is: the second read of one day (utils/sessionPick), attached by hooks/widgetRequest. */
  sessionDayPart?: { day: string; widgetData: unknown }
  /**
   * Not from the server's answer as it is: true when the answer's headers say it may be out of date (hooks/widgetRequest `saysMayBeOld`).
   */
  mayBeOld?: boolean
  /** Not from the server's answer as it is: its `Age`, the seconds since the oldest outside response in it was given (hooks/widgetRequest). */
  ageSeconds?: number
  apiVersion: string
  kind: string
  code?: number
  message?: string
  reason?: string
  metadata: {
    annotations: object
    creationTimestamp: string
    generation: number
    name: string
    namespace: string
    resourceVersion: string
    uid: string
  }
  spec: {
    actions: WidgetActions
    widgetData: WidgetDataType
    resourcesRefs: ResourcesRefs
    /**
     * Opt-in staleness indicator: when true the widget shows the stale/refreshing
     * dot overlay (exception states only). Absent/false = no badge ever (the
     * default; healthy widgets stay unmarked).
     */
    freshness?: boolean
  }
  status:
    | {
      actions: WidgetActions
      widgetData: WidgetDataType
      resourcesRefs?: ResourcesRefs
    }
    | string
}

// WidgetActions is GENERATED from the canonical fragment src/schemas/actions.schema.json
// (the single source of truth) by `npm run generate-types`. Do not hand-edit the shape —
// edit the fragment and regenerate. validate-schemas enforces that every widget's
// widgetData.actions copies that fragment verbatim, so the schema and this type can't drift.
export type { WidgetActions }

type RestAction = NonNullable<WidgetActions['rest']>[number]
type NavigateAction = NonNullable<WidgetActions['navigate']>[number]
type OpenDrawerAction = NonNullable<WidgetActions['openDrawer']>[number]
type OpenModalAction = NonNullable<WidgetActions['openModal']>[number]
type CopyAction = NonNullable<WidgetActions['copy']>[number]
type DismissAction = NonNullable<WidgetActions['dismiss']>[number]
type RefreshAction = NonNullable<WidgetActions['refresh']>[number]
type ServiceAction = NonNullable<WidgetActions['service']>[number]

export type WidgetAction = RestAction | NavigateAction | OpenDrawerAction | OpenModalAction | CopyAction | DismissAction | RefreshAction | ServiceAction

/** A rest action's own words for the write confirmation (actions.schema.json `confirmation`). */
export type RestActionConfirmation = NonNullable<RestAction['confirmation']>

/**
 * Classic server-side pager controls, produced by `useWidgetQuery` for widgets
 * for which a bounded window is in play — declared by the chart as
 * `resourcesRefs.items[].slice`, or supplied by a caller's `defaultPageSize` — and passed
 * down to the widget so its pager can jump pages WITHOUT accumulating the whole
 * dataset. `page` is 1-based; `setPage` re-keys the query to fetch that page only;
 * `pageSize` is the per-page window the request used. Undefined for non-paged widgets.
 */
export type ServerPagination = {
  page: number
  pageSize: number
  setPage: (page: number) => void
}

export type WidgetProps<T = unknown> = {
  /**
   * X4/X2 — ids the RBAC filter removed from `resourcesRefs.items`. A container uses this to tell
   * a DENIED child (render nothing: a denial reads as absence) from a TYPO'D one (render a visible
   * error). Without it the two are byte-identical once the filter has run.
   */
  deniedRefIds?: string[]
  /**
   * Parts snowplow reported as FAILED (`allowed: false` WITH an `error`), by ref id. Not in
   * `deniedRefIds`: a failure is shown in its slot (components/RefChild/FailedPart), a denial is not.
   */
  failedRefs?: Record<string, RefFailure>
  resourcesRefs: ResourcesRefs
  serverPagination?: ServerPagination
  /**
   * Builds the request for an EXPORT of this widget's own read, from an export query the widget
   * derives from its own columns (widgets/Table/tableExport.ts). A capability rather than the
   * endpoint, for the same reason `serverPagination` is: request assembly belongs to the hook that
   * fetches, which is the only thing that knows this widget's `extras` and that page/perPage must
   * be omitted.
   *
   * Returns the URL and the widget's `extras` SEPARATELY, because snowplow's POST /export takes
   * extras in the body while every other parameter stays on the query. The URL is on snowplow's
   * `/export` route, never the widget's `/call` (a POST there is the write passthrough). Undefined
   * for widgets rendered outside a query, and for a widget whose endpoint is not a `/call` read.
   */
  exportRequestFor?: (exportQuery: string) => { url: string; extras: string | null }
  uid: string
  widgetData: T
  widget?: Widget
}
