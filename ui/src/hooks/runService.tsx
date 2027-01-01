/**
 * The `service` action: change something in a service that is not the Kubernetes API, with the person's token.
 *
 * It is `rest`'s flow with another destination, so the person meets the same things in the same words: the write
 * confirmation, a waiting state, a success message, a refusal chosen by `errorMessageCases`, navigation and extras on
 * success. What differs is where the request may go (transport/serviceCall.ts decides, and nothing here can widen it)
 * and what a failure means:
 *
 *  - REFUSED BEFORE SENDING (a service the install does not list, an address that would leave its prefix, a token
 *    that could not be made): nothing was sent, and the person is told so;
 *  - THE CONNECTION BROKE AFTER SENDING: nobody knows whether it was done. The page says so and rereads. Nothing is
 *    ever sent again by itself: one request per click;
 *  - A REFUSAL is the service's own answer. The message is chosen by the action's cases, never the service's text;
 *    its `details.causes` link to a page of the portal where the action says so (`causeLinks`), else read as text.
 */
import { type ReactNode } from 'react'

import { getLocale, t } from '../i18n'
import { verificationTooOld } from '../stepup/credentialAge'
import { type GateDecision, verifiedLineOf } from '../stepup/stepUpGate'
import { spacing } from '../theme/tokens'
import { type ServiceCall, ServiceCallRefused, ServiceOutcomeUnknown } from '../transport/serviceCall'
import { ServiceExchangeFailed } from '../transport/serviceCredential'
import { signInToAct, type WidgetTransport } from '../transport/widgetTransport'
import type { WidgetAction } from '../types/Widget'
import { displayText } from '../utils/jq-expression'
import { parseRetryAfter } from '../utils/retryAfter'
import { redactSecretValues, secretValuesOf } from '../utils/secretFields'
import { SecretExpressionError } from '../utils/secretJq'
import type { RestApiResponse } from '../utils/types'

import { handExtrasToPage } from './actionExtras'
import { type FailureCause, httpFailure, unsentFailure } from './actionFailure'
import { parseJsonResponse } from './actionFetch'
import { warnNextPageUnavailable } from './actionNavigate'
import { reopenableOf, stepUpBeforeSend, stepUpOnRefusal } from './actionStepUp'
import { thrownNotice } from './actionThrown'
import { buildPayloadDetailed, templateBodyOf, templateJqInput } from './buildPayload'
import { closeHost } from './closeHost'
import { isNotAccepted, refusalNotice } from './refusalTitle'
import { refusalSentence } from './refusalToast'
import { causeLabel, causeLinkPath, causesOfRefusal, fillPath, fillQuery, placeholderSource } from './servicePath'
import { addressNow, stillAt } from './successRedirect'
import type { ActionContext, ActionRuntime } from './useHandleActions'
import { carriesBody } from './writeContentType'

type ServiceAction = WidgetAction & { type: 'service' }

/** How long a change may go unanswered before it is read as "not known". */
export const SERVICE_TIMEOUT_MS = 30_000

const refuse = (ctx: ActionContext, description: string, title: string = t('app.common.actions.error-title')): void => {
  ctx.setLoading(false)
  ctx.message.destroy()
  ctx.notification.error({ description, message: title })
}

/** The refusal's description: the sentence, the causes (links where the action says so), and the wait if one was asked. */
const RefusalBody = ({ causes, ctx, retryAfter, sentence }: {
  causes: FailureCause[]
  ctx: ActionContext
  retryAfter: number | undefined
  sentence: string
}): ReactNode => (
  <div data-testid='service-refusal'>
    <p style={{ margin: 0 }}>{sentence}</p>
    {retryAfter === undefined ? null : <p style={{ margin: 0 }}>{t('app.common.actions.service.retry-after', { seconds: retryAfter })}</p>}
    {causes.length === 0 ? null : (
      <div>
        <p style={{ margin: 0 }}>{t('app.common.actions.service.blocked-by')}</p>
        <ul style={{ margin: 0, paddingInlineStart: spacing.lg }}>
          {causes.map((cause, index) => (
            <li key={index}>
              {cause.path === null
                ? cause.label
                : <a href={cause.path} onClick={(event) => { event.preventDefault(); void ctx.navigate(cause.path!) }}>{cause.label}</a>}
              {cause.message ? `: ${cause.message}` : ''}
            </li>
          ))}
        </ul>
      </div>
    )}
  </div>
)

