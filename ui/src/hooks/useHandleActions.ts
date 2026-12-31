import { useQueryClient } from '@tanstack/react-query'
import useApp from 'antd/es/app/useApp'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { isMutatingVerb } from '../components/BlastRadius/buildBlastRadius'
import { useConfigContext } from '../context/ConfigContext'
import { usePageActionExtrasWriter } from '../context/PageActionExtrasContext'
import { usePageParams } from '../context/PageParamsContext'
import { useRoutesContext } from '../context/RoutesContext'
import { useStaleAnswer } from '../context/StaleAnswerContext'
import { t } from '../i18n'
import { formSubmitInteraction, startFormSubmit, type InteractionHeld } from '../otel/interactions'
import { showTimeoutNotice } from '../stepup/timeoutNotice'
import { type StepUpGate, useConfiguredStepUpGate } from '../stepup/useStepUpGate'
import { runVerifyingConfirm, type VerifyRequest } from '../stepup/verifyConfirm'
import { signInToAct, useWidgetTransport } from '../transport/widgetTransport'
import type { ResourceRef, ResourcesRefs, RestActionConfirmation, Widget, WidgetAction } from '../types/Widget'
import { displayText, useResolveJqExpression } from '../utils/jq-expression'
import { navigateOrExternal } from '../utils/navigation'
import { omitSecretPaths, redactSecretValues, secretValuesOf, type SecretPath } from '../utils/secretFields'
import type { RestApiResponse } from '../utils/types'
import { getHeadersObject, getResourceRef } from '../utils/utils'
import { closeDrawer, openDrawer } from '../widgets/Drawer/Drawer'
import { openModal } from '../widgets/Modal/Modal'

import { asJsonPatch, type ChangedRuntime, refusedAsChanged, shownAsChanged, startChangedWrite } from './actionChangedWrite'
import { conflictStep, outcomeOf } from './actionConflict'
import type { EventData } from './actionEvents'
import { awaitedEventWait } from './actionEventWait'
import { handExtrasToPage } from './actionExtras'
import { type ActionFailure, httpFailure, markTransportError, unconfirmedFailure } from './actionFailure'
import { fetchWithTimeout, parseJsonResponse } from './actionFetch'
import { refuseMissingRef, runCopy, runDismiss, runNavigate, runOpenDrawer, runOpenModal, warnNextPageUnavailable } from './actionNavigate'
import { refreshMatcher, runRefresh } from './actionRefresh'
import { schedulePostWriteRevalidation } from './actionRevalidate'
import type { ActionRuntime } from './actionRuntime'
import { afterStepUp, decideStepUp, gateWrite, stepUpBeforeSend, stepUpOnRefusal } from './actionStepUp'
import { tellThrown } from './actionThrown'
import { interpolateRedirectUrl, resolveNavigationTarget, resolveWriteTarget } from './actionUrls'
import { refuseUnsupportedVerify, warnIfNotVerified } from './actionVerify'
import type { BlastRadius, BlastRadiusSet } from './blastRadius.types'
import { buildPayloadDetailed, templateBodyOf, templateJqInput } from './buildPayload'
import { withoutProvenanceHeader } from './callProvenance'
import { closeHost, useModalHost, type ModalHost } from './closeHost'
import { refuseUnbuildableGate, withRowConfirmation } from './confirmationRow'
import { buildConfirmModalProps, CONFIRM_TIMEOUT_MS, confirmWithTimeout, openConfirmModal, type VerifiedAs } from './confirmModalProps'
import { takeConfirmTurn } from './confirmTurn'
import { idleWhileConfirming } from './idleWhileConfirming'
import { noSession } from './noSession'
import { beginWriteProvenance, stampAgentCreated, type WriteOrigin, type WriteProvenance } from './provenance'
import { firstLook, recheckBeforeSend } from './readFirst'
import { handedToForm, type RefusalCause } from './refusalCauses'
import { refusalNotice, refusalToast } from './refusalToast'
import { refOfTarget, refuseUnbuildableTarget, withRowTarget } from './rowTarget'
import { runRestFanOut } from './runRestFanOut'
import { runRestOps } from './runRestOps'
import { runRestSet, type SetDispatchOptions, type WriteOp, type WriteOpResult } from './runRestSet'
import { dispatchService, type ServiceContext, serviceContext } from './runService'
import { signInOnRefusal } from './signInOnRefusal'
import { snowplowReadsCallProvenance } from './snowplowCapabilities'
import type { SseSubscriber } from './sseClient'
import { addressNow, stillAt } from './successRedirect'
import { typedNameOf } from './typedName'
import { restoredPayload, undoToastOptions } from './undoToast'
import { carriesBody, contentTypeOf, declaresContentType } from './writeContentType'

// The post-write revalidation moved to ./actionRevalidate (max-lines); the delays are re-exported for their importer.
export { POST_WRITE_REVALIDATE_DELAYS_MS } from './actionRevalidate'

// fetchWithTimeout and parseJsonResponse moved to ./actionFetch (max-lines); re-exported for their importers.
export { fetchWithTimeout, parseJsonResponse } from './actionFetch'

// buildPayload moved to ./buildPayload (max-lines); re-exported for its existing importers.
export { buildPayload, buildPayloadDetailed, templateBodyOf, templateJqInput } from './buildPayload'
// The three pure URL helpers moved to ./actionUrls, for the same reason; same re-export.
export { interpolateRedirectUrl, resolveNavigationTarget, updateNameNamespace } from './actionUrls'

// ActionRuntime moved to ./actionRuntime (max-lines); re-exported for its importers.
export type { ActionRuntime } from './actionRuntime'

/**
 * Everything the dispatcher needs from the outside, injected by the hook. Pulling
 * dispatch out of the React hook makes it a plain async function that can be unit
 * tested with a mocked context (no RTL/jsdom) and turns the per-type cases into a
 * small registry.
 */
