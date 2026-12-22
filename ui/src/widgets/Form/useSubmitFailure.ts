import { useState } from 'react'

import type { ActionFailure } from '../../hooks/actionFailure'

/**
 * How the last submit ended when it was not accepted and was not a refusal of fields: what the Form
 * shows inline above its action bar. `show` is what the dispatcher calls (ActionRuntime.onFailed),
 * and the Form takes every such failure over, so it answers true. The awaited event that did not come
 * is one of them, so the wait is over then too: `endWait`.
 */
export const useSubmitFailure = (endWait: () => void) => {
  const [failure, setFailure] = useState<ActionFailure | null>(null)
  return {
    clear: () => { setFailure(null) },
    failure,
    show: (failed: ActionFailure): boolean => {
      endWait()
      setFailure(failed)
      return true
    },
  }
}
