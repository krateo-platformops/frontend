/**
 * runRestOps — the W3-2 multi-op consumer of the applySet fabric: a rest action whose
 * `ops` lists N DISTINCT writes applies them as ONE ordered gated set — e.g. one Form
 * submit creating a Role AND its RoleBinding (different resource plurals, different
 * payload shapes; later a ConfigMap + RestDefinition for the KOG builder). Each entry
 * resolves its OWN resource ref (verb + path + payload base) and builds its OWN
 * payload/payloadToOverride, all interpolating `${ .json.* }` against the SAME
 * submitted values. This composes with runRestFanOut, which fans ONE payload template
 * over an array element-by-element; `ops` composes N distinct templates instead —
 * the two are mutually exclusive on an action.
 *
 * The whole set rides runRestSet: ONE aggregated W0-2 confirm, sequential
 * stop-on-first-error dispatch, per-item results, ONE W0-3 set AuditRecord. Each op's
 * /call path gets its own payload's metadata name/namespace (same updateNameNamespace
 * rule as the single-write path). The action's top-level resourceRefId/payload are
 * IGNORED here — the entries carry everything (the dispatcher still requires the
 * top-level id to resolve; charts point it at the first op's ref).
 *
 * `.json` of an entry is the SUBMITTED values; for an action with none (a Button has no form) it is the action's own `payload`, so an entry's `fanOutPath` names an array there.
 * An empty array adds no write; a missing or non-array one is a config error and dispatches nothing.
 *
 * Sibling of runRestFanOut (useHandleActions.ts hosts the scalar run* handlers; the
 * set fabric modules live apart only for the max-lines budget — call-time-only
 * references, so the import cycle is inert under ESM).
 */

import { isMutatingVerb } from '../components/BlastRadius/buildBlastRadius'
import { t } from '../i18n'
import type { WidgetAction } from '../types/Widget'
import { ANY_ITEM, omitSecretPaths, secretValuesOf } from '../utils/secretFields'
import { sessionEndedOf } from '../utils/sessionEndedError'
import { getResourceRef } from '../utils/utils'

import { fromFormFlag, reopenableOf } from './actionStepUp'
import type { AwaitStep } from './awaitStep'
import { writeTargetName } from './callPath'
import { looksOfSet, type ReadAnswers } from './readFirst'
import { runRestSet, type WriteOp } from './runRestSet'
import { addressNow, stillAt } from './successRedirect'
import type { ActionContext, ActionRuntime } from './useHandleActions'
import { buildPayloadDetailed, interpolateRedirectUrl, templateBodyOf, updateNameNamespace } from './useHandleActions'

/** What the person confirmed, to be compared with what is built again right before the send: the requests themselves, in order. */
const comparable = (ops: readonly WriteOp[]): unknown[] => ops.map(({ path, payload, verb }) => ({ path, payload, verb }))

