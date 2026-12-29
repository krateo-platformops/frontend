/**
 * runRestSet — the P1 "applySet" fabric: the ORDERED multi-object write capability that
 * replaces the vetoed snowplow /callset CLIENT-SIDE. HARD RULE honoured here: ZERO
 * snowplow changes — a set is N sequential calls to the EXISTING endpoint, each shaped
 * exactly like the single-write path `runRest` fires (same base URL, same Bearer auth).
 *
 * Semantics (the W0-4 contract):
 *   1. ONE aggregated set-level blast radius (buildBlastRadiusSet: total count + per-op
 *      verb/GVR/namespace/name + payload previews + per-op `irreversible` for DELETE)
 *      → ONE ctx.confirm for the WHOLE set. Decline = NOTHING dispatched (returns null).
 *   2. On confirm: ops dispatch SEQUENTIALLY in index order. STOP ON FIRST ERROR — an op
 *      after a failure is never attempted (no result entry for it). One refusal is not a failure yet: the
 *      platform asking for a verification at a later op. It is asked in place and that op is sent again (setStepUp.ts).
 *   3. Returns per-item results [{index, ok, status, message}] for the ops that ran.
 *   4. Honest partial-state reporting: full success → one toast with the count; a failure
 *      → one toast naming EXACTLY which op failed, how many were already applied (they
 *      are NOT rolled back), and that the remaining ops were NOT executed.
 *
 * Sibling of `runRest` (useHandleActions.ts hosts every scalar run* handler; this set
 * fabric lives in its own module only for the max-lines budget). The two modules
 * reference each other at CALL TIME only, so the import cycle is inert under ESM.
 */

import type { ReactNode } from 'react'

import { buildBlastRadiusSet, parseTargetFromPath, type WriteOp } from '../components/BlastRadius/buildBlastRadius'
import { getLocale, t } from '../i18n'
import type { StepUpCredential } from '../stepup/stepUpCredential'
import type { PendingAction } from '../stepup/stepUpPending'
import type { RestActionConfirmation } from '../types/Widget'
import { displayText } from '../utils/jq-expression'
import { redactSecretValues } from '../utils/secretFields'
import type { SessionEndedError } from '../utils/sessionEndedError'
import { signedInPerson } from '../utils/signInSession'
import type { RestApiResponse } from '../utils/types'
import { registerUnsavedWork } from '../utils/unsavedWork'
import { countNoun } from '../utils/utils'

import { handExtrasToPage } from './actionExtras'
import { closeAwaitSession, refuseAwaitSession, runAwaitStep, type AwaitSession, type AwaitStepResult } from './awaitStep'
import { templateJqInput } from './buildPayload'
import { beginWriteProvenance, type WriteOrigin } from './provenance'
import type { StopReason } from './readFirst'
import { refusalKind, refusalNotice } from './refusalTitle'
import { refusalSentence, refusalSetDescription, refusalWithDetails } from './refusalToast'
import { credentialForOp, decideSet, goOnAfterRefusal, haltedSentence, type HaltReason, refusalOfOp, setBeforeSend, setVerifiedLine, setVerifyRequest, takeSetRefusal } from './setStepUp'
import { sayNotSaved } from './signInOnRefusal'
import type { ActionContext } from './useHandleActions'
import { fetchWithTimeout, parseJsonResponse, POST_WRITE_REVALIDATE_DELAYS_MS } from './useHandleActions'
import { carriesBody, contentTypeOf } from './writeContentType'

export type { WriteOp }

/**
 * Dispatch options. The RELAXATIONS (`skipConfirmForSandbox`, `silent`, `skipRevalidate`) are for
 * the previewPage v2 SANDBOX flow (Addendum A.2.3) and the draft record — the ONLY callers that may
 * relax the fabric's defaults; every other set keeps the full gate. `onConfirmed` relaxes nothing:
 * it only tells the caller WHEN the gate was passed.
 */