/** What the context carries for a `service` action; the hook fills it from the transport and the route. */
export interface ServiceContext {
  /** The transport's `service` call (transport/serviceCall.ts): present only signed in. Without it a `service` action sends nothing. */
  service?: ServiceCall
  /** The page's route parameters, which a `service` action's placeholders may read after the row's or the form's values. */
  pageParams?: Readonly<Record<string, string>>
  /** An answer of 401: the in-place session resume (transport.onUnauthorized). */
  onUnauthorized?: (body: unknown) => void
}

/** The service part of the context: nothing of it exists unless signed in, so a public page cannot reach a service. */
export const serviceContext = (
  transport: Pick<WidgetTransport, 'onUnauthorized' | 'service'>,
  pageParams: Readonly<Record<string, string | undefined>>,
  signedIn: boolean,
): ServiceContext => ({
  onUnauthorized: signedIn ? transport.onUnauthorized : undefined,
  pageParams: Object.fromEntries(Object.entries(pageParams).flatMap(([name, value]) => (value === undefined ? [] : [[name, value]]))),
  service: signedIn ? transport.service : undefined,
})

/** The step-up decision for this action's service: undefined when its entry asks for no level. */
const serviceGate = (ctx: ActionContext, action: ServiceAction): GateDecision | undefined => {
  const { acr, maxAgeSeconds } = ctx.service?.requirement(action.service) ?? {}
  if (!acr || !ctx.stepUp) { return undefined }
  const decision = ctx.stepUp.recheck({ acr, kind: 'needed' })
  // A held verification older than the entry allows counts as none: the person verifies again.
  if (decision.kind === 'held' && maxAgeSeconds !== undefined && verificationTooOld(decision.credential.token, maxAgeSeconds)) {
    return { acr, kind: 'needed', label: decision.label }
  }

  return decision
}

const confirmService = async (ctx: ActionContext, action: ServiceAction, runtime: ActionRuntime, gate: GateDecision | undefined): Promise<boolean> => {
  if (gate?.kind === 'held') { return ctx.confirm(undefined, action.confirmation, runtime.triggerDanger, verifiedLineOf(gate.credential, getLocale())) }
  if (gate?.kind === 'needed') {
    return ctx.confirm(undefined, action.confirmation, runtime.triggerDanger, undefined, {
      acr: gate.acr, expiredAt: gate.expiredAt, label: gate.label, reopen: await reopenableOf(action, runtime),
    })
  }

  return ctx.confirm(undefined, action.confirmation, runtime.triggerDanger)
}

/**
 * Whether an answer means "nobody knows whether it was done", not "it was not done":
 *  - the service says so: a Status whose `details.causes[0].reason` is `OutcomeUnknown` (a convention any service may use);
 *  - something in between gave up: a 502 or a 504 with no Kubernetes Status in the body. The service may have done it.
 * A 503 (or any other refusal) with a Status and another reason means nothing changed.
 */
export const outcomeIsUnknown = (status: number, body: unknown): boolean => {
  const isStatus = typeof body === 'object' && body !== null && ((body as { kind?: unknown }).kind === 'Status' || Array.isArray((body as { details?: { causes?: unknown } }).details?.causes))
  if (isStatus) { return causesOfRefusal(body)[0]?.reason === 'OutcomeUnknown' }

  return status === 502 || status === 504
}

/** Say that it is not known whether the change was made, and reread what the page shows. Nothing is sent again. */
const unknownOutcome = async (ctx: ActionContext, description: string): Promise<void> => {
  ctx.setLoading(false)
  ctx.message.destroy()
  ctx.notification.warning({ description, message: t('app.common.actions.service.unknown-title') })
  await ctx.invalidateQueries()
}

/** The sign-in service would not make the token: nothing was sent. What the person is told depends on why (its own reasons). */
const exchangeRefused = async (failure: ServiceExchangeFailed, action: ServiceAction, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  const { acr } = ctx.service?.requirement(action.service) ?? {}
  if ((failure.reason === 'stepup_missing' || failure.reason === 'stepup_stale') && ctx.stepUp && acr) {
    // The code is needed (again): the existing window, and ONE click afterwards. Nothing is sent by itself.
    ctx.setLoading(false)
    ctx.message.destroy()
    await ctx.stepUp.require({ acr, action: await reopenableOf(action, runtime) })

    return
  }
  if (failure.reason === 'audience_not_allowed') { return refuse(ctx, t('app.common.actions.service.unavailable')) }
  if (failure.reason === 'token_invalid' && ctx.onUnauthorized) {
    ctx.setLoading(false)
    ctx.message.destroy()
    ctx.onUnauthorized({})

    return
  }

  return refuse(ctx, t('app.common.actions.service.exchange-failed'))
}

