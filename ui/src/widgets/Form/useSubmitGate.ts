import { Form as AntdForm } from 'antd'
import type { FormInstance } from 'antd'
import { useMemo, useState } from 'react'

import { isTypedConfirmation, type TypedConfirmation, typedBlocked } from './typedConfirmation'

interface Gate {
  effectiveInitialValues: Record<string, unknown>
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
 * `typedConfirmation` keeps it disabled until what is typed in its own input (`typed`, state held
 * here, never a form value) is exactly the text, and makes the button danger-styled
 * (`submitDanger`). `blockedByTyping` lets the submit handler refuse too, so Enter in a field
 * cannot get past the disabled button.
 *
 * `reviewBlocked` is the gate for "Review →" on a reviewBeforeSubmit form: the same, minus
 * `submitDisabled`, which only blocks the button that writes (the Review's).
 */
export const useSubmitGate = (form: FormInstance, { effectiveInitialValues, submitDisabledByData, submitDisabledWhenPristine, typedConfirmation }: Gate): { blockedByTyping: boolean; reviewBlocked: boolean; setTyped: (text: string) => void; submitBlocked: boolean; submitDanger: boolean; typed: string } => {
  const [typed, setTyped] = useState('')
  const watchedValues = AntdForm.useWatch([], form) as Record<string, unknown> | undefined
  const submitPristine = useMemo<boolean>(() => {
    if (!submitDisabledWhenPristine) { return false }
    const dirty = !!watchedValues && Object.keys(effectiveInitialValues).some((key) => {
      const current = watchedValues[key]
      return current !== undefined && JSON.stringify(current) !== JSON.stringify(effectiveInitialValues[key])
    })
    return !dirty
  }, [submitDisabledWhenPristine, watchedValues, effectiveInitialValues])
  const blockedByTyping = typedBlocked(typedConfirmation, typed)
  // With reviewBeforeSubmit the edit step's primary only opens the Review, which writes nothing:
  // `submitDisabled` from the data blocks the Review's own button, not the way to it, so the person
  // can still check what they entered (reviewBlocked). Pristine and typing gates block both.
  const reviewBlocked = submitPristine || blockedByTyping
  return { blockedByTyping, reviewBlocked, setTyped, submitBlocked: reviewBlocked || submitDisabledByData === true, submitDanger: isTypedConfirmation(typedConfirmation), typed }
}