export const runRestOps = async (
  action: WidgetAction & { type: 'rest' },
  runtime: ActionRuntime,
  ctx: ActionContext,
  read?: ReadAnswers
): Promise<void> => {
  const { fanOutPath, onEventNavigateTo, onSuccessNavigateTo, ops = [] } = action
  // Where the person is when the write starts: the success redirect is skipped if they have moved on by then (successRedirect.ts).
  const startedAt = addressNow()
  const { customPayload } = runtime
  // Only when the form has secret fields: their values, scrubbed from each op's outcome message.
  const secrets = runtime.secretPaths?.length ? secretValuesOf(customPayload, runtime.secretPaths) : undefined

  const fail = (description: string): void => {
    ctx.message.destroy()
    ctx.notification.error({ description, message: t('app.common.actions.error-title') })
    ctx.setLoading(false)
  }

  // `when-failed` keeps its own sentence: a `when` is evaluated by a request that can fail for other reasons.
  // The author's mistake, not the person's: they read that the button is not set up and that nothing changed; the technical sentence goes to the console.
  const failNotSetUp = (technical: string): void => {
    console.error(`[rest action ${action.id}] ${technical}`)
    fail(t('app.common.actions.not-set-up'))
  }
  // A list the person left empty is theirs, not the author's: a plain sentence, and the technical one with the field's name in the console.
  const failNothingChosen = (technical: string): void => {
    console.error(`[rest action ${action.id}] ${technical}`)
    fail(t('app.common.actions.fan-out.nothing-chosen'))
  }

  // `ops` composes N distinct payload templates; `fanOutPath` expands ONE template over
  // an array — combining them has no defined per-op values shape. Config error.
  if (fanOutPath) {
    failNotSetUp(t('app.common.actions.ops.exclusive-fan-out'))

    return
  }
  // The awaited-event redirect is single-resource by design (one uid) — meaningless for a set.
  if (onEventNavigateTo) {
    failNotSetUp(t('app.common.actions.ops.no-event-navigate'))

    return
  }
  if (ops.length === 0) {
    failNotSetUp(t('app.common.actions.ops.empty'))

    return
  }
  // Each entry is a write (resourceRefId) or a wait (await), exactly one of the two: said before anything is read, asked or sent.
  if (ops.some((op) => Number(Boolean(op.resourceRefId)) + Number(Boolean(op.await)) !== 1)) {
    fail(t('app.common.actions.ops.entry-wrong'))

    return
  }

  // An entry with `when` joins the set only where its expression is true for the submitted values (`.json`): one submit
  // can choose between sets of writes. Decided before anything is built or sent; an expression that cannot be
  // evaluated dispatches NOTHING, like any other config error.
  const joins = async (op: (typeof ops)[number], answers: ReadAnswers | undefined): Promise<boolean> =>
    !op.when || (await ctx.resolveJq(op.when, answers === undefined ? { json: customPayload ?? {} } : { json: customPayload ?? {}, read: answers })) === true
  const liveOps: typeof ops = []
  for (const op of ops) {
    try {
      // eslint-disable-next-line no-await-in-loop -- one evaluation per entry, in order
      if (await joins(op, read)) { liveOps.push(op) }
    } catch (error) {
      if (sessionEndedOf(error)) { throw error }
      fail(t('app.common.actions.ops.when-failed', { id: op.resourceRefId }))

      return
    }
  }

  // Resolve + validate EVERY entry's ref BEFORE building anything: a config error anywhere
  // in the list dispatches NOTHING (and spends no jq round-trips on a doomed set).
  const targets: ({ path: string; payloadBase: object; verb: WriteOp['verb'] } | null)[] = []
  for (const op of liveOps) {
    if (op.await) {
      targets.push(null)
      continue
    }
    const ref = op.resourceRefId ? getResourceRef(op.resourceRefId, runtime.resourcesRefs) : undefined
    if (!ref) {
      failNotSetUp(t('app.common.actions.ops.missing-ref', { id: op.resourceRefId }))

      return
    }
    if (!isMutatingVerb(ref.verb)) {
      failNotSetUp(t('app.common.actions.ops.not-mutating', { id: op.resourceRefId, verb: ref.verb }))

      return
    }
    targets.push({ path: ref.path, payloadBase: ref.payload, verb: ref.verb })
  }

  // One WriteOp per entry, and per element of an entry's `fanOutPath` (one write for each, in the array's
  // order): the entry's OWN payload/payloadToOverride (not the action's) build via the existing buildPayload
  // against the SAME submitted values (customPayload), the element standing in for the array field.
  // Built from the answers of `readFirst` (none without it); built again right before the send, with the same `at`, to be compared.
  // `from` on a second build: an entry with a write (or a wait) still to come decides its `when` again, and null says that it no longer joins;
  // the entries that are done stay as they were.
  const buildWriteOps = async (again: ReadAnswers | undefined, at: Date, from?: number): Promise<WriteOp[] | null> => {
    const writeOps: WriteOp[] = []
    for (const [index, op] of liveOps.entries()) {
      const target = targets[index]
      const start = writeOps.length
      if (target === null) {
        // eslint-disable-next-line no-await-in-loop -- one evaluation per entry, in order
        if (from !== undefined && start > from && !(await joins(op, again))) { return null }
        // A wait goes right after the last write made before it. With none before it (an empty fan-out) nothing was sent that could be waited for: it is passed over.
        const lastWrite = writeOps.at(-1)
        if (lastWrite) { writeOps[writeOps.length - 1] = { ...lastWrite, waitAfter: [...(lastWrite.waitAfter ?? []), { before: again, json: customPayload ?? action.payload ?? {}, spec: op.await as AwaitStep['spec'] }] } }
        continue
      }
      const { path: refPath, payloadBase, verb } = target
      const opAction = { ...action, payload: op.payload, payloadToOverride: op.payloadToOverride }
      const field = op.fanOutPath
      // The values an element is read from: what was submitted, or, for an action with no form (a Button), the action's own `payload`.
      const source = customPayload ?? action.payload
      const held: unknown = field ? source?.[field] : undefined
      if (field && !Array.isArray(held)) {
        failNothingChosen(t('app.common.actions.fan-out.empty-field', { field }))

        return null
      }
      // An array with nothing in it is no write (a user with no grants has none to delete), not an error.
      const valueSets: Array<Record<string, unknown> | undefined> = field ? (held as unknown[]).map((element) => ({ ...source, [field]: element })) : [source]
      // The element replaces the array field, so a secret `[field, '*', …]` is, for each write, `[field, …]`.
      const opSecretPaths = (runtime.secretPaths ?? []).map((path) => (field && path[0] === field && path[1] === ANY_ITEM ? [path[0], ...path.slice(2)] : path))
      for (const [position, values] of valueSets.entries()) {
        // eslint-disable-next-line no-await-in-loop -- payloads build sequentially to keep op order deterministic
        const { payload, secretTargets } = await buildPayloadDetailed(opAction, payloadBase, values, ctx.resolveJq, opSecretPaths, { at, ...(field ? { index: position } : {}), read: again })
        const name = writeTargetName(verb, payload?.metadata?.name)
        const namespace = payload?.metadata?.namespace
        const path = (name ?? namespace) ? updateNameNamespace(refPath, name, namespace) : refPath
        // What this op says if it is the one that fails: its own messages, and what its `${…}` read as `.json`.
        const onError = (op.errorMessage || op.errorMessageCases?.length || op.onErrorSetExtras || op.errorDetails)
          ? { errorDetails: op.errorDetails, errorMessage: op.errorMessage, errorMessageCases: op.errorMessageCases, json: templateBodyOf(payload, values, runtime.secretPaths) as Record<string, unknown>, onErrorSetExtras: op.onErrorSetExtras, secretTargets }
          : undefined
        writeOps.push({ maskTargets: secretTargets, path, payload, verb, ...(onError ? { onError } : {}), ...(op.okStatuses?.length ? { okStatuses: op.okStatuses.map(Number) } : {}), ...(secrets ? { secretValues: secrets } : {}) })
      }
      // eslint-disable-next-line no-await-in-loop -- one evaluation per entry, in order
      if (from !== undefined && writeOps.length > Math.max(start, from) && !(await joins(op, again))) { return null }
    }
    return writeOps
  }
  const stampedAt = new Date()
  const writeOps = await buildWriteOps(read, stampedAt)
  if (writeOps === null) { return }

  if (writeOps.length === 0) {
    failNotSetUp(t('app.common.actions.ops.empty'))

    return
  }

  const rebuild = async (again: ReadAnswers, from: number): Promise<unknown[] | null> => {
    // Before the first write an entry that was left out may join now: that is not what the person confirmed.
    for (const op of from === 0 ? ops.filter((entry) => !liveOps.includes(entry)) : []) {
      // eslint-disable-next-line no-await-in-loop -- one evaluation per entry, in order
      if (await joins(op, again)) { return null }
    }
    const built = await buildWriteOps(again, stampedAt, from)

    return built && comparable(built)
  }
  // runRestSet owns the gate, dispatch, set toast, provenance and cache re-invalidation.
  const results = await runRestSet(writeOps, ctx, runtime.origin, { confirmation: action.confirmation, ...fromFormFlag(runtime), reopen: await reopenableOf(action, runtime), stepUpAcr: runtime.stepUpAcr, ...looksOfSet(action.readFirst, read, customPayload ?? {}, ctx, rebuild, comparable(writeOps)), ...(action.successMessage ? { successMessage: { json: omitSecretPaths<Record<string, unknown>>(customPayload ?? {}, runtime.secretPaths ?? []), text: action.successMessage } } : {}) })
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
