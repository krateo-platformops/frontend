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

/**
 * Is a Form on this page standing down because it is NOT OFFERED (a checkbox's `withoutLinkResult`: with nothing to link the tick to,
 * a sentence takes the form's place; or `submitPost.requiresExtras`: the page was opened without the link the form needs)? Different from a Result after a submit: nobody started anything, so a wizard's trail above it
 * (a Steps with `hideWhenFormNotOffered`) has no step to show. Keyed by form id like the Result, cleared when the Form unmounts.
 */
const notOffered = new Set<string>()
const notOfferedListeners = new Set<() => void>()

export const setFormNotOffered = (formId: string, isNotOffered: boolean) => {
  if (isNotOffered === notOffered.has(formId)) { return }
  if (isNotOffered) {
    notOffered.add(formId)
  } else {
    notOffered.delete(formId)
  }
  notOfferedListeners.forEach((listener) => { listener() })
}

const subscribeNotOffered = (listener: () => void) => {
  notOfferedListeners.add(listener)
  return () => { notOfferedListeners.delete(listener) }
}
export const useAnyFormNotOffered = (): boolean => useSyncExternalStore(subscribeNotOffered, () => notOffered.size > 0, () => false)