export interface ActionContext extends ModalHost, ServiceContext {
  apiBaseUrl: string
  eventsBaseUrl: string
  /** EVENTS_API_BASE_URL: `GET /events` there holds what the stream may not have delivered. Absent: the stream alone. */
  eventsReadUrl?: string
  navigate: (path: string) => void | Promise<void>
  /** One step back in the app's history (a navigate action's `back`). */
  goBack?: () => void
  /**
   * The HITL gate. When a `radius` is supplied (mutating verbs) the confirm modal renders
   * the structured BlastRadiusConfirm — the scalar verb+gvr+cluster/ns+count+diff shape, or
   * the aggregated W0-4 SET shape (ordered op list) for an applySet; otherwise it falls
   * back to the plain "Are you sure?" prompt (read-only navigate opt-in). Resolves true only
   * when the human clicks Confirm. `confirmation` is the rest action's own words for the SAME
   * dialog (title, message, Alert, OK label; the facts fold under "What will be sent").
   */
  confirm: (radius?: BlastRadius | BlastRadiusSet, confirmation?: RestActionConfirmation, triggerDanger?: boolean, verified?: VerifiedAs, verify?: VerifyRequest) => Promise<boolean>
  /**
   * The step-up gate (src/stepup): decides, before a gated write is sent, whether the portal holds the stronger
   * sign-in the platform's list asks for, and starts getting it when it does not. Absent means nothing is gated,
   * which is what every context built without one (and every public page) gets: writes go out exactly as before.
   */
  stepUp?: StepUpGate
  resolveJq: (expression: string, values: Record<string, unknown>) => Promise<unknown>
  setLoading: (loading: boolean) => void
  /** Read the widgets again: every widget of the page, or only those read from `endpoints` (a `refresh` action). */
  invalidateQueries: (endpoints?: readonly string[]) => Promise<unknown>
  /** Hand the page's other widgets values from an answer (`on{Success,Error}SetExtras`), in page memory only; absent: no page to hand them to. */
  setActionExtras?: (values: Readonly<Record<string, unknown>>) => void
  reloadRoutes: () => void | Promise<void>
  getAccessToken: () => string
  /**
   * The shared signed-in SSE client, for an action that waits on an event (`onEventNavigateTo`).
   * The session's (transport/widgetTransport.ts), like `getAccessToken`: this module imports no SSE
   * client, and without a session there is none — the action is refused before it would subscribe.
   */
  subscribeSse: (url: string, topic: string, subscriber: SseSubscriber) => () => void
  /**
   * False when the transport in scope makes no writes (`WidgetTransport.writes`) — a public page. A snowplow write
   * (`rest`) is then refused before anything is sent: no capability probe, no /jq, no write, no
   * audit record — the person is told to sign in. Absent means signed in, so a context built
   * without it (every unit test) behaves exactly as before; the hook below always sets it.
   */
  writes?: boolean
  openDrawer: typeof openDrawer
  openModal: typeof openModal
  closeDrawer: typeof closeDrawer
  message: ReturnType<typeof useApp>['message']
  notification: ReturnType<typeof useApp>['notification']
  /** Register a teardown to run if the widget unmounts mid-action (e.g. close an SSE stream). */
  registerCleanup: (cleanup: () => void) => void
  /** W0-3 provenance flag (config.json api.PROVENANCE_ENABLED, default ON; only an explicit
   * "false" opts out). When enabled, every gated write carries the X-Krateo-Provenance header
   * (snowplow advertises `call.provenance`) or else fire-and-forgets ONE best-effort AuditRecord
   * CR after it resolves — see hooks/provenance.ts beginWriteProvenance. */
  provenanceEnabled: boolean
  /** Whether this snowplow advertises `call.provenance` (hooks/snowplowCapabilities.ts: read once
   * per session, false on an older snowplow or an unreadable /capabilities). */
  supportsCallProvenance: () => Promise<boolean>
}

