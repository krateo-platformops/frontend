import { cloneDeep, get, set, toPath } from 'lodash'

import { t } from '../i18n'
import type { WidgetAction } from '../types/Widget'
import { maskSecretPaths, type SecretPath } from '../utils/secretFields'
import { evaluateLocalExpression, parseLocalExpression } from '../utils/secretJq'

import { readObject } from './actionConflict'
import type { ActionFailure } from './actionFailure'
import { type ChangedWrite, conflictsWith, diffWrite, type FieldChange, type PatchOp } from './changedWrite'
import { withoutContentType } from './writeContentType'

/**
 * A Form that EDITS an object saves only what the person changed (changedWrite.ts). This is what the dispatcher needs
 * of that: whether an action is such a save, the patch it sends, and what to tell the person when it was refused
 * because somebody else changed one of the fields they changed.
 *
 * An action is such a save when it is a PATCH whose body is the whole form (`payloadToOverride: [{ name: spec, value:
 * '${ .json }' }]`, `| del(…)` allowed) and, besides, only sets the object's own `metadata`. No new field on the
 * widget: the shape is the signal. Everything else (a create, a per-field override, a literal) is sent as it always was.
 */
export const JSON_PATCH = 'application/json-patch+json'

/** What the Form hands the dispatcher for a save: what it was opened with, how to name a field, and how to start again from the object as it is now. */
export interface ChangedRuntime {
  /** the values the form was opened with, as the object held them: the base every `test` is taken from */
  opened: Record<string, unknown>
  /** the name of the field at this path of the form's values (`['replicas']`), in the words of the form */
  labelOf: (formPath: readonly string[]) => string
  /** the object as it is now: the form's next save is tested against it, what was typed stays */
  rebase: (current: unknown, at: readonly string[]) => void
  /** whether a field at this path of the form's values is one the form shows and holds no more: its absence is a removal (never for a field the form does not show) */
  removable?: (formPath: readonly string[]) => boolean
  /** whether `value` at this path of the form's values is the schema's own default for it */
  isDefault?: (formPath: readonly string[], value: unknown) => boolean
}

export type ChangedPlan =
  | { kind: 'nothing' }
  | { kind: 'send'; at: string[]; changes: FieldChange[]; ops: PatchOp[]; shown: Record<string, unknown> }

type Entry = { name: string; value: unknown }

const wholeForm = (entry: Entry) => {
  if (typeof entry.value !== 'string') { return null }
  const parsed = parseLocalExpression(entry.value)
  return parsed?.kind === 'path' && parsed.path.length === 0 ? parsed : null
}

/** The save the dispatcher should send as a patch, `nothing` when no field differs, or undefined when this action is not such a save. */
export const planChangedWrite = (
  action: WidgetAction & { type: 'rest' },
  verb: string,
  changed: ChangedRuntime | undefined,
  values: Record<string, unknown> | undefined,
  secretPaths: readonly SecretPath[],
): ChangedPlan | undefined => {
  if (verb !== 'PATCH' || !changed || !values) { return undefined }
  const entries = (action.payloadToOverride ?? []) as Entry[]
  const whole = entries.filter((entry) => wholeForm(entry))
  if (whole.length !== 1 || entries.some((entry) => entry !== whole[0] && toPath(entry.name)[0] !== 'metadata')) { return undefined }
  const parsed = wholeForm(whole[0])!
  const at = toPath(whole[0].name)
  const result: ChangedWrite = diffWrite(evaluateLocalExpression(parsed, changed.opened), evaluateLocalExpression(parsed, values), at, secretPaths, changed.removable ? (path) => changed.removable!(path) : undefined, changed.isDefault ? (path, value) => changed.isDefault!(path, value) : undefined)
  if (result.ops.length === 0) { return { kind: 'nothing' } }
  // What the confirmation lists: the changed values only, a secret as the mask.
  const shown = cloneDeep(result.changed)
  set(shown, at, maskSecretPaths(get(shown, at), secretPaths))
  // a removed field is shown as a word, not as a value somebody typed
  for (const change of result.changes.filter((each) => each.removed)) {
    set(shown, change.at, `(${t('app.common.action-confirmation.removed')})`)
  }
  return { at, changes: result.changes, kind: 'send', ops: result.ops, shown }
}

