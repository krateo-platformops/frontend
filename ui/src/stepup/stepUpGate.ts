/**
 * The gate a write passes BEFORE it is sent: is this write on the platform's gated list, and does the
 * portal hold a step-up credential for the level it asks? (Decided here; shown and sent by useHandleActions.)
 *
 * It sits after the person has confirmed and before the request, and it only ever decides what the request
 * carries. A write that is not gated is not touched: no list match, no credential, the session token, as before.
 */
import { parseTargetFromPath } from '../components/BlastRadius/buildBlastRadius'
import { AUTH_FAILURE_REASONS, authFailureCauseOf, stepUpCredentialStillMissing } from '../utils/authFailureCause'
import { getUserInfo } from '../utils/getUserInfo'

import { type GatedAction, matchGatedAction, verbOfMethod } from './gatedActions'
import { readGatedActions, readGatedLabels } from './gatedActionsRead'
import { gatedLabelOf } from './gatedLabel'
import { clockTime, credentialStatus, dropCredential, refusedWrite, rememberRefusedWrite, type StepUpCredential } from './stepUpCredential'

export type GateDecision =
  /** Not gated (or gating is unavailable): send as today. */
  | { kind: 'open' }
  /** Gated, and a valid credential for its acr is held. */
  | { kind: 'held'; acr: string; label?: string; credential: StepUpCredential }
  /** Gated, and no valid credential is held. `expiredAt` when one was and ran out. */
  | { kind: 'needed'; acr: string; label?: string; expiredAt?: number }

export interface GateConfig {
  apiBaseUrl: string
  /** The `/call` path of the list; '' reads nothing. */
  gatedPath: string
  getAccessToken: () => string
}

export const statusToDecision = (acr: string, label: string | undefined, now: number): GateDecision => {
  const status = credentialStatus(acr, getUserInfo().username, now)
  if (status.state === 'valid') { return { acr, credential: status.credential, kind: 'held', label } }
  return { acr, kind: 'needed', label, ...(status.state === 'expired' ? { expiredAt: status.expiredAt } : {}) }
}

/** What names one write: verb, group, resource (with its subresource), namespace and name; a create that carries no name is named by its collection. */
const writeTargetKey = (method: string, url: string): string | undefined => {
  const verb = verbOfMethod(method)
  const target = verb === undefined ? undefined : parseTargetFromPath(url)

  return target && JSON.stringify([verb, target.gvr.group, target.gvr.resource, target.namespace ?? '', target.name ?? ''])
}

/** Keep, for this session and in memory only, that the platform refused this write until the person verifies at `acr`. */
export const rememberRefusal = (method: string, url: string, refusal: StepUpRefusal | null): void => {
  const target = writeTargetKey(method, url)
  const { username } = getUserInfo()
  if (target !== undefined && username !== undefined && refusal?.kind === 'require' && refusal.acr !== undefined) {
    rememberRefusedWrite(target, refusal.acr, refusal.capability, username)
  }
}

/**
 * Decide for one write. `method` is the HTTP method the portal will use and `url` its `/call` URL.
 * `resumedAcr` is set only on an action reopened after a step-up the cluster asked for (the 403 fallback):
 * the list does not name that write, so the credential just obtained is what it must carry.
 */
export const decideGate = async (
  config: GateConfig,
  method: string,
  url: string,
  resumedAcr?: string,
  now: number = Date.now(),
): Promise<GateDecision> => {
  const verb = verbOfMethod(method)
  const target = verb === undefined ? undefined : parseTargetFromPath(url)
  if (verb === undefined || target === undefined) { return { kind: 'open' } }
  const list: GatedAction[] = await readGatedActions(config.apiBaseUrl, config.gatedPath, config.getAccessToken)
  const entry = matchGatedAction(list, {
    group: target.gvr.group,
    namespace: target.namespace,
    resource: target.gvr.resource,
    verb,
    version: target.gvr.version,
  })
  if (entry) { return statusToDecision(entry.acr, gatedLabelOf(entry), now) }
  // Not on the list, but the platform refused it for this: the next try is decided as if it were.
  const seen = refusedWrite(writeTargetKey(method, url) ?? '', getUserInfo().username)
  if (seen) {
    const named = seen.capability === undefined
      ? undefined
      : list.find((one) => one.capability === seen.capability) ?? (await readGatedLabels(config.apiBaseUrl, config.gatedPath, config.getAccessToken)).find((one) => one.capability === seen.capability)

    return statusToDecision(seen.acr, gatedLabelOf(named), now)
  }
  if (resumedAcr !== undefined) {
    const decision = statusToDecision(resumedAcr, undefined, now)
    if (decision.kind === 'held') { return decision }
  }
  return { kind: 'open' }
}

