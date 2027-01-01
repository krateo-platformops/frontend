/**
 * What the person is told about a step-up that could not go on, held until the notice host
 * (StepUpNotice, mounted in the Shell) shows it. A store rather than a prop because the callback that
 * learns of the problem and the page that shows it are different components.
 */
import { useSyncExternalStore } from 'react'

import type { AfterReturn, PendingAction } from './stepUpPending'

export type StepUpNoticeKind =
  /** Step-up is not set up for this sign-in or cluster. Close. */
  | 'not-configured'
  /** The provider returned a different person. The credential was discarded. Close. */
  | 'different-person'
  /** The provider finished but did not confirm the level. Offered once. Close. */
  | 'cannot-reach'
  /** The verification was too old. Verify again repeats the trip. */
  | 'stale'
  /** The second factor is still to be confirmed. Confirm again repeats the trip once. */
  | 'second-factor'
  /** The second round was refused too (the service did not report a second factor). Says to try once more, then to ask the administrator; a button starts again from the beginning. */
  | 'second-factor-refused'
  /** The sign-in service was busy. Try again repeats the trip from the beginning, once its wait is over. */
  | 'busy'
  /** The return did not match a trip this tab started. A toast, not a dialog. */
  | 'not-used'
  /** The exchange failed for a reason that is not the person's: authn's classified text. */
  | 'failed'

export interface StepUpNotice {
  kind: StepUpNoticeKind
  /** For `busy`, `stale`, `second-factor` and `second-factor-refused`: what a repeat needs. */
  retry?: { acr: string; action: PendingAction | null; after?: AfterReturn; returnTo: string; redone?: boolean; secondRound?: boolean }
  /** For `busy`: the moment (epoch ms) "Try again" becomes active. Absent when the service named no wait. */
  retryAt?: number
  /** For `busy` and `failed`: the classified title and text. */
  title?: string
  text?: string
  /** Bumped per notice so an identical one shows again. */
  id: number
}

let current: StepUpNotice | null = null
let counter = 0
const listeners = new Set<() => void>()

export const showStepUpNotice = (notice: Omit<StepUpNotice, 'id'>): void => {
  counter += 1
  current = { ...notice, id: counter }
  listeners.forEach((listener) => { listener() })
}

export const dismissStepUpNotice = (): void => {
  current = null
  listeners.forEach((listener) => { listener() })
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const getStepUpNotice = (): StepUpNotice | null => current
const snapshot = getStepUpNotice

export const useStepUpNotice = (): StepUpNotice | null => useSyncExternalStore(subscribe, snapshot, snapshot)
