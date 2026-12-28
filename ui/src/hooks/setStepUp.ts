/**
 * The step-up gate for a WRITE SET (runRestSet, which runRestOps and runRestFanOut ride): the same rule as one
 * write, applied op by op.
 *
 *   - Before anything is sent, every op is checked against the platform's gated list. If ANY op is gated and no
 *     valid credential for its level is held, nothing is sent: the person is asked to verify first.
 *   - Each op that matches carries the credential of ITS level; the others keep the session token.
 *   - A refused op (the cluster's `krateo:step-up-required`, which the list did not foresee) enters the same flow.
 *     Ops run in order and stop at the first failure, so ops BEFORE the refused one were written and are not rolled
 *     back: the prompt says so when that is the case, and the set is not reopened (it would write them twice).
 */
import type { StepUpCredential } from '../stepup/stepUpCredential'
import { type GateDecision, rememberRefusal, stepUpRefusalOf, verifiedLineOf } from '../stepup/stepUpGate'
import { showStepUpNotice } from '../stepup/stepUpNotice'
import type { PendingAction } from '../stepup/stepUpPending'
import type { VerifyRequest } from '../stepup/verifyConfirm'

import type { VerifiedAs } from './confirmModalProps'
import type { WriteOp } from './runRestSet'
import type { ActionContext } from './useHandleActions'

type SetStepUpContext = Pick<ActionContext, 'stepUp'>

/** What an op was decided to carry: the credential of its level, or nothing (the session token). */
export type SetDecisions = readonly GateDecision[]

/** Each op's decision, or undefined when this context has no gate (nothing is gated). */
/**
 * `resumedAcr` (a reopen after a step-up the cluster asked for) applies to the FIRST op only: a set is reopened
 * only when nothing was applied, so the op the cluster refused was the first.
 */
export const decideSet = async (ctx: SetStepUpContext, ops: readonly WriteOp[], resumedAcr?: string): Promise<SetDecisions | undefined> => {
  const { stepUp } = ctx
  if (!stepUp) { return undefined }
  const decisions = await Promise.all(ops.map((op, index) => stepUp.decide(op.verb, op.path, index === 0 ? resumedAcr : undefined)))

  return decisions.some((decision) => decision.kind !== 'open') ? decisions : undefined
}

/** The Verified line for the set's one confirm: the first held credential (every held one belongs to this person). */
export const setVerifiedLine = (decisions: SetDecisions | undefined, locale?: string): VerifiedAs | undefined => {
  const held = decisions?.find((decision) => decision.kind === 'held')

  return held?.kind === 'held' ? verifiedLineOf(held.credential, locale) : undefined
}

/**
 * The set's one confirm, when some op is gated and has no credential: Verify in place of the set's own button (the
 * dialog verifies; stepup/verifyConfirm.ts). The first such op names the level; one verification at a time.
 */
export const setVerifyRequest = (decisions: SetDecisions | undefined, reopen: PendingAction | null, fromForm?: boolean): VerifyRequest | undefined => {
  const needed = decisions?.find((decision) => decision.kind === 'needed')

  return needed?.kind === 'needed' ? { acr: needed.acr, expiredAt: needed.expiredAt, ...(fromForm ? { fromForm } : {}), label: needed.label, reopen } : undefined
}

/**
 * After the confirm: the decisions as of now (a credential may have run out while the dialog was open), or null
 * when some op still needs a verification, in which case the person has been asked and NOTHING is to be sent.
 * `reopen` is what to reopen on return (null where the origin cannot be reopened).
 */
export const setBeforeSend = async (ctx: SetStepUpContext, decisions: SetDecisions | undefined, reopen: PendingAction | null, fromForm?: boolean): Promise<SetDecisions | undefined | null> => {
  if (!ctx.stepUp || !decisions) { return decisions }
  const now = decisions.map((decision) => ctx.stepUp?.recheck(decision) ?? decision)
  const needed = now.find((decision) => decision.kind === 'needed')
  if (needed?.kind === 'needed') {
    await ctx.stepUp.require({ acr: needed.acr, action: reopen, expiredAt: needed.expiredAt, ...(fromForm ? { fromForm } : {}), label: needed.label })

    return null
  }

  return now
}

/** The credential op `index` must carry, or undefined for the session token. */
export const credentialForOp = (decisions: SetDecisions | undefined, index: number): StepUpCredential | undefined => {
  const decision = decisions?.[index]

  return decision?.kind === 'held' ? decision.credential : undefined
}

/** A refused op's step-up demand, from its status and parsed body; null for any other refusal. */
export const refusalOfOp = (ctx: SetStepUpContext, status: number, body: unknown, sent: StepUpCredential | undefined, op: Pick<WriteOp, 'path' | 'verb'>): ReturnType<typeof stepUpRefusalOf> => {
  const refusal = ctx.stepUp ? stepUpRefusalOf(status, body, sent ? { acr: sent.acr } : undefined) : null
  rememberRefusal(op.verb, op.path, refusal)

  return refusal
}

/**
 * Take a refusal that is the platform asking for a step-up: ask, or explain the dead end. `applied` is how many ops
 * went through before it; when any did, the set is NOT reopened (it would write them again) and the prompt says so.
 */
export const takeSetRefusal = async (
  ctx: SetStepUpContext,
  refusal: NonNullable<ReturnType<typeof stepUpRefusalOf>>,
  applied: number,
  reopen: PendingAction | null,
  fromForm?: boolean,
  askedAgain?: boolean,
): Promise<'again' | undefined> => {
  if (!ctx.stepUp) { return }
  if (refusal.kind === 'dead-end') {
    showStepUpNotice({ kind: 'not-configured' })

    return
  }
  // Nothing was applied and nothing can reopen it: the set is run once more, and its confirm asks for the verification in place.
  if (applied === 0 && reopen === null && refusal.acr !== undefined && !askedAgain) { return 'again' }
  await ctx.stepUp.require({ ...refusal, ...(applied > 0 ? { applied } : {}), action: applied > 0 ? null : reopen, ...(fromForm ? { fromForm } : {}) })
}
