/**
 * The step-up gate as `runRest` meets it: four steps around a confirmed write, kept out of useHandleActions.ts
 * (max-lines) and kept together because they share one decision.
 *
 *   decideStepUp     BEFORE the dialog: is this write gated, and is a verification held? (so the dialog can say so)
 *   gateWrite        the confirm of a write (its blast radius) or of a read that asks for one; null when the person declines
 *   confirmWrite     the same confirm as always; with a verification held it carries the "Verified as … until …" line
 *   stepUpBeforeSend AFTER the confirm, BEFORE the request: a gated write without a valid credential is not sent
 *   stepUpOnRefusal  after a refusal: the platform asking for a stronger sign-in enters the same flow
 *
 * With no gate on the context (`ctx.stepUp` absent: a public page, a test) every step is a pass-through and the
 * write is byte-identical to what it was.
 */
import { buildBlastRadius, isMergePatchHeaders, isMutatingVerb } from '../components/BlastRadius/buildBlastRadius'
import { getLocale } from '../i18n'
import type { InteractionHeld } from '../otel/interactions'
import type { StepUpCredential } from '../stepup/stepUpCredential'
import { type GateDecision, rememberRefusal, stepUpRefusalOf, verifiedLineOf } from '../stepup/stepUpGate'
import { showStepUpNotice } from '../stepup/stepUpNotice'
import { type PendingAction, rowDigestOf, widgetKeyOf } from '../stepup/stepUpPending'
import type { WidgetAction } from '../types/Widget'

import type { BlastRadius } from './blastRadius.types'
import type { ActionContext, ActionRuntime } from './useHandleActions'

/**
 * What a step-up trip must remember to reopen THIS action on return, or null when it cannot be reopened: the
 * action fires from a Form (its values would be lost, and may be secrets), from an agent, or from no widget.
 * A Table/List row is remembered by its check value only (rowDigestOf), never by its cells: on return the widget
 * finds the live row with that digest. A row action that cannot be digested is not reopenable.
 */
export const fromFormOf = (runtime: ActionRuntime): boolean =>
  runtime.onFailed !== undefined || runtime.onRefused !== undefined || runtime.interaction !== undefined || (runtime.secretPaths?.length ?? 0) > 0

/** `{ fromForm: true }` for a Form's action, and nothing otherwise: what the verification request and the gate carry on (their shape is unchanged for every other control). */
export const fromFormFlag = (runtime: ActionRuntime): { fromForm?: true } => (fromFormOf(runtime) ? { fromForm: true } : {})

export const reopenableOf = async (action: WidgetAction, runtime: ActionRuntime): Promise<PendingAction | null> => {
  const widget = widgetKeyOf(runtime.widget)
  if (widget === null || fromFormOf(runtime) || runtime.origin?.actor === 'agent') { return null }

  const rowDigest = runtime.customPayload ? await rowDigestOf(runtime.customPayload) : undefined
  if (runtime.customPayload && rowDigest === undefined) { return null }
  return { actionId: action.id, ...(runtime.triggerDanger ? { danger: true } : {}), ...(rowDigest ? { rowDigest } : {}), widget }
}

/** The write's gate decision, or undefined when there is no gate on this context. `url` is the URL the request will go to. */
export const decideStepUp = (ctx: ActionContext, verb: string, url: string, runtime: ActionRuntime): Promise<GateDecision | undefined> =>
  (ctx.stepUp ? ctx.stepUp.decide(verb, url, runtime.stepUpAcr) : Promise.resolve(undefined))

/**
 * The write's confirm. The extra argument is passed ONLY when there is a verification to show, so a write that
 * is not gated calls `ctx.confirm` with exactly the arguments it always had.
 */
export const confirmWrite = async (ctx: ActionContext, radius: BlastRadius, action: WidgetAction & { type: 'rest' }, runtime: ActionRuntime, gate: GateDecision | undefined): Promise<boolean> => {
  if (gate?.kind === 'held') { return ctx.confirm(radius, action.confirmation, runtime.triggerDanger, verifiedLineOf(gate.credential, getLocale())) }
  // Gated and nothing held: this dialog is where the person verifies (Verify in place of the action's own button).
  if (gate?.kind === 'needed') {
    return ctx.confirm(radius, action.confirmation, runtime.triggerDanger, undefined, {
      acr: gate.acr, expiredAt: gate.expiredAt, ...fromFormFlag(runtime), label: gate.label, reopen: await reopenableOf(action, runtime),
    })
  }
  return ctx.confirm(radius, action.confirmation, runtime.triggerDanger)
}

