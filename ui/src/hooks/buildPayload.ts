/**
 * The request body of a rest action, and the jq input of its success / error / navigate
 * templates — both kept free of a form's SECRET fields on everything sent to snowplow's `/jq`.
 * Lives apart from useHandleActions.ts (which re-exports it) only for the max-lines budget.
 */
import { cloneDeep, merge, set, toPath, unset } from 'lodash'

import type { WidgetAction } from '../types/Widget'
import { pruneEmptyObjects } from '../utils/pruneEmptyObjects'
import { omitSecretPaths, redactSecretValues, stripSecretMaterial, templateSafeResponse, type SecretPath } from '../utils/secretFields'
import { planOverride, referencedSecretFields, runOverridePlan, secretFieldLabel, SecretExpressionError } from '../utils/secretJq'
import type { Payload, RestApiResponse } from '../utils/types'

import { assertTargetsNamed } from './missingValue'

/**
 * `unknown`, not `string`: /jq returns whatever the expression evaluated to. A whole-object result
 * is a feature — a `payloadToOverride` with `name: spec` sets a map, which three charts rely on.
 */
/** In an override's literal value: replaced by the moment the action is fired (an ISO 8601 UTC timestamp). */
export const NOW_TOKEN = '{now}'
/**
 * In an override's literal value: replaced by the same moment as whole unix seconds, for a name the click makes unique
 * (`<incident>-apply-{unix}`). A value a widgetDataTemplate computed with jq's `now` is the moment snowplow resolved the widget,
 * and that answer is stored until an object behind it changes: two clicks would send the same name.
 */
export const UNIX_TOKEN = '{unix}'

type ResolveJq = (expression: string, values: Record<string, unknown>) => Promise<unknown>

/**
 * buildPayload plus the override names whose value was resolved from a SECRET form field —
 * so the caller can keep those out of anything it later hands to `/jq` (success/error templates).
 */
export const buildPayloadDetailed = async (
  action: WidgetAction & { type: 'rest' },
  resourcePayload: object,
  customPayload: Record<string, unknown> | undefined,
  resolveJq: ResolveJq,
  secretPaths: readonly SecretPath[] = [],
  // `read`: the answers of the action's `readFirst` (`.read.<name>`, next to `.json`). `index`: for a fan-out write, the element's place (`.index`). `at`: the moment `{now}` and `{unix}` stand for,
  // so a body built a second time (right before sending) is the same body as the one the person confirmed.
  options: { at?: Date; index?: number; read?: Record<string, unknown> } = {}
): Promise<{ payload: Payload; secretTargets: string[] }> => {
  const { payload, payloadToOverride } = action
  const secretTargets: string[] = []
  // 1. the action payload is the starting object
  let finalPayload = payload ?? {}

  // 2. the action payload and the referenced resource payload are merged
  finalPayload = merge({}, payload, resourcePayload)
  // The OBJECT the action names is the action's to name: a ref's payload fills what the action leaves
  // out, but never replaces the `metadata.name` / `metadata.namespace` the action's own payload carries
  // (a widgetDataTemplate puts the row's there). The request's target follows the body (resolveWriteTarget).
  for (const key of ['name', 'namespace'] as const) {
    const own = (payload as { metadata?: Record<string, unknown> } | undefined)?.metadata?.[key]
    if (typeof own === 'string' && own.length > 0) { set(finalPayload, ['metadata', key], own) }
  }

  // `{now}` and `{unix}` in a literal override value: the moment of THIS dispatch, written here and not when the page was
  // built (a rendered widget is cached, so a time in it would be the same on every click). Both name the SAME instant, so a
  // name and a reference built from them in one send agree. It needs no form, so it is applied whether or not there are submitted values.
  const stampedAt = options.at ?? new Date()
  const stampedIso = stampedAt.toISOString()
  const stampedUnix = String(Math.floor(stampedAt.getTime() / 1000))
  const stamp = (text: string) => text
    .split(NOW_TOKEN)
    .join(stampedIso)
    .split(UNIX_TOKEN)
    .join(stampedUnix)
  const stamped = (payloadToOverride ?? []).map(({ name, value }) => (
    typeof value === 'string' && !value.startsWith('${') && (value.includes(NOW_TOKEN) || value.includes(UNIX_TOKEN)) ? { name, value: stamp(value) } : { name, value }
  ))
  for (const [index, entry] of stamped.entries()) {
    if (entry.value !== payloadToOverride?.[index].value) { set(finalPayload, entry.name, entry.value) }
  }

  // A widget with no form (a Button, a Card) fires with no submitted values: its fixed values and `${…}` expressions
  // are applied all the same, the expressions reading an empty object, as a `service` action does (frontend#1558).
  const values = customPayload ?? {}
  if (payloadToOverride && payloadToOverride.length > 0) {
    // 3. the values defined in payloadToOverride are interpolated. PLANNED FIRST, all of them,
    //    synchronously: an override that would need a secret field on the server throws here,
    //    before any override has been sent to /jq. A form with no secret fields plans every
    //    `${…}` as the same /jq call with the same data as always (see utils/secretJq.ts).
    const plans = stamped.map(({ name, value }) => {
      if (typeof value !== 'string' || !value.startsWith('${')) {
        return null
      }
      const plan = planOverride(name, value, values, secretPaths, { index: options.index, read: options.read })
      // A secret never becomes identity: metadata is the object's name (the /call URL, the toast,
      // the audit record, every list that shows it), its labels and annotations.
      if (plan.mode === 'local' && plan.touchesSecret && toPath(name)[0] === 'metadata') {
        // The whole form names no field, so it is every secret field of the form that would be put there.
        const named = referencedSecretFields(value, secretPaths)
        throw new SecretExpressionError(name, (named.length > 0 ? named : secretPaths).map(secretFieldLabel), 'would put into the object\'s metadata')
      }
      return { expression: value, plan }
    })

    const overridePromises = stamped.map(async ({ name, value }, index) => {
      const planned = plans[index]
      if (!planned) {
        return { name, resolvedValue: value }
      }
      if (planned.plan.mode === 'local' && planned.plan.touchesSecret) {
        secretTargets.push(name)
      }
      return { name, resolvedValue: await runOverridePlan(planned.expression, planned.plan, resolveJq) }
    })

    const resolvedOverrides = await Promise.all(overridePromises)

    // 4. the interpolated values replace the original values
    for (const { name, resolvedValue } of resolvedOverrides) {
      set(finalPayload, name, resolvedValue)
    }
    assertTargetsNamed(resolvedOverrides.filter((_, index) => plans[index]).map(({ name }) => name), finalPayload)
  }

  // 5. Drop empty-plain-object (`{}`) leaves. The schema-driven Form seeds `{}` for every
  //    unfilled nested-object branch — for a k8s UNION field (probe handlers exec|httpGet|
  //    tcpSocket|grpc are oneOf) that emits the unpopulated branches as `{}` next to the
  //    populated one, which k8s rejects ("may not specify more than 1 handler type"). Pruning
  //    keeps only the populated branch. Runs LAST so a payloadToOverride that set an object
  //    value is still respected. See pruneEmptyObjects for the safety rationale.
  return { payload: pruneEmptyObjects(finalPayload), secretTargets }
}