export interface SetDispatchOptions {
  /**
   * The rest action's own words for the set's ONE confirm (actions.schema.json `confirmation`):
   * title, message, Alert and OK label, with the ordered op list folded under "What will be sent".
   * It relaxes nothing; absent, the confirm reads as it always has.
   */
  confirmation?: RestActionConfirmation
  /**
   * The rest action's own `successMessage` (already in the viewer's language): shown as the description of the success toast
   * in place of the set's own sentence. A `${…}` is read like a single write's: `.json` is `json` (the submitted values, secret
   * fields left out) and `.response` is the LAST op's answer. An `ops` entry has no success words of its own (only the action
   * does), so there is never more than one to choose from. A set that stopped on a failure shows none of it.
   */
  successMessage?: { json: Record<string, unknown>; text: string }
  /**
   * Called ONCE, the moment the set is past the gate — the person confirmed the blast radius (or
   * the set is sandbox-confined and no confirm interposes) — and BEFORE the first op is sent. Never
   * called for a declined (or timed-out) confirm, nor for an empty set: nothing was committed.
   *
   * Why a caller needs the moment: an X5 interaction span is measured from COMMITTED intent, and
   * the confirm is the commitment. `krateo.page.publish` starts here (BuilderHost, through the
   * publish-confirmed bus), exactly as `krateo.form.submit` starts in `runRest` past the same gate.
   */
  onConfirmed?: () => void
  /**
   * Called ONCE, after the gate and the step-up check and BEFORE `onConfirmed` and the first op: the caller's last look before anything is
   * sent (a rest action's `readFirst` reads again here). `false` = it showed its own sentence and nothing is sent: the set ends like a
   * declined confirm (loading off, `null` returned). Absent: nothing changes.
   */
  beforeSend?: () => Promise<boolean>
  /**
   * The same look once more, for the ops from `from` on: the set stopped there until the person verified, and is about to go on. It shows
   * nothing (the set says what is done and what is still to do): why the rest must not be sent, or undefined. Absent: the set goes on.
   */
  lookAgain?: (from: number) => Promise<StopReason | undefined>
  /**
   * Skip the aggregated blast-radius confirm IFF every op targets EXACTLY this
   * namespace (parsed from the op's own /call path — never trusted from the caller's
   * op list). The sandbox is quarantined, quota-bounded, TTL-swept and OUTSIDE every
   * Helm release, and the set is still agent-audited (provenance is UNAFFECTED), so
   * preview stays friction-light. ANY op outside the namespace ⇒ the full gate runs.
   */
  skipConfirmForSandbox?: string
  /**
   * Suppress the outcome toasts (the caller owns the surface — e.g. the preview
   * drawer renders success/failure as content). The confirm gate, provenance record,
   * per-item results and post-write query invalidation are UNAFFECTED.
   */
  silent?: boolean
  /**
   * Skip the post-write query invalidation. For a write NOTHING ON SCREEN READS — a draft record's
   * autosave, every ~2 s while someone edits. Invalidating every query on each of those would
   * refetch every widget on the page for a ConfigMap none of them shows. The confirm gate,
   * provenance record and per-item results are UNAFFECTED.
   */
  skipRevalidate?: boolean
  /**
   * Step-up (hooks/setStepUp.ts): `stepUpAcr` is the level an action reopened after a step-up the cluster asked for
   * must carry; `reopen` is what to reopen on return (absent or null: the origin cannot be reopened).
   */
  stepUpAcr?: string
  /** This run is the one repeat after a refusal that nothing could reopen (setStepUp.ts takeSetRefusal). */
  askedAgain?: boolean
  reopen?: PendingAction | null
  /** The set fires from a Form (hooks/actionStepUp.ts fromFormOf): what the verification dialog and the way back say when nothing reopens. */
  fromForm?: boolean
}

/**
 * True iff EVERY op's own write path targets exactly `namespace` — the A.2.3
 * confirm-skip predicate, computed from the paths (the same source the human
 * confirm would show), so a caller cannot smuggle an out-of-sandbox op past the
 * gate by mislabeling its op list.
 */
