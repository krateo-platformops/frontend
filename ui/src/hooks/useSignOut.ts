import { useCallback } from 'react'

import { useConfigContext } from '../context/ConfigContext'
import { signOut } from '../utils/logout'
import { isSessionEnding } from '../utils/sessionEnding'

import { useSessionEnding } from './useSessionEnding'

/**
 * Sign out, for every button that offers it. The session ends on every device (utils/endSession: authn's `POST /logout`) before this
 * device is wiped and left. `signingOut` is true from the click until the page leaves: the buttons say so and cannot be pressed twice,
 * and a second press while one is under way does nothing.
 */
export const useSignOut = () => {
  const { config } = useConfigContext()
  const authnBase = config?.api.AUTHN_API_BASE_URL
  const signingOut = useSessionEnding()
  const signOutEverywhere = useCallback((redirectTo = '/login', beforeLeave?: () => Promise<void>): Promise<void> => {
    if (isSessionEnding()) { return Promise.resolve() }

    return signOut(redirectTo, beforeLeave, { authnBase })
  }, [authnBase])

  return { signOut: signOutEverywhere, signingOut }
}