/**
 * After the person confirmed: the credential the request must carry (none for a write that is not gated), or
 * null when the write must NOT be sent because a verification is needed first. A credential that ran out while
 * the dialog was open counts as none. When it returns null the person has been asked, and the action is
 * remembered so it reopens on return.
 */
export const stepUpBeforeSend = async (
  ctx: ActionContext,
  gate: GateDecision | undefined,
  action: WidgetAction,
  runtime: ActionRuntime,
): Promise<{ credential?: StepUpCredential } | null> => {
  if (!ctx.stepUp || !gate || gate.kind === 'open') { return {} }
  const now = ctx.stepUp.recheck(gate)
  if (now.kind === 'needed') {
    ctx.setLoading(false)
    await ctx.stepUp.require({ acr: now.acr, action: await reopenableOf(action, runtime), expiredAt: now.expiredAt, ...fromFormFlag(runtime), label: now.label })

    return null
  }

  return now.kind === 'held' ? { credential: now.credential } : {}
}

/**
 * A refused write that is the platform asking for a stronger sign-in (a 401 with a step-up cause, or a 403 whose
 * message names the requirement). True when it was taken: the person is asked to verify and the action reopens
 * on return; nothing was written, and no error is shown. False for every other refusal, which the caller shows
 * as it always has.
 *
 * `'again'` when nothing could reopen the action (a Form): going to the sign-in provider would lose what was
 * entered, so the caller runs the action once more, and its own confirm asks for the verification in place. The
 * refused write is remembered (`write`), so that try, and every later one, is decided as gated. Only an action
 * with a confirm (`write.confirms`) is run again: one without would be sent by itself.
 */
export const stepUpOnRefusal = async (
  ctx: ActionContext,
  response: { status: number; body: unknown },
  credential: StepUpCredential | undefined,
  action: WidgetAction,
  runtime: ActionRuntime,
  /** The write that was refused; absent for a change to a service, which says what it needs in its own entry. */
  write?: { confirms: boolean; method: string; url: string },
): Promise<boolean | 'again'> => {
  const ask = ctx.stepUp ? stepUpRefusalOf(response.status, response.body, credential ? { acr: credential.acr } : undefined) : null
  if (!ctx.stepUp || !ask) { return false }
  ctx.message.destroy()
  if (ask.kind === 'dead-end') {
    showStepUpNotice({ kind: 'not-configured' })

    return true
  }
  const reopen = await reopenableOf(action, runtime)
  if (write) {
    rememberRefusal(write.method, write.url, ask)
    if (write.confirms && reopen === null && ask.acr !== undefined && !runtime.askedAgain) { return 'again' }
  }
  await ctx.stepUp.require({ ...ask, action: reopen, ...fromFormFlag(runtime) })

  return true
}

/** What follows a taken refusal: the interaction of this try has failed, and `'again'` runs the action once more. */
export const afterStepUp = async (stepped: true | 'again', held: InteractionHeld, again: () => Promise<void>): Promise<void> => {
  held.span?.failed('the platform asked for a step-up')
  if (stepped === 'again') { await again() }
}

/**
 * The confirm of one rest action's request, with the gate decided before it. A mutating verb is ALWAYS confirmed (its blast radius is
 * shown), except a person's own choice (`personalChoice`); a read is confirmed only when the action asks (`requireConfirmation`).
 * Returns the radius that was confirmed (none for a read), or null when the person declined: nothing is sent and loading is off.
 */
export const gateWrite = async (
  ctx: ActionContext,
  action: WidgetAction & { type: 'rest' },
  runtime: ActionRuntime,
  gate: GateDecision | undefined,
  what: { headers: readonly string[]; path: string; payload: Parameters<typeof buildBlastRadius>[0]['payload']; personalChoice: boolean; secretTargets: string[]; shown?: Partial<Parameters<typeof buildBlastRadius>[0]>; verb: string },
): Promise<{ radius?: BlastRadius } | null> => {
  const { headers, path, payload, personalChoice, secretTargets, shown, verb } = what
  if (!isMutatingVerb(verb)) {
    if (action.requireConfirmation && !(await ctx.confirm(undefined, action.confirmation, runtime.triggerDanger))) {
      ctx.setLoading(false)

      return null
    }

    return {}
  }
  const radius = buildBlastRadius({ maskTargets: secretTargets, mergePatch: isMergePatchHeaders(headers), path, payload, verb, ...shown })
  if (!personalChoice && !(await confirmWrite(ctx, radius, action, runtime, gate))) {
    ctx.setLoading(false)

    return null
  }

  return { radius }
}