const runRest = async (
  action: WidgetAction & { type: 'rest' },
  resourceRef: ResourceRef,
  url: string,
  runtime: ActionRuntime,
  ctx: ActionContext,
  // X5: filled in past the HITL gate, so the dispatcher's own catch-all can end the interaction
  // span whatever threw. Shared rather than returned because `runRest` has many exits.
  held: InteractionHeld = {}
): Promise<void> => {
  const { errorMessage, headers = [], onErrorSetExtras, onEventNavigateTo, onSuccessNavigateTo, onSuccessSetExtras, successMessage } = action
  // The success redirect below is skipped if the person has moved on from here by then (successRedirect.ts).
  const startedAt = addressNow()
  const { customPayload } = runtime
  // The form's secret fields and — only when it has any — their VALUES, to scrub from everything
  // but the write itself: template inputs, toasts, the audit outcome. Undefined = no secret
  // fields = every path below behaves exactly as it always has.
  const secretPaths = runtime.secretPaths ?? []
  const secrets = secretPaths.length > 0 ? secretValuesOf(customPayload, secretPaths) : undefined
  const scrub = <T>(text: T): T => (secrets ? redactSecretValues(text, secrets) : text)
  const { verb } = resourceRef

  // `verify` is refused up front on a shape that cannot be checked (set fabric, fan-out, event navigation); unset, this is a no-op.
  if (refuseUnsupportedVerify(action, ctx)) { return }

  // X5, BOTH SET-FABRIC BRANCHES BELOW ARE UNINSTRUMENTED, deliberately and not silently: one
  // `krateo.form.submit` would have to span N gated writes with N confirms between them, and the
  // contract excludes confirm time. Measuring that wrongly is worse than not measuring it, so a
  // set / fan-out submit produces no span and the gap is recorded in docs/observability.md.
  //
  // W3-2: `ops` routes the whole submit through the set fabric — N DISTINCT writes
  // (each entry resolves its own ref + builds its own payload) as ONE gated set.
  // Checked FIRST so ops×fanOutPath surfaces as runRestOps' mutual-exclusion error.
  // `readFirst`: read what the action depends on BEFORE anything is built (hooks/readFirst.ts). A read that fails, or a `mustHold` that
  // does not hold, sends nothing and says so; the answers (`.read.<name>`) feed everything built below, and are read again before the send.
  const looked = await firstLook(action, customPayload ?? {}, ctx)
  if (looked === null) { return }
  const { read } = looked
  const readExtra: Record<string, unknown> = read === undefined ? {} : { read }

  if (action.ops) {
    await runRestOps(action, runtime, ctx, read)

    return
  }

  // W3-1: `fanOutPath` routes the whole submit through the set fabric instead.
  if (action.fanOutPath) {
    await runRestFanOut(action, resourceRef, runtime, ctx, read)

    return
  }

  let jsonResponse: RestApiResponse | null = null

  // A config error (both nav modes set) must not slip past into a write — surface it first.
  if (onSuccessNavigateTo && onEventNavigateTo) {
    ctx.message.destroy()
    ctx.notification.error({
      description: t('app.common.actions.both-navigate'),
      message: t('app.common.actions.warning-title'),
    })
    ctx.setLoading(false)

    return
  }

  // Build the request body BEFORE the gate so the blast-radius diff shows the real create /
  // update body the write will send (not the pre-override ref payload).
  // One moment for `{now}` / `{unix}` in every build of this action: the body built again before the send is then the same body.
  const stampedAt = new Date()
  const { payload: builtPayload, secretTargets } = await buildPayloadDetailed(action, resourceRef.payload, customPayload, ctx.resolveJq, runtime.secretPaths, { at: stampedAt, read })
  // A17: an object the agent created is identifiable as such. Stamped HERE — before the gate —
  // so the label appears in the blast-radius diff the human confirms, rather than being added to
  // the body afterwards. No-op for human-originated writes and for every verb but POST.
  const payload = stampAgentCreated(builtPayload, verb, runtime.origin) as typeof builtPayload
  // What the success / error / redirect templates read as `.json` (buildPayload.ts templateBodyOf).
  const templateBody = templateBodyOf(payload, customPayload, runtime.secretPaths)
  // A Form that edits an object sends only what the person changed, as a JSON patch that tests each field first (actionChangedWrite.ts).
  const { sent: sentPlan, stop } = startChangedWrite(action, verb, runtime, secretPaths, ctx)
  if (stop) { return }

  // W0-2 HITL gate. Every MUTATING verb (POST/PUT/PATCH/DELETE) is ALWAYS gated — the human
  // must confirm the structured BlastRadius (verb+gvr+cluster/ns+object-count+diff) — regardless
  // of the CR's `requireConfirmation` opt-in (which is thus superseded for writes; it still gates
  // a read-only ref that opts in). This single chokepoint covers Form submit, row actions, AND
  // the Agentiko runAction (which already routes through this dispatcher).
  // The gated radius is kept for W0-3 provenance: the SAME shape the human confirmed is
  // logged verbatim on the audit record (reused, never rebuilt). undefined = read-only ref.
  //
  // ONE opt-out, `confirmAgentOnly`: a write to the person's own preferences, pressed by the person
  // themselves, goes straight through (they just chose it on the page). Pressed by an agent it is
  // gated like any other, and an origin that is not known to be human is never waved through.
  // Nothing was confirmed, so the provenance asserts none (`confirmed: false` below); the write is
  // audited all the same.
  const personalChoice = action.confirmAgentOnly === true && runtime.origin?.actor !== 'agent'
  // The URL the request will go to, built BEFORE the dialog: the step-up gate matches on exactly this URL, and
  // decides here so a person who has already verified sees it on the dialog they confirm (actionStepUp.ts).
  // A target built from the row is already the object's own path: the body's name and namespace do not rewrite it.
  const writeTarget = (path: string) => (action.target ? path : resolveWriteTarget(path, verb, payload, !!customPayload))
  const updatedUrl = writeTarget(url)
  const gate = isMutatingVerb(verb) ? await decideStepUp(ctx, verb, updatedUrl, runtime) : undefined
  const gated = await gateWrite(ctx, action, runtime, gate, { headers, path: writeTarget(resourceRef.path), payload, personalChoice, secretTargets, shown: shownAsChanged(sentPlan, payload), verb })
  if (gated === null) { return }

  // STEP-UP, after the confirm and before anything is sent: a gated write with no valid credential is not sent.
  const sendWith = await stepUpBeforeSend(ctx, gate, action, runtime)
  if (!sendWith) { return }

  // `readFirst`, the last look: read again, build again, and send only what the person confirmed (hooks/readFirst.ts).
  const requestOf = (body: typeof builtPayload) => {
    const stamped = stampAgentCreated(body, verb, runtime.origin) as typeof builtPayload

    return { path: action.target ? url : resolveWriteTarget(url, verb, stamped, !!customPayload), payload: stamped }
  }
  const rebuilt = async (again: Record<string, unknown>) => requestOf((await buildPayloadDetailed(action, resourceRef.payload, customPayload, ctx.resolveJq, runtime.secretPaths, { at: stampedAt, read: again })).payload)
  if (action.readFirst && read !== undefined && !(await recheckBeforeSend(action.readFirst, customPayload ?? {}, ctx, rebuilt, requestOf(builtPayload)))) { return }

  // X5 — THE INTERACTION STARTS HERE: validation has passed, the gate (if any) has been confirmed,
  // and from this point on every millisecond is the portal's. A declined confirm returned above
  // and starts nothing: the user never waited on us. `verb` is the ref's, known on every path from
  // here, which is why `http.request.method` can be always-present on this span name.
  if (runtime.interaction) { held.span = startFormSubmit({ method: verb, route: runtime.interaction.route }) }

  // W0-3 provenance, decided here — past the gate, before anything is sent: the X-Krateo-Provenance
  // header on the write where snowplow advertises `call.provenance`, else the AuditRecord POST after
  // it resolves (hooks/provenance.ts beginWriteProvenance). requestedAt is the browser clock at the
  // confirmation. Only a gated write (radius set) has provenance; a declined confirm returned above.
  const requestedAt = new Date().toISOString()
  const provenance: WriteProvenance | undefined = gated.radius
    ? await beginWriteProvenance(ctx, runtime.origin, gated.radius, { confirmed: !personalChoice, requestedAt })
    : undefined

  // The stream keeps no replay and can deliver an event late, so `GET /events` is asked too (actionEventWait.ts).
  const wait = awaitedEventWait(ctx, onEventNavigateTo?.eventReason)
  let onAwaitedEvent: (eventData: EventData) => void = () => undefined

  if (onEventNavigateTo) {
    // Subscribe through the shared sseClient rather than opening our own connection to the
    // same endpoint. Two reasons: the Notifications bell is almost always already streaming
    // /notifications, so this used to hold a second socket alongside it; and the URL now
    // carries NO credential — sseClient authenticates with `Authorization: Bearer`
    // (installer#395 — the token used to ride as ?access_token= and reach the access logs).
    const eventTimeoutSeconds = onEventNavigateTo.timeout ?? 30

    // Subscribed here, before the write. What to do with the event is handed over here and runs later.
    const unsubscribeEvents = wait.subscribe((eventData) => { onAwaitedEvent(eventData) })
    // The page the click happened on, and whether the widget has unmounted since.
    const startPath = typeof window === 'undefined' ? '' : window.location.pathname
    let detached = false

    // What is said when the event does not come: the action's own `errorMessage` when it has one, else the words
    // for "accepted, not confirmed", with the real time limit in them.
    const timeoutText = t('app.widgets.form.failure.event.what', { seconds: eventTimeoutSeconds })
    let description = timeoutText
    if (errorMessage) {
      description = errorMessage.startsWith('${')
        ? await displayText(() => ctx.resolveJq(errorMessage, templateJqInput(templateBody, secretTargets, jsonResponse, readExtra, secrets)), timeoutText)
        : errorMessage
    }

    // `unread`: nothing says the event did not come, only that it could not be looked for.
    const giveUp = (unread = false) => {
      if (!wait.received()) {
        ctx.setLoading(false)
        unsubscribeEvents()
        // The write went through; only its confirmation did not come. In the form, still open where it was sent from, it
        // is said there, beside the values. Anywhere else (the form was left, or the action is not a form's) it is a
        // notice that stays until it is closed, because the person has gone on and nothing else will tell them.
        const stillThere = !detached && (typeof window === 'undefined' || window.location.pathname === startPath)
        if (!(stillThere && runtime.onFailed?.(unconfirmedFailure(eventTimeoutSeconds, unread || description === timeoutText ? undefined : description, unread)))) {
          ctx.notification.warning({ description: unread ? t('app.widgets.form.failure.event.unread') : description, duration: 0, message: t('app.widgets.form.failure.event.title') })
        }
        // X5: the outcome the user got is this error. ERROR status and NO status code — the write
        // itself answered 2xx, so a status code here would describe the wrong thing, and the SLI
        // reads "ERROR with no code" as the failure anyway.
        held.span?.failed('timeout waiting for the awaited event')
      }
      ctx.message.destroy()
    }
    const timeoutId = setTimeout(() => { wait.lastLook(giveUp) }, eventTimeoutSeconds * 1000)

    // (7) A widget that unmounts mid-wait (a refetch re-rendered it away, or the user left)
    // keeps waiting: the timeout bounds the stream, the result still shows, and the redirect
    // happens only if the user is still on the page of the click.
    ctx.registerCleanup(() => {
      detached = true
    })

    // GUARDED on `${`, like every other resolveJq site. This one tested only TRUTHINESS, so a
    // plain-text loadingMessage ("Creating your page…") was handed to the jq resolver — which
    // warned and returned it unchanged. That pass-through was load-bearing: the resolver doubled
    // as "resolve it, or else give it back". Now that a malformed expression throws, an unguarded
    // plain message would abort the very action it was announcing.
    const loadingMessage = onEventNavigateTo.loadingMessage?.startsWith('${')
      ? await displayText(() => ctx.resolveJq(onEventNavigateTo.loadingMessage!, templateJqInput(templateBody, secretTargets, jsonResponse, readExtra, secrets)), t('app.common.actions.waiting-redirect'))
      : onEventNavigateTo.loadingMessage || t('app.common.actions.waiting-redirect')

    ctx.message.loading(loadingMessage, eventTimeoutSeconds)

    // The awaited event, live or read: actionEventWait hands it over once; the redirect/notify tail is async.
    onAwaitedEvent = (eventData: EventData) => {
      if (onEventNavigateTo.reloadRoutes !== false) {
        void ctx.reloadRoutes()
      }

      clearTimeout(timeoutId)

      void (async () => {
        const redirectUrl = await (async () => {
          // if it starts with ${ resolve via the JQ endpoint, otherwise use the legacy method
          if (onEventNavigateTo.url.startsWith('${')) {
            // An address that could not be worked out is no address: nothing is navigated to (the notice below says so).
            return displayText(() => ctx.resolveJq(onEventNavigateTo.url, templateJqInput(templateBody, secretTargets, jsonResponse, { ...readExtra, event: eventData }, secrets)), undefined)
          }

          if (customPayload) {
            return interpolateRedirectUrl(omitSecretPaths(customPayload, secretPaths), onEventNavigateTo.url)
          }

          return onEventNavigateTo.url
        })()

        if (!redirectUrl) {
          ctx.message.destroy()
          ctx.notification.error({
            description: t('app.common.actions.redirect.undefined-route'),
            message: t('app.common.actions.redirect.error-title'),
          })
          held.span?.failed('the awaited event resolved no redirect target')

          return
        }

        const defaultSuccess = t('app.common.actions.success.description')
        let successDescription = defaultSuccess
        if (successMessage) {
          successDescription = successMessage.startsWith('${')
            ? await displayText(() => ctx.resolveJq(successMessage, templateJqInput(templateBody, secretTargets, jsonResponse, { ...readExtra, event: eventData }, secrets)), defaultSuccess)
            : successMessage
        }

        ctx.message.destroy()
        ctx.notification.success({ description: successDescription, message: t('app.common.actions.success.title') })
        // X5: the outcome is on screen, so the interaction ends HERE — before the detach check
        // below, which decides only whether to also REDIRECT. The toast is raised app-wide whether
        // or not the widget is still mounted, so this is never an abandonment: what ended the span
        // is the awaited event, not the user leaving.
        held.span?.ok()

        ctx.setLoading(false)
        if (detached && typeof window !== 'undefined' && window.location.pathname !== startPath) {
          return
        }
        closeHost(ctx)
        void ctx.navigate(redirectUrl)
      })()
    }
  }

  const headersObject = getHeadersObject(headers)
  if (!headersObject) {
    ctx.message.destroy()
    ctx.notification.error({ description: t('app.common.actions.headers-format'), message: t('app.common.actions.error-title') })
    held.span?.failed('the action\'s headers are not in the key: value format')

    return
  }

  const shouldSendPayload = carriesBody(verb)

  const requestHeaders = {
    // A body without a declared type goes out as text/plain, which the apiserver refuses (415):
    // default it the way the set fabric does. One the chart declares (json-patch, strategic-merge…)
    // wins unchanged — matched case-insensitively, so it is never sent twice.
    ...(shouldSendPayload && !declaresContentType(headersObject) ? { 'Content-Type': contentTypeOf(verb) } : {}),
    // A widget's own headers never assert provenance: that header is the portal's, sent once. A patch of only what changed is a JSON patch
    // whatever type the action declared; a target that refuses it answers 415, which is shown.
    ...withoutProvenanceHeader(sentPlan ? asJsonPatch(headersObject) : headersObject),
    Accept: 'application/json',
    // The step-up credential rides ONLY on a request that matched a gated entry; every other request keeps the session's.
    Authorization: `Bearer ${sendWith.credential?.token ?? ctx.getAccessToken()}`,
    // A scalar write is op 0 of a confirmed set of one.
    ...provenance?.headerFor(0),
  }

  // W0-3 provenance (record path): settled only AFTER the write resolves — success, HTTP failure,
  // or network throw. On the header path settling is a no-op: snowplow recorded the write.
  // An object that exists already may have an event of this reason from before: those are noted now, ahead of the
  // write, so that the look-up never takes one of them for the answer. A POST makes a new object, which has none.
  if (onEventNavigateTo && verb !== 'POST') { await wait.noteEarlierEvents() }

  let res = await fetchWithTimeout(updatedUrl, {
    body: shouldSendPayload ? JSON.stringify(sentPlan ? sentPlan.ops : payload) : undefined,
    headers: requestHeaders,
    method: verb,
  }).catch((error: unknown) => {
    // The request itself failed (network error / timeout abort) — still an attempted write:
    // record it (fire-and-forget, best-effort), then rethrow to the dispatcher's catch.
    provenance?.settle({ message: scrub(error instanceof Error ? error.message : String(error)), ok: false, status: 0 })
    throw markTransportError(error)
  })

  // Empty/204 bodies (e.g. a successful DELETE) → {} via parseJsonResponse.
  const responseText = await res.text()

  jsonResponse = parseJsonResponse(responseText)

  ctx.setLoading(false)

  // W0-3: ONE audit record per resolved gated write — success AND failure both land here,
  // carrying the radius the human confirmed. Fire-and-forget inside recordProvenance (void,
  // never awaited): it can never block, delay, or fail the primary write.
  provenance?.settle(outcomeOf({ jsonResponse, res }, secrets, scrub))

  // A patch refused as invalid is somebody else's change when a field the person changed is no longer what the form opened with.
  if (sentPlan && res.status === 422 && await refusedAsChanged(sentPlan, runtime, ctx, { token: sendWith.credential?.token ?? ctx.getAccessToken(), url: updatedUrl })) {
    return held.span?.failed('a field the person changed was changed by somebody else')
  }

  const evaluateWith = (expression: string, extra: Record<string, unknown>) => ctx.resolveJq(expression, templateJqInput(templateBody, secretTargets, jsonResponse, { ...readExtra, ...extra }, secrets))

  // A 409 on a write that carries a resourceVersion and asked for `onConflict`: read again, compare, send once more (actionConflict.ts).
  // The repeat is a write too: what the action reads first is read again and checked right before it, by the same check as before the first send.
  const beforeRepeat = action.readFirst && read !== undefined ? () => recheckBeforeSend(action.readFirst!, customPayload ?? {}, ctx, rebuilt, requestOf(builtPayload)) : undefined
  const again = await conflictStep({ action, beforeRepeat, ctx, evaluate: evaluateWith, payload, radius: gated.radius, requestedAt, runtime, scrub, secrets, status: res.status }, { headers: requestHeaders, method: verb, token: sendWith.credential?.token ?? ctx.getAccessToken(), url: updatedUrl }, !personalChoice)
  // The check said why and nothing was sent a second time: the first refusal is not shown as if the write had been tried again.
  if (again?.kind === 'withheld') { return held.span?.failed('the repeat was not sent: what the action reads first no longer holds') }
  // eslint-disable-next-line require-atomic-updates -- the first answer is replaced by the repeat's, on purpose
  if (again?.kind === 'sent') { ({ jsonResponse, res } = again.sent) }
  // When the repeat was not made because something the page showed had changed, `.shown` and `.current` reach the extras.
  const evaluate = (expression: string) => evaluateWith(expression, again?.kind === 'stopped' ? { current: again.current, shown: again.shown } : {})

  if (!res.ok) {
    // The platform asking for a stronger sign-in is not an error: ask, and reopen the action (actionStepUp.ts).
    const stepped = await stepUpOnRefusal(ctx, { body: jsonResponse, status: res.status }, sendWith.credential, action, runtime, { confirms: !personalChoice, method: verb, url: updatedUrl })
    if (stepped) { return afterStepUp(stepped, held, () => runRest(action, resourceRef, url, { ...runtime, askedAgain: true }, ctx, held)) }
    if (signInOnRefusal(ctx, res.status, jsonResponse, runtime.onFailed)) { return held.span?.failed('the session had ended') }
    await handExtrasToPage(onErrorSetExtras, evaluate, ctx.setActionExtras)
    // A 422 Invalid with field causes is the form's to show on its fields (Form.tsx onRefused).
    if (handedToForm(res.status, jsonResponse, runtime.onRefused, scrub)) {
      ctx.message.destroy()
      held.span?.failed('the write was refused')

      return
    }
    const refusal = await refusalNotice(res.status, jsonResponse, scrub, errorMessage || (again?.kind === 'stopped' ? t('app.common.actions.conflict-changed') : undefined), evaluate, action.errorMessageCases)

    ctx.message.destroy()
    // The Form shows any other failure of its own submit inline, above its action bar.
    if (runtime.onFailed?.(httpFailure(res.status, jsonResponse, scrub, refusal.own ? refusal.description : undefined, res.headers, action.errorDetails))) { return held.span?.failed('the write was refused') }
    // The blast radius says what was refused (resource, namespace), so the sentence can name it.
    ctx.notification.error({ ...refusalToast(res.status, jsonResponse, scrub, refusal.own ? refusal.description : undefined, refusal, { namespace: gated.radius?.namespace, resource: gated.radius?.gvr.resource, verb }, action.errorDetails) })
    // X5: ERROR status, and NO `http.response.status_code` even though `res.status` is right here.
    // The key must be ALWAYS present or ALWAYS absent per span name (it is a metric dimension with
    // no default), and a network failure or an event timeout has no status to carry — so carrying
    // it here would split `krateo.form.submit` into two series. Resist adding it.
    held.span?.failed('the write was refused')

    return
  }

  // The write answered 2xx; did it take effect? When not, the person is warned here (actionVerify.ts) in place of the
  // success toast below, and nothing that follows only a success runs. The refetch at the end runs as ever.
  const verifyFailed = await warnIfNotVerified(action, ctx, held, evaluate)

  if (!verifyFailed) { runtime.onSucceeded?.() }

  if (jsonResponse.metadata?.uid) {
    wait.objectKnown(jsonResponse.metadata.uid, jsonResponse.metadata.namespace)
  }

  if (!onEventNavigateTo && !verifyFailed) {
    closeHost(ctx)

    const actionName = ({ DELETE: 'deleted', POST: 'created' } as Record<string, string | undefined>)[verb] ?? 'updated'

    // Empty responses (e.g. DELETE 204) carry no metadata — fall back to the request payload's.
    const resourceName = jsonResponse.metadata?.name ?? payload?.metadata?.name
    const resourceNamespace = jsonResponse.metadata?.namespace ?? payload?.metadata?.namespace
    const defaultDescription = t('app.common.actions.written.description', { name: String(resourceName), namespace: String(resourceNamespace), verb: actionName })
    const written = successMessage?.startsWith('${') ? await displayText(() => evaluate(successMessage), defaultDescription) : successMessage
    const description = written || defaultDescription

    // The notification title (antd `message`) MUST be present — a successful k8s write returns the
    // OBJECT (no `.message` field), so `jsonResponse.message` is usually undefined, and antd renders
    // a title-less (effectively invisible) toast. Fall back to a verb-aware headline so every widget
    // action reliably shows a titled success toast.
    const successTitle = scrub(jsonResponse.message) || t('app.common.actions.written.title', { verb: actionName })
    // An action that can be taken back says so, and carries the way (undoToast.tsx): Undo sends the same
    // request again with the fields it replaced put back. It is a write of its own, so it goes through
    // this same function (its confirmation, its audit record), pressed by a person whoever pressed the
    // action first.
    const undoKey = `undo-${resourceRef.path}`
    // A read changed nothing, so there is nothing to announce unless the action words it itself.
    if (isMutatingVerb(verb) || successMessage) {
      ctx.notification.success({
        ...undoToastOptions(action, undoKey, () => {
          ctx.notification.destroy(undoKey)
          void runRest({ ...action, payload: restoredPayload(action.payload, action.undo?.restore ?? []), payloadToOverride: undefined, successMessage: t('app.common.actions.undone'), undo: undefined }, resourceRef, url, { ...runtime, origin: undefined }, ctx)
        }),
        description,
        message: successTitle,
      })
    }
    // X5: the outcome is rendered — the span ends OK here. Everything after it (cache
    // invalidation, an onSuccess redirect, the staggered re-invalidations) is the portal catching
    // up with a write the user has already been told about.
    held.span?.ok()
  }

  if (!verifyFailed) { await handExtrasToPage(onSuccessSetExtras, evaluate, ctx.setActionExtras) }

  await ctx.invalidateQueries()

  if (onSuccessNavigateTo && !verifyFailed) {
    closeHost(ctx)

    // The write is made: an address that could not be worked out is not navigated to, and the person is told.
    const onSuccessUrl = onSuccessNavigateTo.startsWith('${')
      ? await displayText(() => ctx.resolveJq(onSuccessNavigateTo, templateJqInput(templateBody, secretTargets, jsonResponse, readExtra, secrets)), undefined)
      : onSuccessNavigateTo
    if (onSuccessUrl === undefined) { warnNextPageUnavailable(ctx, isMutatingVerb(verb)) }

    if (onSuccessUrl) {
      // SPA navigation — NOT window.location.replace. A hard reload remounted the whole app,
      // which (a) closed the Agentiko rail + wiped its conversation and (b) 404'd because the
      // server was asked for a client-only route. Routes are static conventions now, so no full
      // reload is needed; invalidate first so the destination reflects the just-written object.
      await ctx.invalidateQueries()
      if (stillAt(startedAt)) { void ctx.navigate(onSuccessUrl) }
    }
    return
  }

  // Skipped for event-driven actions: they navigate on their awaited event, not on a refetch.
  if (!onEventNavigateTo) { schedulePostWriteRevalidation(ctx) }
}

