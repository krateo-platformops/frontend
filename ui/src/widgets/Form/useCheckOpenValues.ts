import type { FormInstance } from 'antd'
import { useEffect, useRef } from 'react'

interface FieldFailure { errors: string[]; name: (number | string)[] }

/** A value somebody has put in: text that is not empty, a number or a switch, a list or a map with something in it. */
const isFilled = (value: unknown): boolean => {
  if (value === undefined || value === null) { return false }
  if (typeof value === 'string') { return value.trim() !== '' }
  if (Array.isArray(value)) { return value.length > 0 }
  if (typeof value === 'object') { return Object.keys(value).length > 0 }

  return true
}

/**
 * The values a form opens with are checked when it opens, not when somebody first touches them: a wrong
 * one is marked at once, with the words the field gives when it is edited, and the bar counts it. A field
 * with no value stays calm until it is touched (a required one is told at Create). The same runs when the
 * values arrive late (`values` is a new answer), unless somebody has already touched a field. Nothing is
 * marked touched, so the form still counts as unedited. A field already holding an error (one the cluster
 * refused) is left as it is.
 */
export const useCheckOpenValues = (form: FormInstance, { edited, sync, values }: { edited: () => boolean; sync: () => void; values: unknown }) => {
  const latest = useRef({ edited, sync })
  latest.current = { edited, sync }
  useEffect(() => {
    // Rows of a list are drawn a render after the values reach the store, so their fields are not registered yet: look on the next turn.
    const timer = setTimeout(() => {
      if (latest.current.edited()) { return }
      const names = form.getFieldsError().filter(({ errors, name }) => errors.length === 0 && isFilled(form.getFieldValue(name))).map(({ name }) => name)
      if (!names.length) { return }
      form.validateFields(names, { validateOnly: true }).then(
        () => { latest.current.sync() },
        (failure: { errorFields?: FieldFailure[] }) => {
          form.setFields((failure.errorFields ?? []).map(({ errors, name }) => ({ errors, name })))
          latest.current.sync()
        },
      )
    }, 0)

    return () => { clearTimeout(timer) }
  }, [form, values])
}
