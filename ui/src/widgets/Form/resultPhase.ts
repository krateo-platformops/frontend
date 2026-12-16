import { useSyncExternalStore } from 'react'

/**
 * Is a Form on this page showing its Result?
 *
 * A Form's submit can end in a Result that replaces it ("Check your inbox"), and a wizard's trail above
 * it is a separate Steps widget. As with the Review (reviewPhase.ts), the Form says when it is showing
 * its Result and a Steps that opts in (`resultCurrent`) reads it. Keyed by form id, so a Form
 * unmounting clears its own entry and nobody else's.
 */
const showing = new Map<string, boolean>()
const listeners = new Set<() => void>()

/** `failed`: the Result is a warning or an error, so the step it belongs to did not succeed. */
export const setFormResultShown = (formId: string, isShown: boolean, failed = false) => {
  if (isShown === showing.has(formId) && (!isShown || showing.get(formId) === failed)) { return }
  if (isShown) {
    showing.set(formId, failed)
  } else {
    showing.delete(formId)
  }
  listeners.forEach((listener) => { listener() })
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * What a Form on this page shows: nothing, a Result that succeeded, or a Result that did not (a warning or an error).
 * One string, so the snapshot is stable; a failed Result wins over a successful one on another form.
 */
export type ResultPhase = 'failed' | 'none' | 'ok'
const phase = (): ResultPhase => {
  if (showing.size === 0) { return 'none' }
  return [...showing.values()].some(Boolean) ? 'failed' : 'ok'
}
export const useFormResultPhase = (): ResultPhase => useSyncExternalStore(subscribe, phase, () => 'none')

/** True while any Form on the page shows its Result. */
export const useAnyFormResult = (): boolean => useFormResultPhase() !== 'none'