/**
 * Pure action dispatcher: resolves the action's target then routes it to the
 * per-type handler (the registry). Side effects come in through `ctx`, so this is
 * unit-testable without React — the hook below is a thin wrapper that builds `ctx`.
 */
export const dispatchAction = async (declared: WidgetAction, runtime: ActionRuntime, baseCtx: ActionContext): Promise<void> => {
  // A confirmation written once for every row names the row that was clicked (confirmationRow.ts).
  const action = withRowConfirmation(declared, runtime.customPayload)
  if (!action) { return refuseUnbuildableGate(baseCtx.notification) }
  const displaysLoading = 'loading' in action && !!action.loading?.display
  const ctx = idleWhileConfirming(baseCtx, displaysLoading)
  // X5: the interaction span, once `runRest` is past the gate and has started one. Held in a box
  // rather than returned so the catch below — the dispatcher's existing catch-all for every
  // unhandled throw — is also the span's, whatever path threw. First end wins, so a throw on the
  // tail of an already-reported outcome cannot overwrite it.
  const held: InteractionHeld = {}
  if (displaysLoading) { ctx.setLoading(true) }

  if (action.type === 'dismiss') { return runDismiss(ctx) }
  if (action.type === 'navigate' || action.type === 'copy') {
    await (action.type === 'copy' ? runCopy(action, runtime, ctx) : runNavigate(action, runtime, ctx))
    ctx.setLoading(false)

    return
  }

  // Read again, write nothing (actionRefresh.ts).
  if (action.type === 'refresh') { return runRefresh(action, runtime, ctx) }

  // A change to a service: no ref to resolve, no Kubernetes write (runService.tsx).
  if (action.type === 'service') { return dispatchService(action, runtime, ctx) }

  const declaredRef = 'resourceRefId' in action && action.resourceRefId ? getResourceRef(action.resourceRefId, runtime.resourcesRefs) : refOfTarget(action)
  // A target built from the row (rowTarget.ts): nothing is sent to one that cannot be built.
  const resourceRef = declaredRef && withRowTarget(action, declaredRef, runtime.customPayload)
  if (declaredRef && !resourceRef) { return refuseUnbuildableTarget(ctx) }

  if (!resourceRef) {
    // A missing or denied ref returns here: the spinner raised above would never be cleared.
    refuseMissingRef(action, runtime, ctx)

    return
  }

  // A public page's transport makes no writes. Refused HERE, before runRest builds
  // anything: building a write already reaches the network (the provenance capability probe, /jq
  // for payload overrides), and none of that may run on an anonymous transport. Drawers and modals
  // still open, and `navigate` was handled above.
  if (action.type === 'rest' && ctx.writes === false) {
    ctx.setLoading(false)
    ctx.message.destroy()
    ctx.notification.info({ description: signInToAct(), message: t('app.common.actions.sign-in.title') })

    return
  }

  const url = ctx.apiBaseUrl + resourceRef.path

  try {
    switch (action.type) {
      case 'openDrawer':
        await runOpenDrawer(action, resourceRef, ctx, runtime)
        break
      case 'openModal':
        await runOpenModal(action, resourceRef, ctx, runtime)
        break
      case 'rest':
        await runRest(action, resourceRef, url, runtime, ctx, held)
        break
      default:
        break
    }
  } catch (error) {
    ctx.message.destroy()
    // X5: whatever threw, the interaction failed and the notification below IS its outcome.
    held.span?.failed(error instanceof Error ? error.name : 'unhandled error')
    tellThrown(error, ctx, runtime.onFailed)
  } finally {
    ctx.setLoading(false)
  }
}

