import { createContext } from 'react'

/**
 * The id of a field's control in the page. antd builds it from the Form's `name` and the field's path (`<name>_<a>_<b>`), and the
 * Form gives itself its own id as that name, so two forms on one page that hold a field of the same name (a Give-access form and
 * a Share form, both with `subjectName`) never share an id: a label points at ITS field, a link to a field lands in its own form,
 * and the field is named by its label for a screen reader. `formId` is empty only where no Form is around (the bare path).
 */
export const fieldDomId = (formId: string, path: ReadonlyArray<string | number>): string => (formId ? `${formId}_` : '') + path.join('_')

/** The enclosing Form's id, for the parts of it that look a field up in the page (OptionalFold revealing a failed field). */
export const FormIdContext = createContext('')