const runService = async (action: ServiceAction, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  // The success redirect is skipped if the person has moved on from here by then (successRedirect.ts).
  const startedAt = addressNow()
  const { customPayload } = runtime
  const secretPaths = runtime.secretPaths ?? []
  const secrets = secretPaths.length > 0 ? secretValuesOf(customPayload, secretPaths) : undefined
  const scrub = <T,>(text: T): T => (secrets ? redactSecretValues(text, secrets) : text)

  // A public page has no token and makes no change: nothing is built, nothing is sent (the anonymous transport has no `service`).
  if (ctx.writes === false || !ctx.service) {
    ctx.setLoading(false)
    ctx.message.destroy()
    ctx.notification.info({ description: signInToAct(), message: t('app.common.actions.sign-in.title') })

    return
  }

  const source = placeholderSource(ctx.pageParams, customPayload)
  const path = fillPath(action.path ?? '', source)
  const query = fillQuery(action.query, source)
  if (path === null || query === null) { return refuse(ctx, t('app.common.actions.service.unbuildable')) }

  const { method } = action
  // The body: the form's values with the action's overrides (`payloadToOverride` builds any structure from an empty body, so a row action or a Button with no form has one too). A DELETE has none.
  const { payload, secretTargets } = carriesBody(method)
    ? await buildPayloadDetailed(action as unknown as Parameters<typeof buildPayloadDetailed>[0], {}, customPayload ?? {}, ctx.resolveJq, secretPaths)
    : { payload: undefined, secretTargets: [] as string[] }
  const templateBody = templateBodyOf(payload ?? {}, customPayload, runtime.secretPaths)

  // The entry may ask for a second factor first: the existing step-up flow gets it, before anything is sent.
  const gate = serviceGate(ctx, action)
  // Every change is confirmed, in the action's own words when it has them. Where verification is asked, the dialog is where it happens.
  if (!(await confirmService(ctx, action, runtime, gate))) {
    ctx.setLoading(false)

    return
  }
  const stepped = await stepUpBeforeSend(ctx, gate, action, runtime)
  // Verification needed (or the held one ran out while the dialog was open): the person was asked, and nothing is sent. One click never sends by itself after.
  if (stepped === null) { return }
  // The credential that would go is checked once more against the entry's maximum age, at the moment of sending.
  const { maxAgeSeconds } = ctx.service.requirement(action.service)
  if (stepped.credential && maxAgeSeconds !== undefined && verificationTooOld(stepped.credential.token, maxAgeSeconds)) {
    ctx.setLoading(false)
    await ctx.stepUp?.require({ acr: stepped.credential.acr, action: await reopenableOf(action, runtime) })

    return
  }

  let res: Response
  try {
    res = await ctx.service(action.service, { body: payload, method, ...(path === '' ? {} : { path }), ...(query ? { query } : {}), signal: AbortSignal.timeout(SERVICE_TIMEOUT_MS), stepUpToken: stepped.credential?.token })
  } catch (thrown) {
    // Sent, or maybe sent: unknown. Reread so the page shows the truth; never send again.
    if (thrown instanceof ServiceOutcomeUnknown) { return unknownOutcome(ctx, t('app.common.actions.service.unknown')) }
    if (thrown instanceof ServiceExchangeFailed) { return exchangeRefused(thrown, action, runtime, ctx) }
    if (thrown instanceof ServiceCallRefused) { return refuse(ctx, t('app.common.actions.service.unavailable')) }
    throw thrown
  }

  const text = await res.text().catch(() => '')
  let answer: RestApiResponse
  try {
    answer = parseJsonResponse(text)
  } catch {
    answer = {}
  }
  ctx.setLoading(false)
  const evaluate = (expression: string) => ctx.resolveJq(expression, templateJqInput(templateBody, secretTargets, answer, {}, secrets))

  if (!res.ok) {
    if (res.status === 401 && ctx.onUnauthorized) {
      // An expired session is handled as everywhere else: the in-place resume, not a toast.
      ctx.message.destroy()
      ctx.onUnauthorized(answer)

      return
    }
    if (await stepUpOnRefusal(ctx, { body: answer, status: res.status }, undefined, action, runtime)) { return }
    await handExtrasToPage(action.onErrorSetExtras, evaluate, ctx.setActionExtras)
    const refusal = await refusalNotice(res.status, answer, scrub, action.errorMessage, evaluate, action.errorMessageCases)
    if (outcomeIsUnknown(res.status, answer)) {
      // Nobody knows whether it was done: the title stays, the page rereads, nothing is sent again, and no wait is offered.
      return unknownOutcome(ctx, refusal.own ? refusal.description : t('app.common.actions.service.unknown'))
    }
    // The service's own text is never shown: the action's sentence when it has one, else a plain one for the status.
    // A service's answer is shown nowhere and nobody knows what it changed: its own sentence, which promises neither.
    const plain = isNotAccepted(res.status, answer) ? t('app.common.actions.refused.not-accepted-service') : refusalSentence(res.status, undefined, answer)
    const sentence = refusal.own ? refusal.description : plain
    const retryAfter = parseRetryAfter(res.headers.get('Retry-After'))
    ctx.message.destroy()
    // What stands in the way, with the link the action says each one has. A cause that names nothing (no `field`) is only the reason of the
    // refusal: when the action says the refusal in its own sentence, that sentence already says it, and the service's text is not put under it.
    const inTheWay = causesOfRefusal(answer).filter((cause) => cause.field !== '' || !refusal.own || causeLabel(cause, action.causeLinks) !== null)
    const causes: FailureCause[] = inTheWay.map((cause) => {
      // An entry's own sentence replaces the field, and then the service's English message is not repeated beside it.
      const own = causeLabel(cause, action.causeLinks)

      return { label: own ?? (cause.field || cause.reason), message: own === null ? cause.message : '', path: causeLinkPath(cause, action.causeLinks) }
    })
    // Of the answer only what the status decides on goes along: never its words.
    const { details, kind } = answer as { details?: unknown; kind?: unknown }
    const failure = httpFailure(res.status, { details, kind }, scrub, sentence, res.headers)
    if (runtime.onFailed?.(failure.kind === 'http' ? { ...failure, saysWhenToRetry: true, ...(causes.length > 0 ? { causes } : {}) } : failure)) { return }
    ctx.notification.error({
      // A refusal that lists what stands in the way stays until it is closed: nobody reads it and follows a link in four seconds.
      ...(causes.length > 0 ? { duration: 0 } : {}),
      description: <RefusalBody causes={causes} ctx={ctx} retryAfter={retryAfter} sentence={sentence} />,
      message: t('app.common.actions.refused.title'),
    })

    return
  }

  runtime.onSucceeded?.()
  closeHost(ctx)
  const defaultDescription = t('app.common.actions.success.description')
  let description = defaultDescription
  if (action.successMessage) {
    description = action.successMessage.startsWith('${') ? await displayText(() => evaluate(action.successMessage!), defaultDescription) : action.successMessage
  }
  ctx.notification.success({ description, message: t('app.common.actions.success.title') })
  await handExtrasToPage(action.onSuccessSetExtras, evaluate, ctx.setActionExtras)
  // Afterwards the page rereads what it shows: there is no watch on a service.
  await ctx.invalidateQueries()

  if (action.onSuccessNavigateTo) {
    const target = action.onSuccessNavigateTo.startsWith('${') ? await displayText(() => evaluate(action.onSuccessNavigateTo!), undefined) : action.onSuccessNavigateTo
    if (target === undefined || target === '') {
      warnNextPageUnavailable(ctx, true)
    } else if (stillAt(startedAt)) {
      void ctx.navigate(target)
    }
  }
}

/** The dispatcher's entry for a `service` action: whatever throws is the person's notice, and the spinner always clears. */
export const dispatchService = async (action: ServiceAction, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  try {
    await runService(action, runtime, ctx)
  } catch (error) {
    ctx.message.destroy()
    // A write refused before anything was sent (a secret field it would have needed on the server): a Form says so in the form.
    if (error instanceof SecretExpressionError && runtime.onFailed?.(unsentFailure(error))) { return }
    ctx.notification.error({ ...thrownNotice(error) })
  } finally {
    ctx.setLoading(false)
  }
}
