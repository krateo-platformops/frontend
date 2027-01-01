import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from 'react'

import { useInChromeSlot } from '../../context/ChromeSlotContext'
import { useConfigContext } from '../../context/ConfigContext'
import { EMPTY_FRAGMENT_EXTRAS, fragmentKeysOf, pickFragment } from '../../context/pageFragment'
import { useReportStopped } from '../../context/PageLoopNoticeContext'
import { FragmentExtrasProvider, PageRootReset, usePageRoot } from '../../context/PageRootContext'
import { ParentRefetchContext } from '../../context/ParentRefetchContext'
import { RenderChainProvider, inspectChain, useRenderChain } from '../../context/RenderChainContext'
import { StaleAnswerProvider } from '../../context/StaleAnswerContext'
import { OwnStaleProvider, StalePartReport, useInStaleGroup, useStaleScopeKind } from '../../context/StaleNoteContext'
import { useErrorNotice } from '../../hooks/errorNotice'
import { isWidgetArmed, isWidgetLiveRefreshEnabled } from '../../hooks/refreshSse'
import { usePublicSource } from '../../hooks/usePublicSource'
import { useTimeSwitches } from '../../hooks/useTimeSwitches'
import { useWidgetQuery } from '../../hooks/useWidgetQuery'
import { EmptyWidgetAnswerError } from '../../hooks/widgetRequest'
import { useLocale, useTranslation } from '../../i18n'
import { resolveWidgetKeys } from '../../i18n/resolveWidget'
import { EmptyFrame } from '../../startPages/CrashPage'
import { StartLoading } from '../../startPages/StartLoading'
import { useWidgetTransport } from '../../transport/widgetTransport'
import type { ServerPagination, Widget } from '../../types/Widget'
import { isAuthFailureHeldByResume } from '../../utils/authFailureHeldByResume'
import { applyPublicSource, hiddenBySource, isHiddenByData, sourcePathOf } from '../../utils/publicSource'
import { applySessionPick, sessionPickValues } from '../../utils/sessionPick'
import { markTiming, TIMING_PAGE_DRAWN } from '../../utils/userTiming'
import { getWidgetModule } from '../../widgets/registry'
import { OwnState, StateReport } from '../ChildReport'
import type { ChildState } from '../ChildReport'
import ForbiddenPage from '../ErrorState/ForbiddenPage'
import FrameForbidden from '../ErrorState/FrameForbidden'
import { useFilter } from '../FiltesProvider/FiltersProvider'
import { FreshnessBadge } from '../FreshnessBadge/FreshnessBadge'
import { ScrollPagination } from '../Pagination/ScrollPagination'
import { partitionRefs } from '../RefChild/partitionRefs'
import { NavigationNotice } from '../WidgetPage/NavigationNotice'
import { classifyRouteSourceFailure } from '../WidgetPage/routeSource'
import { PartWithoutAddress, WidgetDependencyMissing, WidgetError, WidgetErrorBoundary, WidgetForbidden, widgetIdentityOf, WidgetLoading, WidgetNotFound, WidgetSlotNotice, WidgetTimeout } from '../WidgetStates'
import type { SlotFailureKind } from '../WidgetStates'

import { LoopStoppedNote } from './LoopStoppedNote'
import { stalePartName } from './stalePartName'
import { StaleServeNote } from './StaleServeNote'
import styles from './WidgetRenderer.module.css'

/** What a read hook that says nothing about the read-loop guard (a stand-in in a test) means: not stopped. */
const NOT_STOPPED = { retry: () => undefined, stopped: false }

/** A part whose rows are cards of their own side by side, with no heading above them (List's `rowVariant`). */
const drawsCards = (data: { dataSource?: unknown; header?: unknown; headerKey?: unknown; items?: unknown; itemTemplate?: unknown } | undefined): boolean => {
  const { rowVariant } = (data?.itemTemplate ?? {}) as { rowVariant?: unknown }
  const rows = data?.dataSource ?? data?.items
  return (rowVariant === 'card' || rowVariant === 'statistic') && !data?.header && !data?.headerKey && Array.isArray(rows) && rows.length > 0
}

/** Kinds that carry one mark for everything in them (context/StaleNoteContext `useStaleGroup`). */
const MARKS_FOR_ITS_PARTS = new Set(['Card', 'PageHeader'])

/** Kinds drawn as a small control beside others: their mark sits on the frame, not in the gutter (WidgetRenderer.module.css). */
const CONTROLS = new Set(['Button', 'ButtonGroup', 'Checkbox', 'DatePicker', 'Dropdown', 'Input', 'InputNumber', 'Radio', 'RangePicker', 'Segmented', 'Select', 'Switch', 'Tag'])

