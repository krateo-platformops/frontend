import { createContext, type RefObject } from 'react'

/** "Edit" in the Review step: show this section of the form and put focus on its first field. */
export interface EditRequest { nonce: number; section: string }

export interface EditRequestValue {
  request: EditRequest | null
  /** the element holding the form's fields: a flat form has no section container of its own */
  root: RefObject<HTMLElement | null>
}

export const EditRequestContext = createContext<EditRequestValue>({ request: null, root: { current: null } })

const FIELD = 'input:not([type="hidden"]), textarea, select, button[role="combobox"], [role="combobox"], [role="switch"]'

/**
 * Focus the first field in `container` that can take it. A field inside a collapsed panel is
 * display:none, where `focus()` does nothing, so each candidate is tried until one holds focus.
 */
export const focusFirstField = (container: Element | null | undefined): boolean => {
  if (!container) { return false }
  for (const candidate of Array.from(container.querySelectorAll<HTMLElement>(FIELD))) {
    if (candidate.hasAttribute('disabled')) { continue }
    candidate.focus()
    if (document.activeElement === candidate) { return true }
  }
  return false
}