export const useHandleAction = () => {
  const navigate = useNavigate()
  // The transport owns the credential (transport/widgetTransport.ts). Signed in, its session's
  // token getter is the same `getAccessToken` this hook used to import; anonymous, there is no
  // session, writes are refused in dispatchAction, and the getter only throws.
  const { onUnauthorized, service, session, writes } = useWidgetTransport()
  // The PAGE's params, also in a drawer or a dialog: those are mounted beside the page, where useParams() is empty.
  const pageParams = usePageParams()
  const staleAnswer = useStaleAnswer()
  const getAccessToken = session?.getAccessToken ?? noSession
  const subscribeSse = session?.subscribeSse ?? noSession
  const queryClient = useQueryClient()
  const { message, modal, notification } = useApp()
  const { config } = useConfigContext()
  // `routes` is the router's live table — the source of the TEMPLATED route an interaction span
  // carries (X5). `reloadRoutes` is the existing consumer.
  const { reloadRoutes, routes } = useRoutesContext()
  const [isActionLoading, setIsActionLoading] = useState<boolean>(false)
  const resolveJq = useResolveJqExpression()
  const modalHost = useModalHost()
  const { set: setActionExtras } = usePageActionExtrasWriter()

  // Teardowns for in-flight actions (e.g. open SSE streams) — run on unmount so a
  // pending action doesn't leak its connection past the component's lifetime.
  const cleanupsRef = useRef<Set<() => void>>(new Set())

  // Guards the single HITL confirm gate against re-entrancy: at most ONE confirm modal
  // may be open at a time (see ctx.confirm below).
  const confirmOpenRef = useRef<boolean>(false)
  useEffect(() => () => {
    cleanupsRef.current.forEach((cleanup) => { cleanup() })
    cleanupsRef.current.clear()
  }, [])

  const stepUpGate = useConfiguredStepUpGate(getAccessToken)

  const buildCtx = (): ActionContext => ({
    apiBaseUrl: config?.api.SNOWPLOW_API_BASE_URL ?? '',
    closeDrawer,
    // Non-blocking confirmation (antd Modal) instead of the blocking window.confirm. When a
    // blast radius is supplied (every mutating write — W0-2), render the structured
    // BlastRadiusConfirm — the scalar verb+gvr+cluster/ns+object-count+diff shape, or the
    // aggregated ordered-op list for a W0-4 set — as the modal body and title the intent;
    // otherwise keep the plain "Are you sure?" prompt (read-only opt-in). The props (incl.
    // the raised zIndex that keeps this gate ABOVE the Agentiko preview Drawer) are built by
    // the pure buildConfirmModalProps so the fix is unit-testable. The Confirm button goes
    // danger for anything irreversible (a DELETE, or a set containing one).
    confirm: (radius?: BlastRadius | BlastRadiusSet, confirmation?: RestActionConfirmation, triggerDanger?: boolean, verified?: VerifiedAs, verify?: VerifyRequest) => new Promise<boolean>((resolve) => {
      const refuse = () => { resolve(false) }
      const open = (settled: () => void) => {
        // The typed-name gate (`typeToConfirm`), kept here so it survives the dialog being rebuilt.
        const typed = typedNameOf(confirmation)
        // Never open the dialog without the gate it was asked to carry.
        if (typed?.expected === '') {
          refuse()
          settled()
          return
        }
        // A gated write with no credential: this same dialog is where the person verifies (stepup/verifyConfirm.ts).
        if (verify) {
          if (verify.applied) { setIsActionLoading(false) }
          void runVerifyingConfirm({
            authnBase: config?.api.AUTHN_API_BASE_URL ?? '',
            base: (line) => buildConfirmModalProps(radius, () => undefined, () => undefined, confirmation, triggerDanger, line, typed),
            host: modal,
            onSessionEnded: session?.sessionEnded,
            request: verify,
            returnTo: `${window.location.pathname}${window.location.search}`,
            timeoutMs: CONFIRM_TIMEOUT_MS,
            typed,
          }).then(resolve, refuse).finally(settled)
          return
        }
        // DENY ON SILENCE. The promise settles only on a click, so an unanswered dialog hung
        // forever — and because the guard stays true while one is open, every LATER action
        // was refused. Walking away from the screen therefore turned every
        // subsequent action into a silent no-op. confirmWithTimeout denies after the window,
        // destroys the dialog, and clears the guard through the same settle path as a click.
        void confirmWithTimeout(
          (onOk, onCancel) => openConfirmModal(modal, () => buildConfirmModalProps(radius, onOk, onCancel, confirmation, triggerDanger, verified, typed), typed),
          CONFIRM_TIMEOUT_MS,
          settled,
          // Said, and held until closed: the dialog is gone and nothing was sent (the person's click on OK is what sends).
          () => { showTimeoutNotice('confirm') },
        ).then(resolve, (error: unknown) => {
          // A dialog that could not be opened is a no, and gives its turn back.
          console.error('[confirm] the dialog could not be opened:', error)
          refuse()
          settled()
        })
      }
      // A single user gesture could dispatch the action twice, stacking a second identical confirm: while one is open a further
      // one is refused. The verification of a set that is part written waits for its turn instead (confirmTurn.ts).
      const waits = (verify?.applied ?? 0) > 0
      // While it waits nobody is asked anything yet, so the control stays shown as working.
      if (waits) { setIsActionLoading(true) }
      takeConfirmTurn({ guard: confirmOpenRef, open, refuse, waits })
    }),
    eventsBaseUrl: config?.api.EVENTS_PUSH_API_BASE_URL ?? '',
    eventsReadUrl: config?.api.EVENTS_API_BASE_URL,
    getAccessToken,
    ...modalHost,
    // Scope post-action invalidation to widget queries (key ['widgets', ...]) instead of
    // ALL queries — a blank invalidate also refetched the SSE-maintained `events` cache
    // and everything else. Any widget may show the mutated resource, so refresh them all.
    // A `refresh` action that names a widget reads that widget alone (actionRefresh.ts).
    goBack: () => { void navigate(-1) },
    invalidateQueries: (endpoints?: readonly string[]) => queryClient.invalidateQueries(endpoints ? { predicate: refreshMatcher(endpoints) } : { queryKey: ['widgets'] }),
    message,
    navigate: (path: string) => navigateOrExternal(navigate, path, resolveNavigationTarget),
    notification,
    openDrawer,
    openModal,
    // W0-3 provenance: default ON — every gated portal write fire-and-forgets ONE best-effort
    // AuditRecord CR (the audit/remediation-outcome loop depends on it). Emission is strictly
    // best-effort: a missing CRD (404)/RBAC (403)/network error is swallowed and never blocks the
    // primary write (see hooks/provenance.ts), so on-by-default is safe even on a CRD-less cluster.
    // Arrives from config.json as a STRING (installer componentValues carry "true"/"false"/""); the
    // ONLY way to disable is an EXPLICIT false / "false" — absent/empty ("") resolves ON.
    provenanceEnabled: config?.api.PROVENANCE_ENABLED !== false && config?.api.PROVENANCE_ENABLED !== 'false',
    registerCleanup: (cleanup: () => void) => { cleanupsRef.current.add(cleanup) },
    reloadRoutes,
    resolveJq,
    setActionExtras,
    setLoading: setIsActionLoading,
    stepUp: writes && session ? stepUpGate : undefined,
    subscribeSse,
    supportsCallProvenance: () => snowplowReadsCallProvenance(config?.api.SNOWPLOW_API_BASE_URL ?? '', getAccessToken),
    writes: writes && !!session,
    ...serviceContext({ onUnauthorized, service }, pageParams, writes && !!session),
  })

  const handleAction = async (
    action: WidgetAction,
    resourcesRefs: ResourcesRefs,
    customPayload?: Record<string, unknown>,
    widget?: Widget,
    // W0-3 origin tag — omitted by every widget call site (default {actor:'human'});
    // only the Agentiko bridge passes an agent origin.
    origin?: WriteOrigin,
    // X2 — the caller's `deniedRefIds` prop. Optional so a call site that has none behaves exactly
    // as before: an absent ref is still reported as a broken definition, which is correct when
    // nothing was filtered.
    deniedRefIds?: string[],
    // The submitting Form's secret fields (utils/secretFields.ts); only the Form passes them.
    secretPaths?: readonly SecretPath[],
    // X5 — the SLO interaction this dispatch is. Only the Form passes it ('form.submit'); the
    // ROUTE is resolved here rather than by the caller, because the templated route comes from the
    // router's table and a widget has no business matching URLs.
    interaction?: 'form.submit',
    // The Form's: takes over a 422 that names fields (ActionRuntime.onRefused).
    onRefused?: (causes: RefusalCause[], message?: string) => boolean, triggerDanger?: boolean,
    // The Form's: takes over every other failure of its submit (ActionRuntime.onFailed).
    onFailed?: (failure: ActionFailure) => boolean,
    // Set only by a widget reopening an action after a step-up the cluster asked for (ActionRuntime.stepUpAcr).
    stepUpAcr?: string,
    // The Form's: the write was accepted (ActionRuntime.onSucceeded).
    onSucceeded?: () => void,
    // The Form's, when it edits an object: what it was opened with (ActionRuntime.changed).
    changed?: ChangedRuntime
  ) => {
    // The widget still shows the previous selection (context/StaleAnswerContext): what it would act on is not what
    // the address names, so nothing runs until the new answer is there.
    if (staleAnswer) { return }
    // `formSubmitInteraction` resolves the TEMPLATED route and returns undefined when there is
    // none — no templated route, no span (otel/route.ts): a concrete path would poison the metric's
    // series cap, and a missing key would split the span name into two series.
    const asInteraction = formSubmitInteraction(routes, interaction === 'form.submit')
    await dispatchAction(action, { changed, customPayload, deniedRefIds, interaction: asInteraction, onFailed, onRefused, onSucceeded, origin, resourcesRefs, secretPaths, stepUpAcr, triggerDanger, widget }, buildCtx())
  }

  /**
   * The P1 applySet fabric entry point: run an ORDERED write-set behind ONE aggregated
   * W0-4 blast-radius confirm (decline = nothing dispatched), sequential dispatch with
   * stop-on-first-error, per-item results. Same ctx (same gate modal, same auth, same
   * invalidation) as a scalar handleAction — see runRestSet. `origin` is the W0-3 tag
   * (agent-origin sets pass it; absent = human). `options` is the previewPage-v2
   * sandbox relaxation (confirm-skip verified per-op against the named namespace,
   * silent toasts) — see SetDispatchOptions; every other caller omits it.
   */
  const handleActionSet = async (ops: readonly WriteOp[], origin?: WriteOrigin, options?: SetDispatchOptions): Promise<WriteOpResult[] | null> => {
    // A write-set is writes; on a transport that makes none it is refused unsent, like a scalar `rest`.
    if (!writes || !session) {
      notification.info({ description: signInToAct(), message: t('app.common.actions.sign-in.title') })
      return null
    }
    return runRestSet(ops, buildCtx(), origin, options)
  }

  return { handleAction, handleActionSet, isActionLoading }
}
