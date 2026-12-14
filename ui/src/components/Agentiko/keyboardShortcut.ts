/**
 * Global ⌘G / Ctrl+G opens/closes the rail from anywhere, mirroring CommandPalette's own ⌘K
 * (see AgentikoToggle.tsx for the matching visible hint). Lives in the provider, not the
 * header button, so it keeps working even while HeaderChrome (a server-driven widget) is
 * mid-reload or errored.
 */

import { useEffect } from 'react'

import { returnFocusToOpener } from './railFocus'

/** Gated on `reachable` — same reason the header button disables itself — so the shortcut
 * can't pop open a rail with no usable agent behind it. preventDefault suppresses
 * Chrome/Firefox's own Cmd+G "Find Next" binding, which the combo would otherwise trigger. */
export const useAgentikoShortcut = (reachable: boolean, toggle: () => void): void => {
  useEffect(() => {
    if (!reachable) {
      return
    }
    // The bare DOM KeyboardEvent (not React's synthetic one) — this listens on `window`
    // directly, outside React's event system.
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'g') {
        event.preventDefault()
        // Closing from inside the rail: focus to the toggle before the rail turns inert.
        returnFocusToOpener()
        toggle()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [reachable, toggle])
}

const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent)

/** The new-thread shortcut as the New thread button's tooltip shows it. */
export const newThreadShortcutHint = isMac ? '⇧⌘O' : 'Ctrl Shift O'
export const newThreadKeyShortcuts = isMac ? 'Meta+Shift+O' : 'Control+Shift+O'

/** ⇧⌘O / Ctrl+Shift+O starts a new thread while the rail is open, from anywhere on the page, as
 * the New thread button does. Alt is excluded, so the chord with Alt stays free for others.
 * preventDefault suppresses the browser's own binding for it (the bookmark manager in Chrome).
 * `startNewThread` should be stable (useCallback): the listener re-subscribes when it changes. */
export const useNewThreadShortcut = (active: boolean, startNewThread: () => void): void => {
  useEffect(() => {
    if (!active) {
      return
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && !event.altKey && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        startNewThread()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, startNewThread])
}
