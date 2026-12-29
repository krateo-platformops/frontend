import { useState } from 'react'

import { useFormRefusals } from '../../context/PageActionExtrasContext'
import type { ActionFailure } from '../../hooks/actionFailure'

/**
 * How the last submit ended when it was not accepted and was not a refusal of fields: what the Form
 * shows inline above its action bar. `show` is what the dispatcher calls (ActionRuntime.onFailed),
 * and the Form takes every such failure over, so it answers true. The awaited event that did not come
 * is one of them, so the wait is over then too: `endWait`.
 *
 * It is the state of the Form's last submit, not of its mount: a refused action can set a page extra so
 * the page reads again, and a reread that fails and is tried again mounts the Form anew, so the refusal is also
 * kept with the page's extras under the Form's own identity and read back when the Form mounts. It ends
 * where it ended before: the next submit (`clear`), or leaving the page, which drops the page's memory.
 */
export const useSubmitFailure = (formKey: string, endWait?: () => void) => {
  const refusals = useFormRefusals()
  const [failure, setFailure] = useState<ActionFailure | null>(() => refusals.read(formKey))
  return {
    clear: () => {
      setFailure(null)
      refusals.write(formKey, null)
    },
    failure,
    show: (failed: ActionFailure): boolean => {
      endWait?.()
      setFailure(failed)
      refusals.write(formKey, failed)
      return true
    },
  }
}