type WidgetRendererProps = {
  /** A container with `hideWhenEmpty` listens: what this widget drew, once known (ChildReport). */
  onState?: (state: ChildState) => void
  /** `navigation`: the sider's menu slot. A failed read shows one muted line (NavigationNotice) instead
   *  of the full error card, which does not fit the column and which the page area explains in full. */
  failureNotice?: 'navigation'
  /**
   * `true`: this renderer draws the app's own frame (the INIT layout, Shell). A 403 on it is the whole portal refused to the signed-in
   * person, so it becomes the page that says so and carries Sign out (ErrorState/FrameForbidden); every other failure is as for any widget.
   */
  frame?: boolean
  /** a drawer or window: nothing else is beside this widget, so a part without an address says only what to do */
  alone?: boolean
  invisible?: boolean
  /**
   * The widget may not exist. A 404 for it means "nothing to apply" and renders nothing: no retry
   * loop, no not-found card, no console error. Set for a Layout's `effects` (the tenant Theme is
   * absent until an admin first saves one); every other widget keeps today's 404 handling.
   */
  optional?: boolean
  /**
   * `false`: until the widget's own answer is there nothing is drawn for it (no skeleton), for an item that is usually hidden. A failed read is still shown:
   * only the waiting is quiet. Set by a container's item (`skeleton: false` of Row and Flex).
   */
  skeleton?: boolean
  onLoadingChange?: (isLoading: boolean) => void
  prefix?: string
  widgetEndpoint: string
  wrapper?: {
    component: React.ComponentType<{ children: React.ReactNode }>
    props?: Record<string, unknown>
  }
}

const parseWidget = (
  widget: Widget,
  fetchNextPage: () => Promise<unknown> | void,
  hasNextPage: boolean,
  isFetching: boolean,
  isFetchingNextPage: boolean,
  isFetchingResourcesRefs: boolean,
  serverPagination?: ServerPagination,
  exportRequestFor?: (exportQuery: string) => { url: string; extras: string | null }
) => {
  if (typeof widget.status === 'string') {
    return null
  }

  const {
    kind,
    metadata,
    status: { resourcesRefs, widgetData },
  } = widget

  const partitioned = partitionRefs(resourcesRefs)
  const props = {
    // X4/X2: the filter below is what `navModel.isNavEntryAllowed` keys on, so it stays. The ids it
    // removes are carried alongside instead, so a container can tell a denied child from a typo'd
    // one without either of them becoming visible to the other's audience.
    // A FAILED part (allowed: false WITH an error, snowplow >= 1.12.75) is not a denial: it is shown
    // in its slot (RefChild → FailedPart), so it is kept out of deniedRefIds and passed by id instead.
    deniedRefIds: partitioned.deniedRefIds,
    // The widget's own read, as an export request. The hook owns request assembly: it supplies
    // this widget's `extras` SEPARATELY from the URL, because POST /export takes extras in the
    // body, and it omits page/perPage so snowplow's own walk covers every row. A widget supplies
    // only the query built from its columns. Undefined when there is nothing to export from.
    exportRequestFor,
    failedRefs: partitioned.failedRefs,
    resourcesRefs: { ...resourcesRefs, items: resourcesRefs?.items?.filter(({ allowed }) => allowed) ?? [] },
    // Classic server-side pager controls, threaded down to widgets that opt into
    // bounded pagination (e.g. the compositions Table). Undefined for all others.
    serverPagination,
    uid: metadata.uid,
  }

  const module = getWidgetModule(kind)

  if (!module) {
    throw new Error(`Unknown widget kind: ${kind}`)
  }

  const Component = module.component
  // NO Suspense boundary: a code-split widget (the charts) loads through widgets/lazyWidget.tsx, which shows its own skeleton as an ordinary
  // state. React shows a suspended boundary's content only 300 ms after the last placeholder, however early it is ready.
  const element = <Component {...props} widget={widget} widgetData={widgetData} />

  if (module.paginated) {
    return (
      <ScrollPagination
        fetchNextPage={fetchNextPage}
        hasNextPage={hasNextPage}
        isFetching={isFetching}
        isFetchingNextPage={isFetchingNextPage}
        isFetchingResourcesRefs={isFetchingResourcesRefs}
      >
        {element}
      </ScrollPagination>
    )
  }

  return element
}

const slotFailureKind = (status: number | undefined, timedOut: boolean): SlotFailureKind => {
  if (timedOut) { return 'timeout' }
  if (status === 403) { return 'forbidden' }
  if (status === 404) { return 'not-found' }
  return status === 424 ? 'dependency' : 'error'
}

/** A frame that is hidden, or an answer without content. An answer whose status is a text is an error the server names: it has its own message. */
const hasNothingToDraw = (answer: { status?: unknown } | undefined, hidden: boolean): boolean => {
  if (hidden || !answer?.status) { return true }
  return typeof answer.status === 'object' && !(answer.status as { widgetData?: unknown }).widgetData
}

