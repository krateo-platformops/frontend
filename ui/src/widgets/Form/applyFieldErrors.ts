import type { FormInstance } from 'antd'

import type { FieldPath } from './fieldDependencies'

/** An error a server put on a field: where it is and what it says. */
export interface ServerFieldError {
  message: string
  path: FieldPath
}

/**
 * The ONE way a server's field errors reach the form (the apiserver's refusal, a `submitPost` 400).
 * antd's `setFields` raises no change event, so the form's count of fields needing attention (the
 * action bar, the section badges) would not hear of them: this puts the errors on the store and then
 * tells that count, together. `counted` is the attention state's re-read (useFieldAttention.ts).
 */
export const applyServerFieldErrors = (form: FormInstance, errors: readonly ServerFieldError[], counted: () => void): void => {
  form.setFields(errors.map(({ message, path }) => ({ errors: [message], name: path })))
  counted()
}
