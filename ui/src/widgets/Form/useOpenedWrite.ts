import type { FormInstance } from 'antd'
import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * What a save sends belongs to what the person saw (#1438). A refetch replaces the widget without remounting the form,
 * and a form that edits an object carries the `resourceVersion` it read in the action's payloadToOverride: resolved from
 * the NEWEST answer at submit time, it would let the API server accept a save over a change the person never saw.
 *
 * The write (the actions, the resource refs they name, the widget they resolve against) is therefore taken from the same
 * answer the form's starting values came from: the newest one while the form is untouched, the one it was opened with
 * once it is edited. After a write was accepted the form starts again, from the next answer that arrives (see `accepted`). Permissions,
 * the disabled state and its reason are not part of the write: they follow the newest data.
 */
export const useOpenedWrite = <T extends { widget: unknown }>(current: T, form: FormInstance, draftNonce: number) => {
  // An Agentiko draft has filled the form and no write has been accepted since: it counts as edited.
  const draftFilled = useRef(false)
  // The draft whose write was accepted is spent: it no longer seeds the starting values.
  const [spent, setSpent] = useState<number | null>(null)
  const opened = useRef(current)
  // Adopting a newer answer draws the form once more, so what its buttons hold is what a save will send.
  const [, draw] = useState(0)
  /** A field was touched, or an Agentiko draft filled the form: a refetch then changes neither the values nor the write. */
  const edited = useCallback(() => form.isFieldsTouched() || draftFilled.current, [form])
  const editedRef = useRef(edited)
  editedRef.current = edited
  useEffect(() => {
    if (editedRef.current()) { return }
    if (opened.current.widget !== current.widget) { draw((count) => count + 1) }
    opened.current = current
  })
  return {
    /**
     * `next`, run once the write was accepted. The form then starts again, values and write together: no field counts as
     * touched and the draft's mark is cleared, so the next answer seeds both. Typing before it arrives makes the form
     * edited again and it keeps the old write, so that save is refused once instead of overwriting.
     */
    accepted: (next: () => void) => () => {
      form.setFields(form.getFieldsError().map(({ name }) => ({ name, touched: false })))
      draftFilled.current = false
      setSpent(draftNonce)
      next()
    },
    draftFilled,
    edited,
    opened: () => opened.current,
    spent,
  }
}
