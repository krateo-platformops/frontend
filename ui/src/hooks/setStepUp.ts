/**
 * The step-up gate for a WRITE SET (runRestSet, which runRestOps and runRestFanOut ride): the same rule as one
 * write, applied op by op.
 *
 *   - Before anything is sent, every op is checked against the platform's gated list. If ANY op is gated and no
 *     valid credential for its level is held, nothing is sent: the person is asked to verify first.
 *   - Each op that matches carries the credential of ITS level; the others keep the session token.
 *   - A refused op (the cluster's `krateo:step-up-required`, which the list did not foresee) enters the same flow.
 *     Refused at its first op, nothing was written: the set is run once more and its own confirm asks. Refused at a LATER
 *     op, the ops before it are written and are not rolled back: the verification is asked in place and the set goes on
 *     from that op (goOnAfterRefusal), so that a set is not left half made. Stopped there, the person reads what is still to do and why.
 */
import { buildBlastRadiusSet, parseTargetFromPath } from '../components/BlastRadius/buildBlastRadius'
import { t } from '../i18n'
import type { StepUpCredential } from '../stepup/stepUpCredential'
import { type GateDecision, rememberRefusal, stepUpRefusalOf, verifiedLineOf } from '../stepup/stepUpGate'
import { showStepUpNotice } from '../stepup/stepUpNotice'
import type { PendingAction } from '../stepup/stepUpPending'
import type { VerifyRequest } from '../stepup/verifyConfirm'
import type { RestActionConfirmation } from '../types/Widget'
import { type SessionEndedError, sessionEndedOf } from '../utils/sessionEndedError'

import type { VerifiedAs } from './confirmModalProps'
import type { StopReason } from './readFirst'
import type { WriteOp } from './runRestSet'
import type { ActionContext } from './useHandleActions'

type SetStepUpContext = Pick<ActionContext, 'stepUp'>
type GoOnContext = SetStepUpContext & Pick<ActionContext, 'confirm' | 'setLoading'>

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

/**
 * The credential op `index` must carry, or undefined for the session token. Looked up again right before the op: a set verified once more
 * part-way sends the rest with the new one. With none valid now, the one it was decided with is sent, and the platform's answer asks.
 */
export const credentialForOp = (ctx: SetStepUpContext, decisions: SetDecisions | undefined, index: number): StepUpCredential | undefined => {
  const decision = decisions?.[index]
  if (decision?.kind !== 'held') { return undefined }
  const now = ctx.stepUp?.recheck(decision)

  return now?.kind === 'held' ? now.credential : decision.credential
}

/** A refused op's step-up demand, from its status and parsed body; null for any other refusal. */
export const refusalOfOp = (ctx: SetStepUpContext, status: number, body: unknown, sent: StepUpCredential | undefined, op: Pick<WriteOp, 'path' | 'verb'>): ReturnType<typeof stepUpRefusalOf> => {
  const refusal = ctx.stepUp ? stepUpRefusalOf(status, body, sent) : null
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
  // Nothing was applied: the set is run once more, and its confirm asks for the verification in place, without leaving the page.
  if (applied === 0 && refusal.acr !== undefined && !askedAgain) { return 'again' }
  await ctx.stepUp.require({ ...refusal, ...(applied > 0 ? { applied } : {}), action: applied > 0 ? null : reopen, ...(fromForm ? { fromForm } : {}) })
}

/**
 * Why a set refused part-way for a verification does not go on: the person did not verify, the verification isn't possible, it was no longer
 * valid once the look again was over, or what the set depends on changed or could not be read.
 */
export type HaltReason = 'changed' | 'expired' | 'unavailable' | 'unread' | 'unverified'

export type GoOn =
  /** Send the refused op once more, with this verification. */
  | { kind: 'go'; credential: StepUpCredential }
  /** Send nothing more. `sessionEnded`: the answer that said the sign-in is over. */
  | { kind: 'halt'; reason: HaltReason; sessionEnded?: SessionEndedError }
  /** Someone else is signed in now: the rest is not theirs to send, nor to verify for. */
  | { kind: 'person' }

