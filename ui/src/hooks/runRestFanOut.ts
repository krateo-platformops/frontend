/**
 * runRestFanOut — the W3-1 fan-out consumer of the applySet fabric: a rest action whose
 * `fanOutPath` names an ARRAY field in the submitted values expands into ONE ordered
 * write per element. For each write, the array field is replaced by the single element
 * BEFORE payload/payloadToOverride interpolation, so the chart's existing
 * `${ .json.<field> }` expressions see a scalar and can derive the per-op name/target
 * (e.g. `spec.deploy.targetRef.name` per selected cluster — one blueprint → N spokes).
 *
 * The whole set rides runRestSet: ONE aggregated W0-2 confirm, sequential
 * stop-on-first-error dispatch, per-item results, ONE W0-3 set AuditRecord. The per-op
 * /call path gets the op's own metadata name/namespace (same updateNameNamespace rule
 * as the single-write path).
 *
 * Sibling of runRestSet (useHandleActions.ts hosts the scalar run* handlers; the set
 * fabric modules live apart only for the max-lines budget — call-time-only references,
 * so the import cycle is inert under ESM).
 */

import { isMutatingVerb } from '../components/BlastRadius/buildBlastRadius'
import { t } from '../i18n'
import type { ResourceRef, WidgetAction } from '../types/Widget'
import { ANY_ITEM, omitSecretPaths, secretValuesOf } from '../utils/secretFields'

import { fromFormFlag, reopenableOf } from './actionStepUp'
import { writeTargetName } from './callPath'
import { recheckBeforeSend, type ReadAnswers } from './readFirst'
import { runRestSet, type WriteOp } from './runRestSet'
import { addressNow, stillAt } from './successRedirect'
import type { ActionContext, ActionRuntime } from './useHandleActions'
import { buildPayloadDetailed, interpolateRedirectUrl, updateNameNamespace } from './useHandleActions'

export const runRestFanOut = async (
  action: WidgetAction & { type: 'rest' },
  resourceRef: ResourceRef,
  runtime: ActionRuntime,
  ctx: ActionContext,
  read?: ReadAnswers
): Promise<void> => {
  const { fanOutPath = '', onEventNavigateTo, onSuccessNavigateTo } = action
  // Where the person is when the write starts: the success redirect is skipped if they have moved on by then (successRedirect.ts).
  const startedAt = addressNow()
  const { customPayload } = runtime
  // Only when the form has secret fields: their values, scrubbed from each op's outcome message.
  const secrets = runtime.secretPaths?.length ? secretValuesOf(customPayload, runtime.secretPaths) : undefined
  const { verb } = resourceRef

  const fail = (description: string): void => {
    ctx.message.destroy()
    ctx.notification.error({ description, message: t('app.common.actions.error-title') })
    ctx.setLoading(false)
  }

  // The author's mistake, or a list the person left empty: the person reads a plain sentence; the technical one, with the field's name, goes to the console.
  const failNotSetUp = (technical: string): void => {
    console.error(`[rest action ${action.id}] ${technical}`)
    fail(t('app.common.actions.not-set-up'))
  }
  const failNothingChosen = (technical: string): void => {
    console.error(`[rest action ${action.id}] ${technical}`)
    fail(t('app.common.actions.fan-out.nothing-chosen'))
  }

  // The awaited-event redirect is single-resource by design (one uid) — meaningless for a set.
  if (onEventNavigateTo) {
    failNotSetUp(t('app.common.actions.fan-out.no-event-navigate'))

    return
  }
  if (!isMutatingVerb(verb)) {
    failNotSetUp(t('app.common.actions.fan-out.not-mutating', { verb }))

    return
  }
  const elements: readonly unknown[] | undefined = Array.isArray(customPayload?.[fanOutPath])
    ? (customPayload[fanOutPath] as readonly unknown[])
    : undefined
  if (!elements || elements.length === 0) {
    failNothingChosen(t('app.common.actions.fan-out.empty-field', { field: fanOutPath }))

    return
  }

  // The element replaces the array field, so a row secret `[fanOutPath, '*', …]` is, for each op,
  // `[fanOutPath, …]` — rewritten here so `.json.<fanOutPath>.<field>` is matched exactly.
  const opSecretPaths = (runtime.secretPaths ?? []).map((path) =>
    (path[0] === fanOutPath && path[1] === ANY_ITEM ? [path[0], ...path.slice(2)] : path))

  // One op per element: the element replaces the array field for THIS op's interpolation. Built from the answers of `readFirst` (none
  // without it), and built again right before the send, with the same `at`, to be compared.
  const buildOps = async (again: ReadAnswers | undefined, at: Date): Promise<WriteOp[]> => {
    const built: WriteOp[] = []
    for (const [position, element] of elements.entries()) {
      const perOpValues = { ...customPayload, [fanOutPath]: element }
      // eslint-disable-next-line no-await-in-loop -- payloads build sequentially to keep op order deterministic
      const { payload, secretTargets } = await buildPayloadDetailed(action, resourceRef.payload, perOpValues, ctx.resolveJq, opSecretPaths, { at, index: position, read: again })
      const name = writeTargetName(verb, payload?.metadata?.name)
      const namespace = payload?.metadata?.namespace
      const path = (name ?? namespace) ? updateNameNamespace(resourceRef.path, name, namespace) : resourceRef.path
      built.push({ maskTargets: secretTargets, path, payload, verb, ...(secrets ? { secretValues: secrets } : {}) })
    }

    return built
  }
  const stampedAt = new Date()
  const ops = await buildOps(read, stampedAt)
  const comparable = (list: readonly WriteOp[]): unknown => list.map(({ path, payload, verb: opVerb }) => ({ path, payload, verb: opVerb }))

  // runRestSet owns the gate, dispatch, set toast, provenance and cache re-invalidation.
  const results = await runRestSet(ops, ctx, runtime.origin, { confirmation: action.confirmation, ...fromFormFlag(runtime), reopen: await reopenableOf(action, runtime), stepUpAcr: runtime.stepUpAcr, ...(action.readFirst && read !== undefined ? { beforeSend: () => recheckBeforeSend(action.readFirst!, customPayload ?? {}, ctx, async (again) => comparable(await buildOps(again, stampedAt)), comparable(ops)) } : {}), ...(action.successMessage ? { successMessage: { json: omitSecretPaths<Record<string, unknown>>(customPayload ?? {}, runtime.secretPaths ?? []), text: action.successMessage } } : {}) })
  if (!results || !results.every((result) => result.ok)) {
    return
  }

  // Every write of the set applied (a partial set is not success): the Form stops holding what it sent.
  runtime.onSucceeded?.()
  ctx.closeDrawer()
  if (onSuccessNavigateTo) {
    const target = interpolateRedirectUrl(omitSecretPaths(customPayload ?? {}, runtime.secretPaths ?? []), onSuccessNavigateTo) ?? onSuccessNavigateTo
    if (stillAt(startedAt)) { void ctx.navigate(target) }
  }
}
