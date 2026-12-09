import { useEffect, useRef } from 'react'

import type { Widget } from '../types/Widget'

import { showStepUpNotice } from './stepUpNotice'
import { type PendingAction, pendingResume, rowDigestOf, takeResumeFor, useResumeRequest, widgetKeyOf } from './stepUpPending'

/** The rows a Table or List holds NOW, for finding again the one an action was fired on. */
export interface LiveRows {
  /**
   * Whether the widget's data has arrived. A Table is mounted by WidgetRenderer only once its query has answered
   * (WidgetRenderer shows the loading state while it is pending), so a mounted Table is loaded; a List reports its own
   * `loading` flag, which is true while its RESTAction is still resolving. Until this is true nothing is decided:
   * an empty first render is not "the row is gone".
   */
  loaded: boolean
  /** The rows as the widget hands them to an action (the Table's cell values, the List's item). */
  rows: () => readonly Record<string, unknown>[]
  /** Changes whenever the data does, so a late or refreshed delivery is looked at again. */
  version: unknown
}

export type ResumeFire = (action: Pick<PendingAction, 'actionId' | 'danger'> & { row?: Record<string, unknown> }, acr: string) => void | Promise<void>

const BATCH = 500

/** The first row whose digest is `digest`, or undefined. Checked in batches so a large table does not hash all at once. */
const rowWithDigest = async (rows: readonly Record<string, unknown>[], digest: string): Promise<Record<string, unknown> | undefined> => {
  for (let start = 0; start < rows.length; start += BATCH) {
    const batch = rows.slice(start, start + BATCH)
    // eslint-disable-next-line no-await-in-loop -- one batch at a time, stopping at the first match
    const digests = await Promise.all(batch.map((row) => rowDigestOf(row)))
    const at = digests.indexOf(digest)
    if (at !== -1) { return batch[at] }
  }

  return undefined
}

/**
 * Reopen the action that was waiting on a step-up, once, on the widget that fired it.
 *
 * A widget that fires actions calls this with a function that fires one by id (and row). When the page
 * learns that a verification is held for an action of THIS widget (after the trip back, or when a held
 * credential already covers it), the function is called once, which opens the same confirmation dialog.
 * It never sends anything: the person's click on that dialog does.
 *
 * An action on a Table/List row carries only the row's digest. The row is found again among the widget's CURRENT
 * rows (`live`) once they are loaded, and fired with that live row, so a request that changed meanwhile is not
 * replayed from old values. No row has that digest (gone, changed, another table): "Verification not used", nothing
 * reopens, and the credential stays held.
 */
export const useResumeStepUp = (widget: Widget | undefined, fire: ResumeFire, live?: LiveRows): void => {
  const request = useResumeRequest()
  const key = widgetKeyOf(widget)
  const fireRef = useRef(fire)
  fireRef.current = fire
  const liveRef = useRef(live)
  liveRef.current = live
  const loaded = live?.loaded ?? false
  const version = live?.version
  useEffect(() => {
    if (key === null || request === null || request.action.widget !== key) { return }
    const { rowDigest } = request.action
    if (rowDigest === undefined) {
      const taken = takeResumeFor(key)
      if (taken !== null) { void fireRef.current(taken.action, taken.acr) }
      return
    }
    // A row action on a widget that cannot find its rows is not reopened either.
    if (!loaded) { return }
    let cancelled = false
    void (async () => {
      const row = await rowWithDigest(liveRef.current?.rows() ?? [], rowDigest)
      // Another run (the data changed) or another consumer got here first: this one decides nothing.
      if (cancelled || pendingResume() !== request) { return }
      const taken = takeResumeFor(key)
      if (taken === null) { return }
      if (row === undefined) {
        showStepUpNotice({ kind: 'not-used' })
        return
      }
      void fireRef.current({ actionId: taken.action.actionId, danger: taken.action.danger, row }, taken.acr)
    })()

    return () => { cancelled = true }
  }, [request, key, loaded, version])
}