/**
 * A set refused at an op that is not its first: whether it can go on from there, and with what. The refusal is remembered
 * (refusalOfOp), so the op is decided as gated now. A verification already held for its level is used as it is: the person
 * confirmed the whole set, and verified. With none held, the dialog lists the ops still to be sent and asks for it. Then the
 * caller's look is repeated: a verification can take minutes, and what the rest depends on may have changed meanwhile.
 * A refusal that names no level can't be answered by a verification: the set ends there, on this page, and says what is still to do.
 *
 * `undefined`: not a refusal of a later op that asks for a verification; it is taken as any other.
 */
export const goOnAfterRefusal = async (
  ctx: GoOnContext,
  refusal: ReturnType<typeof stepUpRefusalOf>,
  ops: readonly WriteOp[],
  index: number,
  options: { confirmation?: RestActionConfirmation; fromForm?: boolean; lookAgain?: (from: number) => Promise<StopReason | undefined>; samePerson: () => boolean },
): Promise<GoOn | undefined> => {
  const { stepUp } = ctx
  if (!stepUp || index === 0 || refusal?.kind !== 'require') { return undefined }
  if (refusal.acr === undefined) { return { kind: 'halt', reason: 'unavailable' } }
  const decided = await stepUp.decide(ops[index].verb, ops[index].path, refusal.acr)
  if (decided.kind === 'open') { return { kind: 'halt', reason: 'unavailable' } }
  if (decided.kind === 'needed') {
    let reason: HaltReason = 'unverified'
    const verify: VerifyRequest = {
      acr: decided.acr, applied: index, expiredAt: decided.expiredAt, ...(options.fromForm ? { fromForm: true } : {}), label: decided.label, onNotPossible: () => { reason = 'unavailable' }, reopen: null, samePerson: options.samePerson,
    }
    // The dialog is the person's turn: only while it is open is the control not shown as working.
    ctx.setLoading(false)
    const verified = await ctx.confirm(buildBlastRadiusSet(ops.slice(index)), options.confirmation, undefined, undefined, verify)
    ctx.setLoading(true)
    if (!options.samePerson()) { return { kind: 'person' } }
    if (!verified) { return { kind: 'halt', reason } }
  }
  try {
    const stopped = await options.lookAgain?.(index)
    if (stopped !== undefined) { return { kind: 'halt', reason: stopped === 'read-failed' || stopped === 'bad-setup' ? 'unread' : 'changed' } }
  } catch (error) {
    const sessionEnded = sessionEndedOf(error)
    if (!sessionEnded) { throw error }

    return { kind: 'halt', reason: 'unread', sessionEnded }
  }
  if (!options.samePerson()) { return { kind: 'person' } }
  const now = stepUp.recheck(decided)

  return now.kind === 'held' ? { credential: now.credential, kind: 'go' } : { kind: 'halt', reason: 'expired' }
}

/** What an op still has to do, as a person reads it: the object's kind and name ("RoleBinding team-a"), the resource where the body names no kind; a removal says so. */
const stillToDo = (op: WriteOp): string => {
  const body = op.payload as { kind?: unknown; metadata?: { name?: unknown } } | undefined
  const target = parseTargetFromPath(op.path)
  const kind = typeof body?.kind === 'string' ? body.kind : target?.gvr.resource
  const name = typeof body?.metadata?.name === 'string' ? body.metadata.name : target?.name

  const object = [kind, name].filter(Boolean).join(' ')

  return op.verb === 'DELETE' ? t('app.common.actions.set.to-remove', { object }) : object
}

const HALT_SENTENCE = {
  changed: 'app.common.actions.set.stopped-changed',
  expired: 'app.common.actions.set.stopped-expired',
  unavailable: 'app.common.actions.set.stopped-unavailable',
  unread: 'app.common.actions.set.stopped-unread',
  unverified: 'app.common.actions.set.stopped-unverified',
} as const satisfies Record<HaltReason, Parameters<typeof t>[0]>

/** Said when a set stops part-way for one of these reasons: why, what is done and stays, and by name what is still to do. */
export const haltedSentence = (reason: HaltReason, ops: readonly WriteOp[], index: number): string =>
  t(HALT_SENTENCE[reason], { applied: index, missing: ops.slice(index).map(stillToDo).join(', '), total: ops.length })
