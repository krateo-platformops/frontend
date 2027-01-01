import { t } from '../../i18n'
import { listedLanguage, type PickState } from '../../utils/sourcePick'

import { resolveResult, type ResultSpec } from './FormResult'
import { firstMatch, interpolate, type PostOutcome, type PostWhen, valueAt } from './postOutcome'

/**
 * A Form that submits by POSTing JSON to an allow-listed same-origin path (`submitPost`) instead of
 * a snowplow /call write, and maps each response to what the person sees:
 *
 * - `result`: an antd Result replaces the form (FormResult.tsx);
 * - `fieldErrors`: errors on the fields a response names (`names`, and/or the strings of the body's
 *   `namesFrom` array). A field's message is `ruleMessages[body[ruleFrom]]`, else
 *   `fieldMessages[name]`, else `message`, else "Check this field.". Names the form does not have
 *   are ignored; if none is left, `message` shows as an error Alert instead;
 * - `alert`: an inline antd Alert directly above the action bar, never a toast. With a positive
 *   integer Retry-After, `retryAfterDescription` replaces `description`, once, with no countdown.
 *
 * Responses are matched as postOutcome.ts says (first in the CR's order wins); no answer at all
 * (a network error, the client timeout) is `otherwise`, and with no `otherwise` an error Alert.
 */
export interface SubmitAlertSpec {
  type: 'warning' | 'error' | 'info'
  title: string
  description?: string
  retryAfterDescription?: string
}

export interface SubmitFieldErrorsSpec {
  names?: string[]
  namesFrom?: string
  ruleFrom?: string
  ruleMessages?: Record<string, string>
  fieldMessages?: Record<string, string>
  message?: string
}

/** `changedSource`: the answer says what the form showed has changed (see the schema). */
export interface ChangedSourceSpec {
  alert?: SubmitAlertSpec
  fieldMap?: Record<string, string>
  fieldMessage?: string
  namesFrom: string
}

/** `submitPost.bodyFromPicks`: a body key whose value is a field of the entry a pick chose. */
export interface BodyFromPick {
  field: string
  key: string
  onlyWhenChecked?: string
  pick: string
}

/** `submitPost.bodyViewerLanguage`: the language the page is shown in, under `key`, when the source lists it at `whenListedIn`. */
export interface BodyViewerLanguage {
  key: string
  whenListedIn: string
}

export interface SubmitResponseSpec {
  changedSource?: ChangedSourceSpec
  when?: PostWhen
  result?: ResultSpec
  fieldErrors?: SubmitFieldErrorsSpec
  alert?: SubmitAlertSpec
}

/**
 * `requiresExtras`: the page's fragment extras a form cannot work without (a confirmation link's
 * `s` and `t`). When any named key is absent or empty, `result` replaces the form: no field check
 * fires and no request is sent. It is shown as written, with no response to interpolate.
 */
export interface RequiresExtrasSpec {
  keys: string[]
  result: ResultSpec
}

export interface SubmitPostSpec {
  path: string
  bodyExtras?: Record<string, string>
  bodyFromPicks?: BodyFromPick[]
  bodyViewerLanguage?: BodyViewerLanguage
  requiresExtras?: RequiresExtrasSpec
  timeoutMs?: number
  responses?: SubmitResponseSpec[]
  otherwise?: Omit<SubmitResponseSpec, 'when'>
}

export interface ShownAlert {
  type: 'warning' | 'error' | 'info'
  title: string
  description?: string
}

export type SubmitEffect =
  | { kind: 'result'; result: ResultSpec }
  | { kind: 'fieldErrors'; errors: Array<{ name: string; message: string }>; fallback: ShownAlert }
  | { kind: 'alert'; alert: ShownAlert }
  | { kind: 'none' }

/** The `requiresExtras` result when a required key is missing from the page's extras (absent or empty), else undefined. */
export const resultForMissingExtras = (spec: SubmitPostSpec | undefined, extras: Readonly<Record<string, string>>): ResultSpec | undefined => {
  const required = spec?.requiresExtras
  if (!required?.result) { return undefined }
  const missing = (required.keys ?? []).some((key) => typeof extras[key] !== 'string' || extras[key] === '')
  return missing ? required.result : undefined
}

/** Read when needed, not at import: the locale can change after this module loads. */
export const defaultSubmitAlert = (): ShownAlert => ({ description: t('app.widgets.form.submit-failed-description'), title: t('app.widgets.form.submit-failed-title'), type: 'error' })

/** What the person is told when the CR's path is refused, or the page has no allow-listed post. */
export const notConfiguredAlert = (): ShownAlert => ({ description: t('app.widgets.form.not-configured-description'), title: t('app.widgets.form.not-configured-title'), type: 'error' })

const defaultFieldMessage = (): string => t('app.widgets.form.field-message-default')

/**
 * Why a Form's way to submit is unusable, or undefined when it has exactly one: `submitPost`, or
 * `actions` with `submitActionId`. The CRD requires neither (a `submitPost` form has no actions),
 * so the rule lives here and the widget says what is wrong instead of rendering a dead button.
 */
