import { useEffect } from 'react'

import { setFormResultShown } from './resultPhase'
import { setFormReviewing } from './reviewPhase'

/**
 * Tell the page which phase this Form is in, so a wizard Steps beside it can follow: the Review step
 * (reviewPhase.ts, `reviewCurrent`) and a Result that replaces the form (resultPhase.ts,
 * `resultCurrent`). Each entry is cleared when the phase ends or the Form unmounts.
 */
export const useReportFormPhases = (formId: string, { result, resultFailed = false, reviewing }: { result: boolean; resultFailed?: boolean; reviewing: boolean }) => {
  useEffect(() => {
    setFormReviewing(formId, reviewing)
    return () => { setFormReviewing(formId, false) }
  }, [formId, reviewing])

  useEffect(() => {
    setFormResultShown(formId, result, resultFailed)
    return () => { setFormResultShown(formId, false) }
  }, [formId, result, resultFailed])
}
