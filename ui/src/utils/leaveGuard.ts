import { useSyncExternalStore } from 'react'

/**
 * Leaving a form that holds unsaved changes asks first, in the page's own dialog.
 *
 * A Form says it holds changes by registering an entry; whatever is about to take the person away
 * (an in-app navigation, a drawer's close) asks `askToLeave`, and the one dialog host
 * (components/LeaveGuard) draws the question. The Form never learns which door was used, and the
 * door never learns what the Form holds. Two scopes, because they are two different losses: a page
 * Form is lost when the route changes, a Form in a drawer when the drawer closes, and the drawer
 * survives a route change, so each door asks only about its own.
 *
 * Closing the tab or reloading cannot use this: browsers show their own prompt there and allow
 * nothing else (useFormLeaveGuard.ts wires `beforeunload` for that one case).
 */
export type LeaveScope = 'drawer' | 'page'

export interface LeaveEntry {
  /** How many values differ from what is saved or was loaded. */
  changed: () => number
  /** What the form creates or saves, to name in the question: absent when the form has no name field. */
  name: () => string | undefined
  /** Keeps a draft in this browser. Absent when the form offers none; false when it could not. */
  saveDraft: (() => boolean) | undefined
  scope: LeaveScope
  verb: () => 'create' | 'update'
}

/** The question on screen: what is held, and what each answer does. */
export interface LeaveRequest {
  /** "Keep editing". */
  cancel: () => void
  entries: readonly LeaveEntry[]
  /** The question is about EMPTYING the form (its Reset), not leaving it: the same harm, asked in its own words. */
  reset?: boolean
  /** Go on with the leaving that was asked for. */
  proceed: () => void
}

const entries = new Set<LeaveEntry>()
let hosts = 0
let pending: LeaveRequest | null = null
const listeners = new Set<() => void>()
const notify = () => {
  listeners.forEach((listener) => { listener() })
}

export const registerLeaveEntry = (entry: LeaveEntry): (() => void) => {
  entries.add(entry)
  return () => { entries.delete(entry) }
}

/** The forms of this scope that hold changes right now. */
export const dirtyEntries = (scope: LeaveScope): LeaveEntry[] => [...entries].filter((entry) => entry.scope === scope && entry.changed() > 0)

/** Put the question on screen (the dialog host draws it). One at a time: a second ask while one is open is ignored. */
export const openLeaveRequest = (request: LeaveRequest): void => {
  if (pending) { return }
  pending = request
  notify()
}

export const closeLeaveRequest = (): void => {
  pending = null
  notify()
}

/**
 * A door that is about to lose a scope's changes asks here. True: the question is on screen and
 * `proceed` runs only if the person says leave. False: nothing is held, go on.
 */
/** The dialog host (components/LeaveGuard) says it is mounted, so a question asked now will be seen. Returns the way to say it is gone. */
export const registerLeaveHost = (): (() => void) => {
  hosts += 1
  return () => { hosts -= 1 }
}

/**
 * A form's Reset on a changed form asks first, as leaving does: losing input silently is the same harm whether the person leaves or
 * empties the form. False when nothing is held, or no host is mounted to ask (the reset then goes on as it always did).
 */
export const askToReset = (scope: LeaveScope, proceed: () => void): boolean => {
  const held = dirtyEntries(scope)
  if (held.length === 0 || hosts === 0) { return false }
  openLeaveRequest({ cancel: () => undefined, entries: held, proceed, reset: true })
  return true
}

export const askToLeave = (scope: LeaveScope, proceed: () => void): boolean => {
  const held = dirtyEntries(scope)
  if (held.length === 0) { return false }
  openLeaveRequest({ cancel: () => undefined, entries: held, proceed })
  return true
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const useLeaveRequest = (): LeaveRequest | null => useSyncExternalStore(subscribe, () => pending, () => null)