export const submitModeProblem = (widgetData: { actions?: unknown; submitActionId?: unknown; submitPost?: unknown }): string | undefined => {
  const posts = widgetData.submitPost !== undefined && widgetData.submitPost !== null
  const hasActions = widgetData.actions !== undefined && widgetData.actions !== null
  const hasActionId = widgetData.submitActionId !== undefined && widgetData.submitActionId !== null
  if (posts && (hasActions || hasActionId)) {
    return t('app.widgets.form.mode-both')
  }
  if (posts) { return undefined }
  if (hasActions && hasActionId) { return undefined }
  if (hasActions) { return t('app.widgets.form.mode-no-id') }
  if (hasActionId) { return t('app.widgets.form.mode-no-actions') }
  return t('app.widgets.form.mode-none')
}

const ALERT_TYPES = new Set(['warning', 'error', 'info'])

/** What one response means for the form, before the form checks which named fields it has. */
export const mapSubmitOutcome = (spec: SubmitPostSpec, outcome: PostOutcome): SubmitEffect => {
  if (outcome.kind === 'aborted') { return { kind: 'none' } }
  if (outcome.kind === 'refused') {
    console.error(`The form cannot be submitted: ${outcome.reason}`)
    return { alert: notConfiguredAlert(), kind: 'alert' }
  }
  const entry = firstMatch(spec.responses, outcome) ?? spec.otherwise
  const answered = outcome.kind === 'answer' ? outcome : undefined
  const vars = { body: answered?.body, retryAfter: answered?.retryAfter }
  if (entry?.result) { return { kind: 'result', result: resolveResult(entry.result, vars) } }
  if (entry?.fieldErrors) {
    const spec = entry.fieldErrors
    const fromBody = spec.namesFrom ? valueAt(answered?.body, spec.namesFrom) : undefined
    const names = [...(spec.names ?? []), ...(Array.isArray(fromBody) ? fromBody.filter((name): name is string => typeof name === 'string') : [])]
    const rule = spec.ruleFrom ? valueAt(answered?.body, spec.ruleFrom) : undefined
    const ruleMessage = typeof rule === 'string' ? spec.ruleMessages?.[rule] : undefined
    const errors = [...new Set(names)].map((name) => ({
      message: interpolate(ruleMessage ?? spec.fieldMessages?.[name] ?? spec.message ?? defaultFieldMessage(), vars),
      name,
    }))
    return { errors, fallback: { title: interpolate(spec.message ?? defaultFieldMessage(), vars), type: 'error' }, kind: 'fieldErrors' }
  }
  if (entry?.alert) {
    const { alert } = entry
    const useRetryAfter = answered?.retryAfter !== undefined && !!alert.retryAfterDescription
    const description = useRetryAfter ? alert.retryAfterDescription : alert.description
    return {
      alert: {
        description: description === undefined ? undefined : interpolate(description, vars),
        title: interpolate(alert.title, vars),
        type: ALERT_TYPES.has(alert.type) ? alert.type : 'error',
      },
      kind: 'alert',
    }
  }
  return { alert: defaultSubmitAlert(), kind: 'alert' }
}

/**
 * The body keys `bodyFromPicks` names: each is a field of the entry its pick chose, so what is sent is exactly what was drawn.
 * A key is left out while its pick has no entry, and while the checkbox `onlyWhenChecked` names is not ticked.
 */
export const bodyFromPicks = (specs: readonly BodyFromPick[] | undefined, picks: Readonly<Record<string, PickState>>, values: Readonly<Record<string, unknown>>): Record<string, string | number | boolean> => {
  const body: Record<string, string | number | boolean> = {}
  for (const { field, key, onlyWhenChecked, pick } of specs ?? []) {
    if (onlyWhenChecked && values[onlyWhenChecked] !== true) { continue }
    const chosen = picks[pick]
    if (chosen?.state !== 'picked') { continue }
    const value = chosen.entry[field]
    if (value !== undefined) { body[key] = value }
  }
  return body
}

/** The body key `bodyViewerLanguage` names, in the source's own spelling; nothing when the source is not known or does not list the language. */
export const bodyViewerLanguage = (spec: BodyViewerLanguage | undefined, source: unknown, viewerLanguage: string): Record<string, string> => {
  const tag = spec ? listedLanguage(valueAt(source, spec.whenListedIn), viewerLanguage) : undefined
  return spec && tag !== undefined ? { [spec.key]: tag } : {}
}

/** The names a `changedSource` answer lists, as the form's own field names (`fieldMap`, else as written), each once. */
export const changedFieldNames = (spec: ChangedSourceSpec, body: unknown): string[] => {
  const listed = valueAt(body, spec.namesFrom)
  if (!Array.isArray(listed)) { return [] }
  const names = listed.filter((name): name is string => typeof name === 'string').map((name) => spec.fieldMap?.[name] ?? name)
  return [...new Set(names)]
}
