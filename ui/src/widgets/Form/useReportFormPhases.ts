import { useEffect } from 'react'

import { setFormNotOffered, setFormResultShown } from './resultPhase'
import { setFormReviewing } from './reviewPhase'

/**
 * Tell the page which phase this Form is in, so a wizard Steps beside it can follow: the Review step
 * (reviewPhase.ts, `reviewCurrent`) and a Result that replaces the form (resultPhase.ts,
 * `resultCurrent`), and a form that is not offered (resultPhase.ts, `hideWhenFormNotOffered`). Each entry is cleared when the phase ends or the Form unmounts.
 */
export const useReportFormPhases = (formId: string, { notOffered = false, result, resultFailed = false, reviewing }: { notOffered?: boolean; result: boolean; resultFailed?: boolean; reviewing: boolean }) => {
  useEffect(() => {
    setFormReviewing(formId, reviewing)
    return () => { setFormReviewing(formId, false) }
  }, [formId, reviewing])

  useEffect(() => {
    setFormResultShown(formId, result, resultFailed)
    return () => { setFormResultShown(formId, false) }
  }, [formId, result, resultFailed])

  useEffect(() => {
    setFormNotOffered(formId, notOffered)
    return () => { setFormNotOffered(formId, false) }
  }, [formId, notOffered])
}