/** The decision again, as of now: the credential may have run out while the dialog was open. */
export const recheckGate = (decision: GateDecision, now: number = Date.now()): GateDecision =>
  (decision.kind === 'open' ? decision : statusToDecision(decision.acr, decision.label, now))

/** What a dialog says about a held credential: who, and until when (local HH:MM). */
export const verifiedLineOf = (credential: StepUpCredential, locale?: string): { username: string; until: string } =>
  ({ until: clockTime(credential.expiresAt, locale), username: credential.username })

/**
 * The cluster's own demand for a step-up, from a 403's Kubernetes Status `message`:
 *
 *   krateo:step-up-required acr=<acr> capability=<id>; <human label>
 *
 * The token is found ANYWHERE in the message, after the apiserver's prefix: an admission denial always arrives as
 * `<kind> "<name>" is invalid: : ValidatingAdmissionPolicy '<policy>' with binding '<binding>' denied request: <token>`.
 * It must start the message or follow whitespace (a token glued to other text is not one), and the whole grammar
 * must match, `;` included: it is machine-written, and what follows the `;` is the label, shown as text. A message
 * that merely contains the words is an ordinary 403. Nothing keys on the policy or binding names.
 */
export const parseStepUpRequired = (message: unknown): { acr: string; capability: string; label?: string } | null => {
  if (typeof message !== 'string') { return null }
  const match = /(?:^|\s)krateo:step-up-required acr=(\S+) capability=([^\s;]+)\s*;/.exec(message)
  if (!match) { return null }
  const label = message.slice(match.index + match[0].length).trim().slice(0, 160)
  return { acr: match[1], capability: match[2], ...(label === '' ? {} : { label }) }
}

/** What a refused write asks of the step-up flow. */
export type StepUpRefusal =
  /** Verify, then reopen the action. `expiredAt` when the credential the request carried had run out. */
  | { kind: 'require'; acr?: string; label?: string; expiredAt?: number; capability?: string }
  /** A step-up credential was sent and the platform still wants one: another trip cannot help. */
  | { kind: 'dead-end' }

/**
 * Whether a refused write is the platform asking for a step-up, and what to do about it. `sent` is the
 * credential the refused request carried, if it carried one (then a refusal can never mean "get one" again
 * for the same reason: that would loop).
 *
 *   - 403 whose Status message carries `krateo:step-up-required acr=… capability=…;` (anywhere in the message, after
 *     the apiserver's prefix): the cluster refused a write
 *     the portal's list did not foresee. Nothing was written.
 *   - 401 whose cause is a step-up one (`StepUpRequired`, `InsufficientAssurance`, or, for a request that
 *     carried the step-up token, its expiry): classified by utils/authFailureCause.ts with the token kind.
 * Anything else is `null`: an ordinary refusal, shown as today.
 */
export const stepUpRefusalOf = (
  status: number,
  body: unknown,
  sent?: Pick<StepUpCredential, 'acr' | 'token'>,
  now: number = Date.now(),
): StepUpRefusal | null => {
  if (status === 403) {
    const parsed = parseStepUpRequired((body as { message?: unknown } | null)?.message)
    if (parsed === null || sent !== undefined) { return null }
    return { acr: parsed.acr, capability: parsed.capability, kind: 'require', label: parsed.label }
  }
  if (status !== 401) { return null }
  const cause = authFailureCauseOf(body, { tokenKind: sent ? 'step-up' : 'session' })
  if (sent && cause.reason === AUTH_FAILURE_REASONS.stepUpRequired) {
    // A second StepUpRequired straight after a verification that was accepted: a fault another prompt cannot fix.
    return stepUpCredentialStillMissing(cause.reason).action === 'configuration-fault' ? { kind: 'dead-end' } : null
  }
  if (cause.action !== 'step-up') { return null }
  if (sent) { dropCredential(sent, now) }
  return { acr: sent?.acr, expiredAt: sent ? now : undefined, kind: 'require' }
}
