import { useEffect, useRef } from 'react'

import type { Widget } from '../types/Widget'

import { type ActionRow, type PendingAction, takeResumeFor, useResumeRequest, widgetKeyOf } from './stepUpPending'

/**
 * Reopen the action that was waiting on a step-up, once, on the widget that fired it.
 *
 * A widget that fires actions calls this with a function that fires one by id (and row). When the page
 * learns that a verification is held for an action of THIS widget (after the trip back, or when a held
 * credential already covers it), the function is called once, which opens the same confirmation dialog.
 * It never sends anything: the person's click on that dialog does.
 */
export const useResumeStepUp = (
  widget: Widget | undefined,
  fire: (action: Pick<PendingAction, 'actionId' | 'danger'> & { row?: ActionRow }, acr: string) => void | Promise<void>,
): void => {
  const request = useResumeRequest()
  const key = widgetKeyOf(widget)
  const fireRef = useRef(fire)
  fireRef.current = fire
  useEffect(() => {
    if (key === null || request === null || request.action.widget !== key) { return }
    const taken = takeResumeFor(key)
    if (taken === null) { return }
    void fireRef.current(taken.action, taken.acr)
  }, [request, key])
}
