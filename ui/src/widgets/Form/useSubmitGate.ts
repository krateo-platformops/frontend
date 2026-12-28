import { Form as AntdForm } from 'antd'
import type { FormInstance } from 'antd'
import { useEffect, useMemo, useState } from 'react'

import { useServiceUnavailable } from '../../components/RowActions/serviceAvailability'
import type { WidgetAction, WidgetActions } from '../../types/Widget'

import { usePostReadinessState } from './postReadiness'
import { confirmationFor, isTypedConfirmation, type TypedConfirmation, typedBlocked } from './typedConfirmation'

interface SubmitGate {
  blockedByTyping: boolean
  /** the typed confirmation that applies now (its `when` holds), if any */
  confirmation: TypedConfirmation | undefined
  /** the gate for "Review →" on a reviewBeforeSubmit form: `submitBlocked` without `submitDisabled` */
  reviewBlocked: boolean
  setTyped: (text: string) => void
  submitBlocked: boolean
  submitDanger: boolean
  /** why the submit is disabled when it goes through a `service` action that cannot be used here; undefined otherwise */
  submitDisabledReason: string | undefined
  /** the data, the pristine form or the typed confirmation hold the submit: the form's own submit stops there, silently */
  submitHeld: boolean
  /** asks the public source again, when the reason is that it did not answer; undefined otherwise */
  submitRetry: (() => void) | undefined
  typed: string
}

interface Gate {
  /** what a public form needs to say, before it is filled in, that it cannot be sent (usePostReadiness): its `submitPost` path, whether its service has to answer, and the source it reads */
  postCheck?: { needsSource: boolean | undefined; path: string | undefined; sourcePath: string | undefined } | undefined
  actions?: WidgetActions | undefined
  submitActionId?: string | undefined
  effectiveInitialValues: Record<string, unknown>
  /** `buttonConfig.primary.danger`: the submit is destructive whatever else is set */
  primaryDanger?: boolean | undefined
  submitDisabledByData: boolean | undefined
  submitDisabledWhenPristine: boolean | undefined
  typedConfirmation: TypedConfirmation | undefined
}

/**
 * Whether the primary (submit) button is disabled, and why it is styled as danger.
 *
 * The form's live values (re-rendering on any field change) gate the button when
 * `submitDisabledWhenPristine` is set: disabled until at least one field differs from its initial
 * value, so e.g. a version picker still on the installed version can't submit a no-op update.
 * `[]` watches the whole store. The store is partial before fields settle, so DIRTY is defined as
 * "some field has a DEFINED value that differs from its initial": an absent/undefined value is
 * treated as unchanged (still pristine), which keeps the button disabled until a real change.
 *
 * `typedConfirmation` (while its `when` holds, and not while `submitDisabledByData` blocks the submit) keeps it disabled until what is typed in its own input (`typed`, state held
 * here, never a form value) is exactly the text, and makes the button danger-styled
 * (`submitDanger`). `blockedByTyping` lets the submit handler refuse too, so Enter in a field
 * cannot get past the disabled button.
 *
 * `reviewBlocked` is the gate for "Review →" on a reviewBeforeSubmit form: the same, minus
 * `submitDisabled`, which only blocks the button that writes (the Review's).
 */
export const useSubmitGate = (form: FormInstance, { actions, effectiveInitialValues, postCheck, primaryDanger, submitActionId, submitDisabledByData, submitDisabledWhenPristine, typedConfirmation }: Gate): SubmitGate => {
  // A submit through a `service` action the installation does not list (or on a public page) cannot be used: disabled, with the reason.
  const unavailable = useServiceUnavailable()((Object.values(actions ?? {}).flat() as WidgetAction[]).find(({ id }) => id === submitActionId))
  const [typed, setTyped] = useState('')
  const { reason: postUnavailable, retry: submitRetry } = usePostReadinessState({ needsSource: postCheck?.needsSource, paths: postCheck?.path ? [postCheck.path] : [], sourcePath: postCheck?.sourcePath })
  const watchedValues = AntdForm.useWatch([], form) as Record<string, unknown> | undefined
  const submitPristine = useMemo<boolean>(() => {
    if (!submitDisabledWhenPristine) { return false }
    const dirty = !!watchedValues && Object.keys(effectiveInitialValues).some((key) => {
      const current = watchedValues[key]
      return current !== undefined && JSON.stringify(current) !== JSON.stringify(effectiveInitialValues[key])
    })
    return !dirty
  }, [submitDisabledWhenPristine, watchedValues, effectiveInitialValues])
  // A confirmation with a `when` asks only while the field it names holds the value it names.
  const applicable = confirmationFor(typedConfirmation, watchedValues)
  const blockedByTyping = typedBlocked(applicable, typed)
  // While the data blocks the submit nothing the person types can unblock it, so the confirmation is not asked
  // (the button keeps its danger look); when the submit is allowed again it is asked afresh, with nothing typed.
  // `submitDisabledWhenPristine` is different: editing unblocks it, so the confirmation stays.
  const blockedByData = submitDisabledByData === true
  const confirmation = blockedByData ? undefined : applicable
  useEffect(() => {
    if (blockedByData) { setTyped('') }
  }, [blockedByData])
  // With reviewBeforeSubmit the edit step's primary only opens the Review, which writes nothing:
  // `submitDisabled` from the data blocks the Review's own button, not the way to it, so the person
  // can still check what they entered. Pristine and the confirmation being asked block both.
  const reviewBlocked = submitPristine || typedBlocked(confirmation, typed)
  return {
    blockedByTyping,
    confirmation,
    reviewBlocked,
    setTyped,
    submitBlocked: submitPristine || blockedByData || blockedByTyping || unavailable !== undefined || postUnavailable !== undefined,
    submitDanger: primaryDanger === true || isTypedConfirmation(applicable),
    submitDisabledReason: unavailable ?? postUnavailable,
    // What holds the submit with nothing to say when it is forced anyway (a path or a service the page cannot use is refused in words by the submit itself).
    submitHeld: submitPristine || submitDisabledByData === true || blockedByTyping,
    submitRetry: unavailable === undefined ? submitRetry : undefined,
    typed,
  }
}
