import type { FormInstance } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { applyServerFieldErrors, type ServerFieldError } from './applyFieldErrors'
import { type AttentionField, attentionFields, nextField, pathKey } from './fieldAttention'
import type { FieldPath } from './fieldDependencies'
import { fieldDomId } from './fieldDomId'
import type { FieldLabelRegistry } from './fieldLabels'
import { revealFailedField } from './scrollFailedField'

/** How many frames "Go to next" waits for a field's section to be shown. */
const MAX_FRAMES = 10

/** The fields of the form holding an error on the store, in page order. */
const erroring = (form: FormInstance): FieldPath[] => form.getFieldsError().filter(({ errors }) => errors.length > 0).map(({ name }) => name)

/**
 * Every field of the form that holds an error (one the browser found, or one the cluster refused:
 * both are on the antd store as the field's error), in the order they are on the page, and the way
 * to walk them: `goToNext` shows the section and any "Advanced" panel holding the next one, scrolls
 * to it and focuses it.
 *
 * `showFailed` is the Form's failed-fields channel (failedFields.ts). The list is read from the
 * store on every field change (`sync`), and is set outright when a submit failed (`failed`) or a
 * refusal was marked (`sync` after `setFields`), because `setFields` raises no change of its own.
 */
export const useFieldAttention = ({ fieldLabels, fieldLabelsVersion, form, formId, schema, showFailed }: {
  /** The labels the form's input widgets drew: what a form without a schema names its fields by. */
  fieldLabels?: FieldLabelRegistry
  /** Bumped when a label arrives or changes (useFieldLabelRegistry). */
  fieldLabelsVersion?: number
  form: FormInstance
  formId: string
  schema: JSONSchema4 | undefined
  showFailed: (paths: FieldPath[] | null) => void
}) => {
  const [paths, setPaths] = useState<FieldPath[]>([])
  const visited = useRef<{ index: number; key: string } | null>(null)
  const [target, setTarget] = useState<{ path: FieldPath } | null>(null)

  const set = (next: FieldPath[]) => {
    setPaths((current) => (current.length === next.length && current.every((path, at) => pathKey(path) === pathKey(next[at])) ? current : next))
  }
  // Server errors go on the form through this, which counts them in the same step (applyFieldErrors.ts).
  const applyErrors = useCallback((errors: readonly ServerFieldError[]) => {
    applyServerFieldErrors(form, errors, () => { setPaths(erroring(form)) })
  }, [form])
  const fields = useMemo<AttentionField[]>(
    () => attentionFields(paths, schema, fieldLabels),
    // fieldLabelsVersion: the registry is mutable; the counter says a label arrived
    [paths, schema, fieldLabels, fieldLabelsVersion],
  )

  useEffect(() => {
    if (!target) { return }
    // Its section is shown, and its Advanced panel opened, a render or two after the click: wait
    // (a few frames at most) until the field is on screen before scrolling to it and focusing it.
    let frame = 0
    let tries = 0
    const reveal = () => {
      const shown = (document.getElementById(fieldDomId(formId, target.path))?.getClientRects().length ?? 0) > 0
      if (!shown && tries < MAX_FRAMES) {
        tries += 1
        frame = requestAnimationFrame(reveal)
        return
      }
      revealFailedField(form, target.path, formId)
    }
    frame = requestAnimationFrame(reveal)
    return () => { cancelAnimationFrame(frame) }
  }, [target, form])

  return {
    /** every failing field is one the cluster refused (`standing`): the bar says so, rather than "need attention" */
    allRefused: (standing: readonly FieldPath[]) => paths.length > 0 && paths.every((path) => standing.some((each) => pathKey(each) === pathKey(path))),
    /** put a server's field errors on the form and count them: the only way they are set */
    applyErrors,
    /** a submit failed validation on these fields: the first is where the person starts */
    failed: (names: FieldPath[]) => {
      set(names)
      visited.current = names.length ? { index: 0, key: pathKey(names[0]) } : null
    },
    /** the fields holding an error, in page order */
    fields,
    goToNext: () => {
      const at = nextField(fields.map(({ path }) => pathKey(path)), visited.current)
      if (at === null) { return }
      const { path } = fields[at]
      visited.current = { index: at, key: pathKey(path) }
      showFailed([path])
      setTarget({ path })
    },
    paths,
    /** re-read the errors on the store */
    sync: () => {
      set(erroring(form))
    },
  }
}
