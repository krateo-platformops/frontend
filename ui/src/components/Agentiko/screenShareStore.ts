/**
 * Whether Agentiko sees the page: the eye switch on the rail's context strip (issue #972).
 *
 * `collect()` reads it at send time. Off, the page-context envelope says nothing about the page
 * (useAgentikoContext `hiddenScreen`), and dictation's vocabulary hints, which are built from that
 * envelope, carry no page names either. On by default; stored per browser, and a change in one tab
 * reaches the others through the `storage` event.
 *
 * Storage access follows the `sessionHistoryStore.ts` idiom: every read and write in try/catch, so
 * blocked storage degrades to this tab only and nothing throws.
 */

import { useSyncExternalStore } from 'react'

import { mayWritePersonalData } from '../../utils/signInSession'

import { SCREEN_SHARE_KEY } from './storageKeys'

export interface ScreenShareStore {
  /** True while Agentiko sees the page. */
  getSnapshot: () => boolean
  setShared: (shared: boolean) => void
  subscribe: (listener: () => void) => () => void
  toggle: () => void
}

const storage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

const readShared = (): boolean => {
  try {
    return storage()?.getItem(SCREEN_SHARE_KEY) !== 'off'
  } catch {
    return true
  }
}

export const createScreenShareStore = (): ScreenShareStore => {
  const listeners = new Set<() => void>()
  let shared = readShared()
  const emit = () => listeners.forEach((listener) => listener())

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (event) => {
      if (event.key === SCREEN_SHARE_KEY && readShared() !== shared) {
        shared = !shared
        emit()
      }
    })
  }

  const setShared = (next: boolean) => {
    if (next === shared) {
      return
    }
    shared = next
    try {
      if (mayWritePersonalData()) { storage()?.setItem(SCREEN_SHARE_KEY, next ? 'on' : 'off') }
    } catch {
      // Quota or blocked storage: the choice holds for this tab only.
    }
    emit()
  }

  return {
    getSnapshot: () => shared,
    setShared,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    toggle: () => setShared(!shared),
  }
}

export const agentikoScreenShareStore = createScreenShareStore()

/** Re-renders the caller when the switch moves; returns whether Agentiko sees the page. */
export const useScreenShared = (): boolean =>
  useSyncExternalStore(agentikoScreenShareStore.subscribe, agentikoScreenShareStore.getSnapshot)
