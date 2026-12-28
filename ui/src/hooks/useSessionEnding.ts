import { useSyncExternalStore } from 'react'

import { isSessionEnding, onSessionEnding } from '../utils/sessionEnding'

/** Whether this tab is ending the session (the Sign out buttons say "Signing out…" and are locked). */
export const useSessionEnding = (): boolean => useSyncExternalStore(
  (notify) => onSessionEnding(notify),
  isSessionEnding,
  () => false,
)