/** The save found nothing to send: the person is told so, in the form, and nothing is requested. */
export const nothingToSave = (): ActionFailure => ({ kind: 'nothing', message: 'no field differs from what is saved' })

const MAX_FIELDS = 3
/** A value short enough to say in a sentence: text, a number or a boolean; never a list, an object or a long text. */
const sayable = (value: unknown): string | undefined => {
  if (typeof value === 'number' || typeof value === 'boolean') { return String(value) }
  return typeof value === 'string' && value !== '' && value.length <= 40 && !value.includes('\n') ? value : undefined
}

/**
 * The refusal of a patch, when it is somebody else's change: the object is read again, and the fields the person changed
 * are the ones compared (a field they did not change never is). Undefined when none of them differs, so the refusal is
 * whatever it was. A secret is never tested and so never named with a value.
 */
export const changedElsewhere = (
  changes: readonly FieldChange[],
  current: unknown,
  labelOf: ChangedRuntime['labelOf'],
): ActionFailure | undefined => {
  const differing = conflictsWith(changes, current)
  if (differing.length === 0) { return undefined }
  const fields = differing.slice(0, MAX_FIELDS).map((change) => ({ field: labelOf(change.form), value: differing.length === 1 ? sayable(get(current, change.at)) : undefined }))
  return { fields, kind: 'changed-elsewhere', message: `changed elsewhere: ${fields.map((each) => each.field).join(', ')}`, more: Math.max(0, differing.length - MAX_FIELDS) }
}

export type SentPlan = Extract<ChangedPlan, { kind: 'send' }>

/**
 * The start of such a save: the plan, and whether the dispatcher stops here because no field differs (the person is told in the form,
 * nothing is requested, nothing is confirmed).
 */
export const startChangedWrite = (
  action: WidgetAction & { type: 'rest' },
  verb: string,
  runtime: { changed?: ChangedRuntime; customPayload?: Record<string, unknown>; onFailed?: (failure: ActionFailure) => boolean },
  secretPaths: readonly SecretPath[],
  ctx: { message: { destroy: () => void }; setLoading: (loading: boolean) => void },
): { sent: SentPlan | undefined; stop: boolean } => {
  const plan = planChangedWrite(action, verb, runtime.changed, runtime.customPayload, secretPaths)
  if (plan?.kind !== 'nothing') { return { sent: plan, stop: false } }
  ctx.message.destroy()
  ctx.setLoading(false)
  return { sent: undefined, stop: runtime.onFailed?.(nothingToSave()) === true }
}

/** What the confirmation shows for such a save: the changed values only (a secret as the mask), as a merge patch of the object. Nothing for any other write. */
export const shownAsChanged = (sent: SentPlan | undefined, payload: unknown) => {
  const metadata = (payload as { metadata?: object } | undefined)?.metadata
  return sent ? { maskTargets: [], mergePatch: true, payload: { ...(metadata ? { metadata } : {}), ...sent.shown } } : {}
}

/** The action's headers for such a save: whatever type it declared is replaced by the JSON patch type, once. */
export const asJsonPatch = (headers: Record<string, string>): Record<string, string> => ({ ...withoutContentType(headers), 'Content-Type': JSON_PATCH })

/**
 * A patch refused as invalid is somebody else's change when a field the person changed is no longer what the form opened with: the object is
 * read again, the form is told, and starts again from it. True when the form took the refusal over.
 */
export const refusedAsChanged = async (
  sent: SentPlan,
  runtime: { changed?: ChangedRuntime; onFailed?: (failure: ActionFailure) => boolean },
  ctx: { message: { destroy: () => void } },
  read: { token: string; url: string },
): Promise<boolean> => {
  if (!runtime.changed) { return false }
  const current = await readObject(read.url, read.token).catch(() => null)
  const failure = current ? changedElsewhere(sent.changes, current, runtime.changed.labelOf) : undefined
  if (!failure) { return false }
  runtime.changed.rebase(current, sent.at)
  ctx.message.destroy()
  return runtime.onFailed?.(failure) === true
}
