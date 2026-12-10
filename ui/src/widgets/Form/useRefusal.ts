import type { FormInstance } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useEffect, useState } from 'react'

import type { RefusalCause } from '../../hooks/refusalCauses'

import type { ServerFieldError } from './applyFieldErrors'
import type { FieldPath } from './fieldDependencies'
import { interpret, type Refusal, withoutEdited } from './refusal'

/**
 * A save the apiserver refused with field causes, as the Form shows it: what it came to (the Alert),
 * which of its fields still stand (an edit takes one out, and its section's dot with it), and the
 * field to take focus. `onRefused` is what the dispatcher calls (ActionRuntime.onRefused): no causes
 * and it answers false, so today's error notification stands.
 *
 * `showFailed` is the Form's failed-fields channel (failedFields.ts): handing it paths shows the
 * section holding the first and opens any "Advanced" panel holding one.
 */
export const useRefusal = ({ applyErrors, busy, form, hide, onMarked, schema, showFailed }: {
  /** puts server field errors on the form and counts them (useFieldAttention.applyErrors) */
  applyErrors: (errors: readonly ServerFieldError[]) => void
  /** the form is swapped for a spinner (an action is running), or hidden behind the Review step */
  busy: boolean
  form: FormInstance
  hide: string[] | undefined
  /** the fields a refusal marked, in the order they are shown: the form counts and walks them */
  onMarked?: (paths: FieldPath[]) => void
  schema: JSONSchema4 | undefined
  showFailed: (paths: FieldPath[] | null) => void
}) => {
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [standing, setStanding] = useState<FieldPath[]>([])
  const [focusAt, setFocusAt] = useState<{ path: FieldPath } | null>(null)

  const clear = () => {
    setRefusal(null)
    setStanding([])
    setFocusAt(null)
  }

  const onRefused = (causes: RefusalCause[], message?: string): boolean => {
    if (!causes.length) { return false }
    const found = interpret(causes, schema, hide, form.getFieldsValue(true), message)
    const paths = found.fields.map(({ path }) => path)
    setRefusal(found)
    setStanding(paths)
    showFailed(paths.length ? paths : null)
    onMarked?.(paths)
    setFocusAt(paths.length ? { path: paths[0] } : null)
    return true
  }

  // The fields are not mounted while the form is a spinner, so their messages are put on them once
  // they are back; the one that takes focus waits a frame for its section to be shown.
  useEffect(() => {
    if (!refusal || busy) { return }
    applyErrors(refusal.fields)
  }, [refusal, busy, applyErrors])
  useEffect(() => {
    if (!focusAt || busy) { return }
    const frame = requestAnimationFrame(() => {
      form.scrollToField(focusAt.path, { block: 'center' })
      form.focusField(focusAt.path)
    })
    return () => { cancelAnimationFrame(frame) }
  }, [focusAt, busy, form])

  return {
    clear,
    /** an edit clears that field's refusal */
    edited: (changed: unknown) => { setStanding((current) => (current.length ? withoutEdited(current, changed) : current)) },
    jump: (path: FieldPath) => { showFailed([path]); setFocusAt({ path }) },
    onRefused,
    refusal,
    standing,
  }
}