const WidgetRendererRead = ({ failureNotice: declaredNotice, frame = false, invisible = false, onLoadingChange, optional = false, prefix, skeleton = true, widgetEndpoint, wrapper }: WidgetRendererProps) => {
  // A Menu IS the navigation, wherever it sits: a Sider that wraps it in a container never told it so. A failed
  // menu is therefore always the one muted line, because the page area explains it once (NavigationUnavailable),
  // and never a second full card with its own Retry and the server's words.
  const failureNotice = declaredNotice ?? (new URLSearchParams(widgetEndpoint.slice(widgetEndpoint.indexOf('?') + 1)).get('resource') === 'menus' ? 'navigation' as const : undefined)
  // X6: widgets render widgets, and nothing bounded that. A CR whose resourcesRefs points back at
  // an ancestor — directly or through a cycle — recursed until the browser's stack gave out. The
  // check runs BEFORE the fetch: a cycle should cost zero requests, not a request per turn of it.
  const renderChain = useRenderChain()
  const chainVerdict = inspectChain(renderChain, widgetEndpoint)

  const { isWidgetFilteredByProps } = useFilter()
  // Showing an error is shared; REACTING to one (a session resume, a trip to /login) is the signed-in
  // transport's, so a public page cannot reach either (hooks/errorNotice.tsx).
  const { showError } = useErrorNotice()
  const { config } = useConfigContext()
  const transport = useWidgetTransport()
  // In a small chrome slot a failure is one line inside the slot, not the full card (ChromeSlotContext).
  const inChromeSlot = useInChromeSlot()

  if (!widgetEndpoint?.includes('widgets.templates.krateo.io')) {
    console.warn(`WidgetRenderer received widgetEndpoint=${widgetEndpoint}, which is probably invalid. An url is expected.`)
  }

  // The WINDOW NOW COMES FROM THE CHART, not from here. A ref that wants a bounded page declares
  // `resourcesRefs.items[].slice`, and snowplow emits it into the child's own /call URL — so the
  // prewarm seed and the browser request derive their cache key from the same source. Minting the
  // params client-side keyed every `tables` widget apart from its seed and missed L1 on every
  // request (portal#235). `useWidgetQuery` still accepts `defaultPageSize` for a caller that has a
  // window of its own; nothing in the SPA has one.
  const { exportRequestFor, isFetchingResourcesRefs, openedFor, queryResult, readLoop = NOT_STOPPED, serverPagination, timedOut, widgetId } = useWidgetQuery(widgetEndpoint, { optional })
  const pageSpeaks = useReportStopped(readLoop.stopped, readLoop.retry)
  const { data: widget, dataUpdatedAt, error, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isLoading, isPending, isPlaceholderData, isStale, refetch } = queryResult
  const staleScope = useStaleScopeKind()
  const partBox = useRef<HTMLDivElement>(null)
  const inStaleGroup = useInStaleGroup()
  // THE ONE PLACE WIDGET TEXT KEYS ARE RESOLVED (issue #317). This is where a fetched widget turns into
  // what a widget component renders, so every kind gets `<field>Key` handled once, here, instead of
  // each of the 37 doing it (and the next one forgetting). It runs AFTER the fetch, on the data: the
  // query key and the cache hold the server's widget exactly as it came, and the locale is no part of
  // either, so a language change re-resolves this memo without a request. The same widget object
  // comes back when it carries no key, so a widget that has not adopted keys is unchanged.
  const locale = useLocale()
  const { t } = useTranslation()
  // A widget's `publicSource` (utils/publicSource): a small public JSON read here, whose fields fill the widget's
  // `{source:<field>}` text params BEFORE the keys resolve, and which may hide the widget (`visibleWhenSource`).
  const rawData = typeof widget?.status === 'object' ? widget.status.widgetData : undefined
  const publicSource = usePublicSource(sourcePathOf(rawData))
  // THE ONE PLACE A WIDGET'S TIME SWITCHES ARE WRITTEN (utils/timeSwitch). `{until:<ISO>|…}`, `{from:<ISO>|…}`,
  // `{count:…}` and an entry's `showFrom` / `showUntil` are decided from the page's clock, here, AFTER the
  // fetch and on the data: the cache keeps the widget as the server wrote it, so a result that was cached
  // an hour ago is right now. Written again at the instant one changes (hooks/useTimeSwitches); the same
  // widget object comes back when it has none. It is written TWICE, around the keys: BEFORE they resolve, so a
  // `{count:today:…}` handed to a message as a param reaches it as the number it counts (a `plural` reads that; as
  // text it printed "NaN"), and AFTER, because a catalog message may itself carry a switch (`{until:{end}|…}`, with
  // the instant as its param) and that text only exists once the key has resolved: left to the first pass alone it
  // was drawn as written, braces and all. The second pass finds nothing in a widget whose messages carry none.
  const sourcedWidget = useMemo(
    () => {
      if (!widget) { return widget }
      return typeof widget.status === 'object' && applyPublicSource(widget.status.widgetData, publicSource, locale) !== widget.status.widgetData
        ? { ...widget, status: { ...widget.status, widgetData: applyPublicSource(widget.status.widgetData, publicSource, locale) } }
        : widget
    },
    [widget, publicSource, locale],
  )
  // `sessionPick` (utils/sessionPick): counts only this browser can finish, from a value the session holds. Before the time switches and
  // the keys, so that what it writes (a count, a `{moment:…}`) is read by both. `picked` is that value: a change of it re-applies.
  const sourcedData = sourcedWidget && typeof sourcedWidget.status === 'object' && sourcedWidget.status !== null ? sourcedWidget.status.widgetData : undefined
  const picked = sessionPickValues(sourcedData)
  const pickedData = useMemo(
    () => applySessionPick(sourcedData, Date.now(), sourcedWidget?.sessionDayPart),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourcedData, picked, sourcedWidget?.sessionDayPart],
  )
  const pickedWidget = useMemo(
    () => (!sourcedWidget || pickedData === sourcedData || typeof sourcedWidget.status !== 'object'
      ? sourcedWidget
      : { ...sourcedWidget, status: { ...sourcedWidget.status, widgetData: pickedData } }),
    [sourcedWidget, sourcedData, pickedData],
  )
  const dataToTime = pickedWidget && typeof pickedWidget.status === 'object' && pickedWidget.status !== null ? pickedWidget.status.widgetData : undefined
  const dataInTime = useTimeSwitches(dataToTime)
  const keyedWidget = useMemo(
    () => {
      if (!pickedWidget) { return pickedWidget }
      const timed = dataInTime === dataToTime || typeof pickedWidget.status !== 'object'
        ? pickedWidget
        : { ...pickedWidget, status: { ...pickedWidget.status, widgetData: dataInTime } }
      // `locale` is an input the resolver reads through the i18n instance, not through its arguments.
      return resolveWidgetKeys(timed, `${pickedWidget.kind} @ ${widgetEndpoint}`)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pickedWidget, dataInTime, dataToTime, widgetEndpoint, locale],
  )
  const keyedData = keyedWidget && typeof keyedWidget.status === 'object' && keyedWidget.status !== null ? keyedWidget.status.widgetData : undefined
  const keyedDataInTime = useTimeSwitches(keyedData)
  const resolvedInTime = useMemo(
    () => (!keyedWidget || keyedDataInTime === keyedData || typeof keyedWidget.status !== 'object'
      ? keyedWidget
      : { ...keyedWidget, status: { ...keyedWidget.status, widgetData: keyedDataInTime } }),
    [keyedWidget, keyedDataInTime, keyedData],
  )
  // FailedPart's Try again: re-read this widget, whose status listed the failed child.
  const retryParent = useCallback(() => refetch(), [refetch])

  // Freshness signal fed to the FreshnessBadge overlaid on the rendered widget.
  // `liveArmed` is the HONEST arm-state: this widget currently has a live `/refreshes`
  // subscription open on the tab-wide stream (isWidgetArmed(widgetId)), so the green
  // "Live" dot means a push channel is genuinely open — not merely that the last fetch
  // succeeded. Replaces the earlier render-local `isSuccess && !isStale` proxy.
  // Live refresh is a signed-in channel; a transport that is not `live` (a public page) never arms it.
  const liveRefreshEnabled = isWidgetLiveRefreshEnabled(config) && transport.live
  const liveArmed = liveRefreshEnabled && isWidgetArmed(widgetId)

  useEffect(() => {
    if (onLoadingChange) {
      onLoadingChange(isLoading)
    }
  }, [isLoading, onLoadingChange])

  // THE PAGE ROOT (context/PageRootContext.tsx). The page wraps its root renderer in a PageRoot whose
  // endpoint is this one; only that renderer is the root, and it clears the context for everything
  // below it. Outside a page (chrome, a drawer, a test) there is no PageRoot and none of this runs.
  const pageRoot = usePageRoot()
  const isPageRoot = !!pageRoot && pageRoot.endpoint === widgetEndpoint
  // The page root's first commit with an answer: the page content is on screen (krateo:page-drawn).
  const rootDrawn = isPageRoot && !!widget
  useLayoutEffect(() => {
    if (rootDrawn) { markTiming(TIMING_PAGE_DRAWN, widgetEndpoint) }
  }, [rootDrawn, widgetEndpoint])
  const resolvedRoot = isPageRoot && widget && typeof widget.status === 'object' ? widget : undefined
  const bodyUnauthorized = !!widget && typeof widget.status === 'string' && widget.kind === 'Status' && widget.code === 401
  // A 401 the session resume owns (utils/authFailureHeldByResume): the modal is the message, so the widget
  // holds, on its loading state or its last good data, and re-reads once the resume succeeds.
  const errorStatus = (error as { status?: number } | null)?.status
  const heldForResume = isAuthFailureHeldByResume(error ? errorStatus : undefined, transport.session, isFetching)
    || (bodyUnauthorized && isAuthFailureHeldByResume(401, transport.session, isFetching))

  // A Status-kind body (string status) is snowplow answering an error in the body; it carries the code.
  const rootFailure = ((): { status: number | undefined } | undefined => {
    if (!isPageRoot || isPending) { return undefined }
    if (heldForResume) { return undefined }
    if (error) { return { status: (error as { status?: number } | null)?.status } }
    if (widget && typeof widget.status === 'string') { return { status: widget.code } }
    return undefined
  })()
  // The descendants' fragment extras (for a Form's own sends), computed DURING render so a Form has them from its
  // first render — the root draws its children in this same render.
  const fragmentExtras = useMemo(
    () => (pageRoot && resolvedRoot ? pickFragment(pageRoot.fragment, fragmentKeysOf(resolvedRoot)) : undefined),
    [pageRoot, resolvedRoot],
  )
  // A 401 snowplow answered IN THE BODY (a Status with code 401 on a 200). The transport decides what
  // it means, exactly as for an HTTP 401 (hooks/useWidgetQuery.ts). Signed in: the in-place session
  // resume, with the cause classified from this body (what useCatchError's 401 branch did here). On a
  // public page: public serving is off — never a session resume, which with no resume surface
  // mounted falls through to a real logout. An effect, not a call during render: on a public page it
  // changes the page's own state.
  const bodyUnauthorizedMessage = bodyUnauthorized ? widget.message : undefined
  // A layout effect that re-renders: the resume it raises must be pending BEFORE the first paint, or the
  // body's error card flashes behind the modal (the hold below reads the pending resume).
  const [, raised] = useReducer((count: number) => count + 1, 0)
  useLayoutEffect(() => {
    if (bodyUnauthorized) {
      transport.onUnauthorized({ message: bodyUnauthorizedMessage })
      raised()
    }
  }, [bodyUnauthorized, bodyUnauthorizedMessage, transport])

  // Layout effects, so a page that swaps itself for a state of its own on a failed root (the
  // public page on a 403) does so before this renderer's own error card is ever painted.
  useLayoutEffect(() => {
    if (pageRoot && resolvedRoot) { pageRoot.resolved(resolvedRoot) }
  }, [pageRoot, resolvedRoot])
  const rootFailureStatus = rootFailure?.status
  const rootFailed = !!rootFailure
  useLayoutEffect(() => {
    if (pageRoot && rootFailed) { pageRoot.failed(rootFailureStatus) }
  }, [pageRoot, rootFailed, rootFailureStatus])

  // `isPending` (not `isLoading`) keeps the loading state visible across retry
  // backoff gaps, so a not-yet-ready backend shows a skeleton — not the error
  // "red cross" — until retries are exhausted (see useWidgetQuery retry config).
  if (isPending || (heldForResume && (!widget || bodyUnauthorized))) {
    // The app's own frame has nothing around it yet: a placeholder alone would be a page with nothing to read.
    if (frame) { return <OwnState state='loading'><StartLoading language={locale} /></OwnState> }
    return <OwnState state='loading'>{skeleton ? <WidgetLoading /> : null}</OwnState>
  }

  // An optional widget that does not exist is not a failure: nothing to apply, nothing to say.
  if (error && optional && (error as { status?: number } | null)?.status === 404) {
    return <OwnState state='empty' />
  }

  if (error && !heldForResume) {
    console.error(error)
    if (failureNotice === 'navigation') {
      return <NavigationNotice failure={classifyRouteSourceFailure(error, widgetEndpoint)} />
    }
    // A slow/still-warming server (request deadline, cancelled fetch, 503/504) gets a
    // CALM, distinct timeout state — not the hard-error red cross — with a working Retry.
    // `timedOut` is the Freshness layer's classification of THIS error (useWidgetQuery),
    // reused here instead of re-classifying at the render.
    const status = (error as { status?: number } | null)?.status
    const detail = (error as { detail?: string } | null)?.detail
    if (frame && status === 403) {
      return <FrameForbidden />
    }
    // An answer that is no widget at all (nothing, or no JSON) is a frame without content, the same as the ones below that arrived empty.
    if (frame && (error instanceof EmptyWidgetAnswerError || error instanceof SyntaxError)) { return <EmptyFrame onRetry={refetch} /> }
    if (inChromeSlot) {
      return <WidgetSlotNotice detail={detail} kind={slotFailureKind(status, timedOut)} />
    }
    if (timedOut) {
      // X3: the backend's own words, when it sent any, in place of the generic "taking longer".
      return <WidgetTimeout onRetry={() => { void refetch() }} subtitle={detail} />
    }

    // The server ANSWERED, and the answer was a legitimate outcome rather than a malfunction.
    // Only 401 (session resume) and the timeout statuses were classified before, so a 403 and a
    // 500 rendered the identical red cross — distinguishable only by an HTTP status buried in a
    // free-text sentence. On a platform that scopes reads per user by design, "you may not see
    // this" is an expected state and must not be dressed as a failure. Neither is retryable.
    // A page's OWN root that the account may not read is a page-level state, with a way forward and the details an
    // administrator needs (ErrorState/ForbiddenPage); a widget inside a page keeps the in-place card.
    if (status === 403 && isPageRoot) {
      return <ForbiddenPage />
    }
    if (status === 403) {
      return <WidgetForbidden identity={widgetIdentityOf(widgetEndpoint, status)} subtitle={detail} />
    }
    if (status === 404) {
      return <WidgetNotFound identity={widgetIdentityOf(widgetEndpoint, status)} subtitle={detail} wholePage={isPageRoot} />
    }
    // 424: the widget was found, but something it depends on is not installed here (snowplow#853 —
    // before 1.12.55 this same situation answered 404 and landed on WidgetNotFound above). Absent
    // is not broken, and it is not retryable, so it gets the calm no-Retry state rather than
    // falling through to the red cross below.
    if (status === 424) {
      return <WidgetDependencyMissing onRetry={() => { void refetch() }} subtitle={detail} />
    }

    const failedToFetch = error instanceof Error && (error instanceof TypeError || error.message.includes('Failed to fetch'))
    // Prefer the backend's OWN words when the failure response carried them; `res.statusText`
    // alone is a generic HTTP phrase that says nothing about the cause.
    if (failedToFetch) {
      return <WidgetError onRetry={() => { void refetch() }} subtitle={t('app.common.widget-renderer.unreachable')} />
    }
    const technical = detail ?? t('app.common.widget-renderer.fetch-error', { reason: error instanceof Error ? error.message : t('app.common.widget-renderer.unknown-error') })
    return <WidgetError onRetry={() => { void refetch() }} technical={technical} />
  }

  // The frame may not be hidden, nor come empty: everything the person could use is inside it, and what is left without it is an empty ground.
  // Told by what arrived, since nothing is thrown. A widget inside a page keeps the rules below.
  if (frame && hasNothingToDraw(widget, isHiddenByData(rawData) || hiddenBySource(rawData, publicSource))) { return <EmptyFrame onRetry={refetch} /> }

  if (!widget) {
    // P17: "widget" is our word, not the reader's. They are looking at a page that is missing
    // a piece; say that.
    return invisible ? <OwnState state='empty' /> : <WidgetError subtitle={t('app.common.widget-renderer.part-not-loaded')} />
  }

  if (hiddenBySource(rawData, publicSource)) { return <OwnState state='empty' /> }
  // `hidden: true` (a Card's own say that it is not needed, computed by the chart from the data the card itself reads): nothing is drawn, no frame and no gap,
  // and its children are not mounted, so they are not requested (hooks/prefetchChildren does not start their reads either). It is decided HERE, after the card's own
  // answer, so a page can list a card that has nothing to show for a reader without a wrapper widget whose only job was to say so (a round of the page each).
  if (isHiddenByData(rawData)) { return <OwnState state='empty' /> }

  const { code, kind, message, status } = widget

  if (!status) {
    return <WidgetError technical={t('app.common.widget-renderer.no-status', { kind })} />
  }

  if (typeof status === 'string') {
    if (kind === 'Status') {
      // A credentials failure sends a signed-in person back to sign in — through the session, which
      // a public page does not have: there it shows the widget's error below instead.
      const { session } = transport
      if (session && code === 500 && status === 'Failure' && message?.includes('credentials')) {
        showError(
          {
            data: { message },
            message: t('app.common.widget-renderer.credentials-error', { code: code ?? '' }),
            status: code,
          },
          'notification',
          { suppressed: session.isResumePending },
        )

        session.signInAgain()
      }
      if (failureNotice === 'navigation' && typeof code === 'number' && code >= 400) {
        return <NavigationNotice failure={classifyRouteSourceFailure({ detail: message, status: code }, widgetEndpoint)} />
      }

      const params = new URLSearchParams(widgetEndpoint)

      return (
        <WidgetError onRetry={frame ? () => { void refetch() } : undefined} technical={t('app.common.widget-renderer.spec-error')}>
          <div className={styles.content}>
            <pre className={styles.pre}>
              <b>{t('app.common.widget-renderer.spec.name')}</b> {params.get('name')}
              {'\n'}
              <b>{t('app.common.widget-renderer.spec.namespace')}</b> {params.get('namespace')}
              {'\n'}
              <b>{t('app.common.widget-renderer.spec.version')}</b> {params.get('apiVersion')}
              {'\n'}
              <b>{t('app.common.widget-renderer.spec.endpoint')}</b> {widgetEndpoint}
              {'\n'}
              {'\n'}
              <b>{t('app.common.widget-renderer.spec.widget')}</b> {JSON.stringify(widget, null, 2)}
              {'\n'}
            </pre>
          </div>
        </WidgetError>
      )
    }

    return <WidgetError technical={t('app.common.widget-renderer.status-string', { kind, status })} />
  }

  if (prefix && isWidgetFilteredByProps(status.widgetData, prefix)) {
    return <OwnState state='empty' />
  }

  const ownData = typeof widget.status === 'object' ? widget.status.widgetData as { dataSource?: unknown; header?: unknown; headerKey?: unknown; items?: unknown; itemTemplate?: unknown; queryParam?: unknown; title?: unknown; titleKey?: unknown } | undefined : undefined
  const holdsWidgets = Array.isArray(ownData?.items) && ownData.items.some((item) => typeof item === 'object' && item !== null && 'resourceRefId' in item)
  // An answer that may be out of date (`mayBeOld`, hooks/widgetRequest) is said for as long as it is the one shown, also while a new filter's
  // answer is on its way, by the page in one line (context/StaleNoteContext); the part itself is only marked. A card and a page header mark
  // for everything in them, themselves included. One that merely arranges other widgets shows nothing of its own to mark; one with a title
  // does. The frame's parts carry no mark: the line names the menu and the header.
  const saysStale = widget.mayBeOld === true && !invisible && !readLoop.stopped
  const ownStale = saysStale && staleScope === 'content'
  const isMarkable = ownStale && !MARKS_FOR_ITS_PARTS.has(kind) && (!holdsWidgets || !!ownData?.title || !!ownData?.titleKey)
  const resolvedData = isMarkable && typeof resolvedInTime?.status === 'object' ? resolvedInTime.status.widgetData as { label?: unknown; title?: unknown } | undefined : undefined
  const partName = isMarkable ? stalePartName(kind, resolvedData) : undefined
  const marked = isMarkable && !inStaleGroup
  // One dot beside several cards would seem to mean the first of them: each card gets it instead, in its corner.
  const marksCards = marked && drawsCards(ownData)

  // Wrapped in a boundary so a render-time throw from THIS widget shows this widget's error card
  // instead of taking the page with it. React 19 unmounts the whole tree on an uncaught render
  // error, and the app had no boundary anywhere — so malformed `widgetDataTemplate` output (which
  // --dry-run=server never validates) blanked the page rather than failing in place.
  // `resetKey={dataUpdatedAt}` un-latches the boundary when a refetch brings new data, so a
  // transiently-bad payload does not leave the widget permanently stuck on its first bad render.
  const parsed = parseWidget(resolvedInTime ?? widget, fetchNextPage, hasNextPage && !isPlaceholderData, isFetching, isFetchingNextPage, isFetchingResourcesRefs, serverPagination, exportRequestFor)
  const renderedWidget = (
    <WidgetErrorBoundary resetKey={dataUpdatedAt} widgetId={`${kind} @ ${widgetEndpoint}`}>
      {/* A child snowplow reported as failed is a line in THIS widget's status: retrying it re-reads this widget. */}
      <ParentRefetchContext.Provider value={retryParent}>
        <StaleAnswerProvider value={isPlaceholderData}>
          {/* A form belongs to what it was read for (`openedFor`: address, route, query, drawer's object; not what an action handed the page). For another one it
              starts afresh, so nothing typed for the first is shown or sent; React would otherwise keep it when the other answer is cached. */}
          <OwnStaleProvider value={marksCards ? 'cards' : ownStale}>{kind === 'Form' ? <Fragment key={openedFor}>{parsed}</Fragment> : parsed}</OwnStaleProvider>
        </StaleAnswerProvider>
      </ParentRefetchContext.Provider>
    </WidgetErrorBoundary>
  )

  // Overlay a tiny freshness DOT on the widget ONLY when (1) the widget CR OPTS IN via
  // `spec.freshness: true` AND (2) its state is worth noticing — actively refreshing, or
  // stale. The steady/fresh state (live or just-updated) is the assumed default and
  // renders NO indicator at all: a marker on every widget, all the time, is noise not
  // signal. So the dot appears only as an exception, and only where an author asked for
  // it — the DEFAULT (no `freshness` in the spec) shows no badge ever. Skipped entirely
  // for invisible renders / live-refresh off.
  //
  // STRUCTURE STABILITY (issue #33): the wrapper `<div>` is rendered UNCONDITIONALLY
  // (only the badge inside it toggles). Wrapping only-when-noticeable changed the
  // subtree's root element type on every stale/refetch flip (Suspense ↔ div), which
  // React reconciles as unmount+remount — resetting ALL widget-local state, most
  // visibly wiping every in-progress Form field back to initialValues on each
  // live-refresh cycle. The wrapper is layout-neutral (fills the widget's slot).
  // THE PREVIOUS SELECTION'S ANSWER (hooks/previousAnswer): marked busy, and dimmed and out of reach of the pointer
  // where it is this widget's own content. A widget that holds other widgets is not dimmed (each of them says for
  // itself), and a control that writes the address is not either: it is what the person is using.
  const dimmed = isPlaceholderData && !holdsWidgets && !ownData?.queryParam

  const withFreshness = (content: React.ReactNode): React.ReactNode => {
    if (invisible) {
      return content
    }
    const isRefreshing = isFetching && dataUpdatedAt > 0
    // Opt-in gate: the badge renders ONLY for widgets whose CR declares
    // `spec.freshness: true` — and even then only for the exception states.
    const showBadge = liveRefreshEnabled && !isPlaceholderData && widget?.spec?.freshness === true && (isStale || isRefreshing)
    // The wrapper <div> renders UNCONDITIONALLY (stable subtree root → the widget never
    // remounts on a background refetch, preserving form-input state; see the remount-invariant
    // test). It is `display: contents` (layout-transparent) until a badge actually shows, so it
    // never forces sibling widgets in a horizontal Flex to collapse into equal columns (each
    // `width:100%` wrapper shrinking to a 1/N share defeats the parent CR's `justify`). When a
    // badge shows it becomes a real positioning box (`freshnessWrapActive`) for the overlay.
    return (
      <div
        aria-busy={isPlaceholderData || undefined}
        className={[styles.freshnessWrap, showBadge && styles.freshnessWrapActive, dimmed && styles.previousAnswer, marked && !marksCards && styles.stalePart, marked && CONTROLS.has(kind) && styles.staleControl].filter(Boolean).join(' ')}
        ref={partBox}
        role={marked ? 'group' : undefined}
        title={marked && partName ? t('app.widgets.stale-serve.mark', { parts: partName }) : undefined}
      >
        {content}
        {showBadge
          ? (
            <div className={styles.freshnessOverlay}>
              <FreshnessBadge
                dataUpdatedAt={dataUpdatedAt}
                isFetching={isFetching}
                isStale={isStale}
                liveArmed={liveArmed}
                onRefresh={() => { void refetch() }}
              />
            </div>
          )
          : null}
      </div>
    )
  }

  // A cycle names the two CRs involved, because that is the only thing the author can act on.
  if (chainVerdict.verdict !== 'render') {
    return invisible ? null : <WidgetError technical={chainVerdict.reason} />
  }

  // Every descendant sees this endpoint in its chain, so the check above fires one level down.
  // The page root also hands its descendants the page's fragment extras, and stops any of them
  // from taking itself for the root. Decided by `isPageRoot`, which is fixed for this renderer's
  // life, so the subtree's shape never flips (a flip would remount every widget below).
  const withChain = (content: React.ReactNode) => (
    <RenderChainProvider endpoint={widgetEndpoint}>
      {isPageRoot
        ? <PageRootReset><FragmentExtrasProvider value={fragmentExtras ?? EMPTY_FRAGMENT_EXTRAS}>{content}</FragmentExtrasProvider></PageRootReset>
        : content}
    </RenderChainProvider>
  )

  // A widget the read-loop guard stopped keeps its last content. On a page the page says so once for all of them (context/PageLoopNoticeContext); with no page around it, it says so under itself. The fragment is
  // there whether or not the line is, so the widget's own subtree never changes shape when it appears.
  // One warning at most: a widget the read-loop guard stopped is not read again, so whether its last answer was stale is beside the point.
  // With a page, a drawer or a window around it, a part that may be out of date is said there, once for all (context/StaleNoteContext);
  // that counts the widgets that hold others too (the menu is one). Without, it says it under itself, and one that holds others leaves it to them.
  let stoppedLine: React.ReactNode = null
  if (readLoop.stopped && !pageSpeaks) {
    stoppedLine = <LoopStoppedNote onRetry={readLoop.retry} />
  } else if (saysStale && staleScope) {
    stoppedLine = <StalePartReport box={partBox} name={partName} onRetry={refetch} part={widgetId} />
  } else if (saysStale && !holdsWidgets) {
    stoppedLine = <StaleServeNote onRetry={() => { void refetch() }} />
  }

  if (wrapper) {
    return <wrapper.component {...wrapper.props}>{withChain(withFreshness(renderedWidget))}{stoppedLine}</wrapper.component>
  }

  return <>{withChain(withFreshness(renderedWidget))}{stoppedLine}</>
}

