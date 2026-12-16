import { useSyncExternalStore } from 'react'

/**
 * Is a Form on this page showing its Result?
 *
 * A Form's submit can end in a Result that replaces it ("Check your inbox"), and a wizard's trail above
 * it is a separate Steps widget. As with the Review (reviewPhase.ts), the Form says when it is showing
 * its Result and a Steps that opts in (`resultCurrent`) reads it. Keyed by form id, so a Form
 * unmounting clears its own entry and nobody else's.
 */
const showing = new Set<string>()
const listeners = new Set<() => void>()

export const setFormResultShown = (formId: string, isShown: boolean) => {
  if (isShown === showing.has(formId)) { return }
  if (isShown) {
    showing.add(formId)
  } else {
    showing.delete(formId)
  }
  listeners.forEach((listener) => { listener() })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** True while any Form on the page shows its Result. */
export const useAnyFormResult = (): boolean => useSyncExternalStore(subscribe, () => showing.size > 0, () => false)