export const isSetConfinedToNamespace = (ops: readonly WriteOp[], namespace: string): boolean =>
  ops.length > 0 && ops.every((op) => parseTargetFromPath(op.path)?.namespace === namespace)

/** Per-item outcome of a set dispatch. `index` is the op's position in the ordered set. */
export interface WriteOpResult {
  index: number
  ok: boolean
  /** HTTP status of the response; 0 when the request itself failed (network error / timeout abort). */
  status: number
  message: string
  /** The written object's uid, from the apiserver's answer; absent on a failure. */
  uid?: string
}

/**
 * The slice of ActionContext the fabric needs (type-only — the hook passes its real ctx).
 * Keeping it a Pick documents the surface: the gate (confirm), the write path (base URL +
 * token), and the aftermath (notify + invalidate + unmount-safe revalidation timers).
 */
export type RunRestSetContext = Pick<
  ActionContext,
  'apiBaseUrl' | 'confirm' | 'getAccessToken' | 'invalidateQueries' | 'message' | 'notification' | 'provenanceEnabled' | 'registerCleanup' | 'setLoading' | 'stepUp' | 'supportsCallProvenance'
> & Partial<Pick<ActionContext, 'onUnauthorized' | 'resolveJq' | 'setActionExtras' | 'waitWindow'>>

/** Human identity of one op for the failure toast (e.g. "DELETE fireworksapps/my-app"). */
const opLabel = (op: { verb: string; gvr: { resource: string }; name?: string }): string =>
  `${op.verb} ${op.gvr.resource || 'object'}${op.name ? `/${op.name}` : ''}`

/**
 * Kubernetes answers a create of an object that is on its way out with a 409 whose text says so ("object is being deleted: ... already exists").
 * The text is the only place to read it: snowplow's /call keeps an upstream failure's `reason` and `message` and drops its `details` (which
 * carry the deletionTimestamp), so the message is what there is to go on.
 */
const isStillBeingDeleted = (body: RestApiResponse): boolean => typeof body.message === 'string' && /being deleted/i.test(body.message)

/**
 * Whether a 409 means "it is already there, as wanted": the answer's `reason` is AlreadyExists (a conflict on an update is
 * `Conflict`; snowplow keeps the upstream's reason and message and drops its details) and the object is not still being deleted.
 * An answer with no readable reason is not known to be that, so it is a failure.
 */
const alreadyAsWanted = (body: RestApiResponse): boolean => body.reason === 'AlreadyExists' && !isStillBeingDeleted(body)

/**
 * Dispatch ONE op through the same fetch path runRest uses; never throws (errors → result).
 * `provenanceHeader` is this op's X-Krateo-Provenance fragment (empty on the record path).
 */