/**
 * The request body for a rest action: action payload < resource-ref payload < payloadToOverride.
 * `secretPaths` are the submitting form's secret fields (see utils/secretFields.ts); they never
 * reach `/jq`. Absent/empty = the previous behaviour exactly.
 */
export const buildPayload = async (
  action: WidgetAction & { type: 'rest' },
  resourcePayload: object,
  customPayload: Record<string, unknown> | undefined,
  resolveJq: ResolveJq,
  secretPaths: readonly SecretPath[] = []
): Promise<Payload> =>
  (await buildPayloadDetailed(action, resourcePayload, customPayload, resolveJq, secretPaths)).payload

/**
 * What a success / error / navigate template reads as `.json`: the form's submitted values (secret
 * fields left out) with the built request body over them, the body winning. A write's body is what it
 * has always been (the values only add the keys the body does not set); a READ builds no body at all,
 * so without the values `.json.<field>` is empty for the one request that has nothing else to say
 * about what the person typed. The same input in every path that evaluates a template.
 */
export const templateBodyOf = (
  payload: Payload,
  customPayload: Record<string, unknown> | undefined,
  secretPaths: readonly SecretPath[] = [],
): Payload => {
  if (!customPayload) { return payload }
  // No body at all (undefined or null) is an empty one: the values still stand.
  if (payload === undefined || payload === null) { return omitSecretPaths(customPayload, secretPaths) }
  if (typeof payload !== 'object' || Array.isArray(payload)) { return payload }
  return { ...omitSecretPaths(customPayload, secretPaths), ...payload }
}

/**
 * The jq input for a success / error / navigate template, with no secret in it: the request body
 * without the values resolved from secret fields, and neither body carrying a Secret's
 * `data`/`stringData`. Those templates name what was written; they never need its credentials.
 *
 * `secrets` — the form's secret VALUES (secretValuesOf) — is present only when the submitting form
 * has secret fields. Then the RESPONSE is cut down to what names the object and says how it went
 * (templateSafeResponse: never `spec`, never a Status `message`/`details`, which echo values), and
 * any secret value still anywhere in either body is masked.
 */
export const templateJqInput = (
  payload: Payload,
  secretTargets: readonly string[],
  response: RestApiResponse | null,
  extra: Record<string, unknown> = {},
  secrets?: readonly string[],
): Record<string, unknown> => {
  const json = cloneDeep(payload)
  for (const target of secretTargets) {
    unset(json, target)
  }
  if (secrets === undefined) {
    return { ...extra, json: stripSecretMaterial(json), response: stripSecretMaterial(response) }
  }
  return {
    ...redactSecretValues(extra, secrets),
    json: redactSecretValues(stripSecretMaterial(json), secrets),
    response: templateSafeResponse(response, secretTargets, secrets),
  }
}