/**
 * What the widget drew, told to the container that asked (`hideWhenEmpty`, components/ChildReport): `shown` unless the paths above said
 * `loading` (its own answer is not there) or `empty` (hidden, filtered out, not there), or the widget itself said it has nothing to draw.
 * The address guard reports too: a slot that is `invisible` or `optional` and has no address is `empty`; a part without an address that is drawn
 * as such is `shown` (it says what it cannot show).
 *
 * A window whose content has no address says so instead of failing. A ref that snowplow left without a path (the
 * thing it named is no longer readable to this person, for instance after their access to it ended) reaches here as
 * `undefined`; every read below takes the address apart, so one ref without it took the whole page down. It is
 * caught before any read is made, and drawn as a part that cannot be shown (PartWithoutAddress; nothing at all when the slot is
 * `invisible` or `optional`).
 */
let toldNoAddress = false

const WidgetRenderer = ({ onState, ...props }: WidgetRendererProps) => {
  if (typeof props.widgetEndpoint === 'string' && props.widgetEndpoint !== '') {
    return (
      <StateReport onState={onState} state='shown'>
        {/* A throw while reading or preparing this widget stops here. Without it the nearest boundary is the PARENT's, and every sibling goes with it. */}
        <WidgetErrorBoundary resetKey={props.widgetEndpoint} widgetId={props.widgetEndpoint}>
          <WidgetRendererRead {...props} />
        </WidgetErrorBoundary>
      </StateReport>
    )
  }
  if (props.invisible || props.optional) { return <StateReport onState={onState} state='empty'>{null}</StateReport> }
  if (!toldNoAddress) {
    toldNoAddress = true
    console.warn('A part of the page has no address: snowplow left its reference without a path.')
  }
  return (
    <StateReport onState={onState} state='shown'>
      <PartWithoutAddress alone={props.alone} />
    </StateReport>
  )
}

export default WidgetRenderer