const dispatchOp = async (
  op: WriteOp,
  index: number,
  ctx: RunRestSetContext,
  provenanceHeader: Record<string, string>,
  credential?: StepUpCredential,
): Promise<{ body: RestApiResponse | null; result: WriteOpResult; refusal: ReturnType<typeof refusalOfOp> }> => {
  try {
    const res = await fetchWithTimeout(ctx.apiBaseUrl + op.path, {
      // Same body rule as runRest: only POST/PUT/PATCH carry one — and with it its Content-Type
      // (merge-patch for PATCH). DELETE carries neither.
      body: carriesBody(op.verb) ? JSON.stringify(op.payload ?? {}) : undefined,
      headers: {
        Accept: 'application/json',
        // The step-up credential rides ONLY an op that matched a gated entry; every other op keeps the session token.
        Authorization: `Bearer ${credential?.token ?? ctx.getAccessToken()}`,
        ...(carriesBody(op.verb) ? { 'Content-Type': contentTypeOf(op.verb) } : {}),
        ...provenanceHeader,
      },
      method: op.verb,
    })
    const body = parseJsonResponse(await res.text())
    // An op may name statuses that mean "already as wanted" (409 on a create, 404 on a delete): they count as applied. A 409 is
    // applied only when the answer SAYS the object already exists and is not on its way out (alreadyAsWanted): a conflict on an
    // update, an object still being deleted, or an answer that cannot be read wrote nothing.
    const named = op.okStatuses?.includes(res.status) ?? false
    const deleting = named && res.status === 409 && isStillBeingDeleted(body)
    const applied = res.ok || (named && (res.status !== 409 || alreadyAsWanted(body)))
    const message = deleting ? t('app.common.actions.set.still-deleting') : (body.message ?? (applied ? 'OK' : `HTTP ${res.status}`))
    // A form with secret fields: an apiserver message can quote the value ("Invalid value: …").
    const uid = res.ok ? body.metadata?.uid : undefined
    return {
      body,
      refusal: applied ? null : refusalOfOp(ctx, res.status, body, credential, op),
      result: { index, message: op.secretValues ? redactSecretValues(message, op.secretValues) : message, ok: applied, status: res.status, ...(uid ? { uid } : {}) },
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { body: null, refusal: null, result: { index, message: op.secretValues ? redactSecretValues(message, op.secretValues) : message, ok: false, status: 0 } }
  }
}

/**
 * What the op that failed says of its own failure: its `errorMessage` / `errorMessageCases` chosen from the refusal (the
 * same rules as a single write, hooks/refusalTitle.ts), and a hand-over of its `onErrorSetExtras` to the page. An op with
 * no words of its own, or a failure with no answer to read (the request never got one), says nothing here, and the set's
 * own sentence is shown.
 */
const opFailureWords = async (
  op: WriteOp,
  failed: WriteOpResult,
  body: RestApiResponse | null,
  ctx: RunRestSetContext,
): Promise<{ describe?: (sentence: string) => ReactNode; details?: ReactNode; extras?: () => Promise<void>; own?: string }> => {
  const words = op.onError
  const { resolveJq } = ctx
  if (!words || !resolveJq || body === null || failed.status === 0) { return {} }
  const evaluate = (expression: string): Promise<unknown> => resolveJq(expression, templateJqInput(words.json ?? {}, words.secretTargets ?? [], body, {}, op.secretValues))
  const scrub = (text: string): string => (op.secretValues ? redactSecretValues(text, op.secretValues) : text)
  const extras = words.onErrorSetExtras ? () => handExtrasToPage(words.onErrorSetExtras, evaluate, ctx.setActionExtras) : undefined
  // The entry's `errorDetails` is help behind "Details" of whatever sentence the toast shows: its own words, or the set's own when it has none.
  const describe = words.errorDetails?.trim()
    ? (sentence: string): ReactNode => refusalSetDescription(sentence, words.errorDetails, failed.status, { message: body.message, reason: body.reason }, scrub)
    : undefined
  if (!words.errorMessage && !words.errorMessageCases?.length) { return { describe, extras } }
  const notice = await refusalNotice(failed.status, { message: body.message, reason: body.reason }, scrub, words.errorMessage, evaluate, words.errorMessageCases)

  return { describe, extras, ...(notice.own ? { details: refusalSetDescription(notice.description, words.errorDetails, failed.status, { message: body.message, reason: body.reason }, scrub), own: notice.description } : {}) }
}

/**
 * Run an ORDERED write-set behind ONE aggregated W0-2 confirm. Returns null when the set
 * is empty or the human declines (nothing was dispatched); otherwise the per-item results
 * of the ops that ran (stop-on-first-error: a failed op is the last entry). `origin` is
 * the W0-3 provenance tag (absent = {actor:'human'}).
 */
export const runRestSet = async (ops: readonly WriteOp[], ctx: RunRestSetContext, origin?: WriteOrigin, options?: SetDispatchOptions): Promise<WriteOpResult[] | null> => {
  if (ops.length === 0) {
    return null
  }

  // The W0-4 gate: ONE confirm for the WHOLE set. Decline → nothing is dispatched.
  // A.2.3 carve-out: the confirm is skipped ONLY when the caller named the preview
  // sandbox AND every op's own path is confined to it (verified here, not trusted) —
  // any op outside the sandbox falls back to the full gate. Provenance still records.
  const radius = buildBlastRadiusSet(ops)
  // Who the set belongs to: the person signed in when it began, before the confirm. The token is read for each op (a long set needs a
  // fresh one), so another person signing in meanwhile (this tab's resume window, another tab) must not carry the rest of the set
  // under their name: it stops there. The same person signing in again changes nothing.
  const startedAs = signedInPerson()
  const sandboxConfined = options?.skipConfirmForSandbox !== undefined
    && isSetConfinedToNamespace(ops, options.skipConfirmForSandbox)
  // Step-up: which ops are gated, decided before the confirm so it can show the Verified line.
  const gated = await decideSet(ctx, ops, options?.stepUpAcr)
  const verify = setVerifyRequest(gated, options?.reopen ?? null, options?.fromForm)
  const verified = verify ? undefined : setVerifiedLine(gated, getLocale())
  // Lazily: a sandbox-confined set passes no confirm at all.
  const confirmSet = (): Promise<boolean> => {
    if (verify) { return ctx.confirm(radius, options?.confirmation, undefined, undefined, verify) }
    return verified ? ctx.confirm(radius, options?.confirmation, undefined, verified) : ctx.confirm(radius, options?.confirmation)
  }
  if (!sandboxConfined && !(await confirmSet())) {
    ctx.setLoading(false)

    return null
  }
  const personChanged = (index: number): WriteOpResult =>
    ({ index, message: t('app.common.actions.set.person-changed', { applied: index, index: index + 1, remaining: ops.length - index - 1, total: ops.length }), ok: false, status: 0 })
  // Someone else signed in while the dialog was open: the set isn't theirs, so they are asked and shown nothing of it but this.
  if (signedInPerson() !== startedAs) {
    const stopped = personChanged(0)
    ctx.setLoading(false)
    if (!options?.silent) {
      ctx.message.destroy()
      ctx.notification.error({ description: stopped.message, message: t('app.common.actions.set.not-applied') })
    }

    return [stopped]
  }
  // Past the confirm and before ANYTHING is sent: a gated op with no valid credential asks for one, and nothing goes.
  const decisions = await setBeforeSend(ctx, gated, options?.reopen ?? null, options?.fromForm)
  if (decisions === null) {
    ctx.setLoading(false)

    return null
  }
  // The caller's last look, with the gate passed and nothing sent yet (SetDispatchOptions.beforeSend): it may stop the set.
  if (options?.beforeSend && !(await options.beforeSend())) {
    ctx.setLoading(false)

    return null
  }
  // Past the gate, nothing sent yet: the caller's commitment point (SetDispatchOptions.onConfirmed).
  options?.onConfirmed?.()

  // W0-3 provenance, decided once for the whole set (hooks/provenance.ts beginWriteProvenance):
  // the header on every op's /call — one confirmationId, one hash, op = the index — where snowplow
  // advertises `call.provenance`, else ONE AuditRecord after the set resolves. requestedAt is the
  // browser clock at the confirmation. A sandbox-confined set passed no confirm, and says so.
  const requestedAt = new Date().toISOString()
  ctx.setLoading(true)
  // Never rejects; on the first write of a session it waits on the one /capabilities read.
  const provenance = await beginWriteProvenance(ctx, origin, radius, { confirmed: !sandboxConfined, requestedAt })
  const results: WriteOpResult[] = []
  let failedBody: RestApiResponse | null = null
  let lastBody: RestApiResponse | null = null
  let refusal: ReturnType<typeof refusalOfOp> = null
  let stoppedForPerson = false
  // A later op asked for a verification and the set does not go on (not verified, or what it depends on changed): it ends there, and says what is still to do.
  let halted: HaltReason | undefined
  let haltSession: SessionEndedError | undefined
  // The repeat with the verification was refused for the verification itself: a 401 then is about that, never the end of the sign-in.
  let verificationRefused = false
  // The set lives in this page only. From its first pause to its end the browser asks before the page is closed or reloaded.
  let letPageGo: (() => void) | undefined
  // The wait (an `ops` entry with `await`) the set has carried out last: its window belongs to the whole set.
  let session: AwaitSession | undefined
  let waitEnded: Exclude<AwaitStepResult, { kind: 'done' }> | undefined
  try {
    for (const [index, op] of ops.entries()) {
      if (signedInPerson() !== startedAs) {
        // Nothing is sent from here on. It is reported as the op that was not sent, with what was applied before it.
        results.push(personChanged(index))
        stoppedForPerson = true
        break
      }
      // eslint-disable-next-line no-await-in-loop -- ORDERED dispatch is the contract: op N+1 must not fire until op N succeeded
      let sent = await dispatchOp(op, index, ctx, provenance.headerFor(index), credentialForOp(ctx, decisions, index))
      if (sent.refusal && index > 0 && !sandboxConfined) {
        letPageGo ??= registerUnsavedWork(() => true)
        // eslint-disable-next-line no-await-in-loop -- the next write waits for the person's answer
        const goOn = await goOnAfterRefusal(ctx, sent.refusal, ops, index, { confirmation: options?.confirmation, fromForm: options?.fromForm, lookAgain: options?.lookAgain, samePerson: () => signedInPerson() === startedAs })
        if (goOn?.kind === 'person') {
          results.push(personChanged(index))
          stoppedForPerson = true
          break
        }
        if (goOn?.kind === 'halt') {
          halted = goOn.reason
          haltSession = goOn.sessionEnded
        }
        if (goOn?.kind === 'go') {
          // eslint-disable-next-line no-await-in-loop -- the refused op, once more, with the verification
          const repeated = await dispatchOp(op, index, ctx, provenance.headerFor(index), goOn.credential)
          // One repeat. Asked for a verification again although one was sent: another would not help, so it is reported as the failure it is.
          verificationRefused = repeated.refusal !== null
          sent = { ...repeated, refusal: repeated.refusal?.kind === 'require' ? null : repeated.refusal }
        }
      }
      const { result } = sent
      results.push(result)
      lastBody = sent.body
      if (!result.ok) {
        refusal = sent.refusal
        failedBody = sent.body
        break
      }
      // The waits that come right after this write: the set goes on to its next write only once each is over.
      for (const step of op.waitAfter ?? []) {
        const { resolveJq } = ctx
        // eslint-disable-next-line no-await-in-loop -- the wait is the point: the next write does not fire until it is over
        const waited = resolveJq ? await runAwaitStep(step, { ...ctx, resolveJq }, session) : undefined
        if (waited?.kind === 'done') {
          session = waited.session
          continue
        }
        session = waited?.session ?? session
        waitEnded = waited ?? { kind: 'failed', sentence: t('app.common.actions.await.bad-setup'), session: session as AwaitSession }
        // Reported as the write that was not sent, with what was applied before it (the clamp: a wait at the very end has no write after it).
        results.push({ index: Math.min(index + 1, ops.length - 1), message: waitEnded.sentence, ok: false, status: 0 })
        break
      }
      if (waitEnded) { break }
    }
  } finally {
    letPageGo?.()
    ctx.setLoading(false)
  }

  const failed = results.find((result) => !result.ok)
  const unknown = !!failed && !stoppedForPerson && waitEnded === undefined && (failed.status === 0 || failed.status >= 500)
    && !!ops[failed.index].onError?.errorMessageCases?.length
  // With secret fields in play the AUDIT RECORD (a cluster object) keeps only the HTTP status of a
  // failure — never the apiserver's message, even scrubbed. The toast keeps the scrubbed message.
  const auditDetail = (result: WriteOpResult): string => (ops.some((op) => op.secretValues) ? `HTTP ${result.status}` : result.message)

  // W0-3 provenance (record path): ONE AuditRecord per SET (count = ops.length; the summary lists
  // every op) — never per op — emitted after the set resolves (full success OR stop-on-first-
  // error). The gated set radius is reused verbatim. Fire-and-forget inside recordProvenance; a
  // declined confirm returned above, so it records NOTHING. A no-op on the header path.
  provenance.settle(failed
    ? { message: `op ${failed.index + 1} of ${ops.length} (${opLabel(radius.ops[failed.index])}) failed: ${auditDetail(failed)}`, ok: false, status: failed.status }
    : { message: ops.length === 1 ? 'the 1 write applied' : `all ${countNoun(ops.length, 'write')} applied in order`, ok: true, status: results[results.length - 1]?.status ?? 0 })

  // `silent` (previewPage v2): the caller renders the outcome itself (drawer content /
  // chip) — suppress ONLY the toasts; results, provenance and invalidation are intact.
  // The platform asking for a stronger sign-in is not an error to toast: the person is asked instead (below). A dead end
  // (step-up not set up) asks nothing, so the set's own failure toast, with what was applied, stays and the notice follows it.
  const askedToVerify = failed !== undefined && refusal?.kind === 'require' && halted === undefined
  const { describe, details, extras, own } = failed && !askedToVerify && halted === undefined ? await opFailureWords(ops[failed.index], failed, failedBody, ctx) : { describe: undefined, details: undefined, extras: undefined, own: undefined }
  if (extras) { await extras() }
  // A stop or a refusal after a wait is reported in the wait's own window; a wait that could not be carried out (a read that failed) is a toast.
  const reportedInWindow = session?.window !== undefined && failed !== undefined && waitEnded?.kind !== 'failed'
  // An op answered 401: the sign-in window opens (a set that halted opens it below, only when the sign-in itself is over). With nothing made before it, one sentence says so; otherwise the set's own report
  // below says what was made and what was not. Nothing is repeated.
  const sessionEnded = failed?.status === 401 && !askedToVerify && halted === undefined && !verificationRefused && ctx.onUnauthorized !== undefined
  if (!options?.silent && !askedToVerify) {
    ctx.message.destroy()
    if (sessionEnded && failed.index === 0) {
      sayNotSaved(ctx)
    } else if (reportedInWindow) {
      // nothing more to say here
    } else if (!failed) {
      const sentence = t('app.common.actions.set.all-applied', { count: ops.length })
      const own = options?.successMessage
      let description = sentence
      if (own) {
        // The same reading as a single write's (useHandleActions): a `${…}` over `.json` and `.response`, and the set's own sentence when
        // it cannot be evaluated (the writes were made: a failed wording must never turn them into an error).
        const secrets = ops.find((op) => op.secretValues)?.secretValues
        const { resolveJq } = ctx
        if (!own.text.startsWith('${')) {
          description = own.text
        } else if (resolveJq) {
          description = await displayText(() => resolveJq(own.text, templateJqInput(own.json, [], lastBody, {}, secrets)), sentence)
        }
      }
      ctx.notification.success({
        description,
        message: t('app.common.actions.set.applied'),
      })
    } else if (halted) {
      // Held until closed: the dialog is gone, and this is the only place that says what is still to do.
      ctx.notification.error({ description: haltedSentence(halted, ops, failed.index), duration: 0, message: t('app.common.actions.set.partially-applied') })
    } else if (stoppedForPerson || waitEnded !== undefined) {
      // Another person signed in: the sentence is the whole story (what was not sent, what was already made), in one place.
      ctx.notification.error({
        description: failed.message,
        message: failed.index > 0 ? t('app.common.actions.set.partially-applied') : t('app.common.actions.set.not-applied'),
      })
    } else if (unknown && !own) {
      // The op words its refusals by status, and this answer is none: no answer, or a server error. Nobody can say whether the write
      // was made, so nothing says it was not. An op that words no refusal keeps the set's own sentence below.
      const sentence = failed.status === 0 ? t('app.common.actions.service.unknown') : t('app.common.actions.set.unknown-server')
      ctx.notification.error({ description: describe ? describe(sentence) : sentence, message: t('app.common.actions.service.unknown-title') })
    } else if (own) {
      // The failing op's own words (its `errorMessage` / `errorMessageCases`). The title still says whether anything was
      // applied before it: the writes already made are not rolled back, and the words say what to do about them.
      ctx.notification.error({
        description: details ?? own,
        message: failed.index > 0 ? t('app.common.actions.set.partially-applied') : t('app.common.actions.set.not-applied'),
      })
    } else {
      // Honest partial-state reporting: name the failed op, count what was already applied
      // (NOT rolled back), and state that the remaining ops were NOT executed.
      const applied = failed.index
      const remaining = ops.length - failed.index - 1
      const label = opLabel(radius.ops[failed.index])
      const values = { applied, index: failed.index + 1, label, remaining, total: ops.length }
      // A refusal the portal has words for says them, with the server's text behind "Details"; any other keeps the server's in the sentence.
      // (An object still being deleted has its own words already, in place of the server's.)
      const answer = failed.status > 0 && failedBody && failed.message !== t('app.common.actions.set.still-deleting') ? failedBody : undefined
      const kind = answer ? refusalKind(failed.status, answer, ops[failed.index].verb) : 'other'
      const plain = answer && kind !== 'other' && kind !== 'forbidden'
        ? t('app.common.actions.set.failed-said', { ...values, sentence: refusalSentence(failed.status, { verb: ops[failed.index].verb }, answer, true) })
        : undefined
      const sentence = plain ?? t('app.common.actions.set.failed', { ...values, reason: failed.message })
      const help = ops[failed.index].onError?.errorDetails
      let description = describe ? describe(sentence) : sentence
      if (plain && answer) { description = refusalWithDetails(plain, help, failed.status, { message: failed.message, reason: answer.reason }) }
      ctx.notification.error({
        description,
        message: applied > 0 ? t('app.common.actions.set.partially-applied') : t('app.common.actions.set.not-applied'),
      })
    }
  }

  if (sessionEnded) { ctx.onUnauthorized?.(failedBody) }
  if (haltSession) { ctx.onUnauthorized?.(haltSession.body) }

  // The window of the waits: gone with a set that went through, the report of a refusal that came after the wait.
  if (session) {
    if (!failed) {
      closeAwaitSession(session)
    } else if (waitEnded === undefined && ctx.resolveJq) {
      await refuseAwaitSession(session, { ...ctx, resolveJq: ctx.resolveJq }, halted ? haltedSentence(halted, ops, failed.index) : own ?? failed.message)
    }
  }

  // Converge the UI after any applied write — same immediate + staggered background
  // re-invalidation runRest uses (snowplow's informer read can lag the write).
  // A write whose result is unknown may have landed: the page is read again for it too.
  if (!options?.skipRevalidate && (unknown || results.some((result) => result.ok))) {
    await ctx.invalidateQueries()
    for (const ms of POST_WRITE_REVALIDATE_DELAYS_MS) {
      const timer = setTimeout(() => { void ctx.invalidateQueries() }, ms)
      ctx.registerCleanup(() => clearTimeout(timer))
    }
  }

  // Last, because a trip to the sign-in provider leaves the page: whatever was applied has been revalidated by now.
  // The prompt tells the truth about it (earlier ops were written and are not rolled back), and then the set is not reopened.
  if (failed && refusal && halted === undefined) {
    ctx.message.destroy()
    const next = await takeSetRefusal(ctx, refusal, failed.index, options?.reopen ?? null, options?.fromForm, options?.askedAgain || sandboxConfined)
    if (next === 'again') { return runRestSet(ops, ctx, origin, { ...options, askedAgain: true }) }
  }

  return results
}
