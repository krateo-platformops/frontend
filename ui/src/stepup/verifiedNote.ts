/**
 * What the page says above its content once the person is back from a verification by full page and nothing reopens by itself.
 *
 * `form`: the action came from a Form, whose values were not kept (they may be secrets), so nothing was sent and the form is to be filled in again.
 * `again`: the action does not start again by itself (an agent, no widget, a row that cannot be recognised), nothing was sent, the control is pressed again.
 *
 * Session storage, read once when the shell mounts and removed as it is read (a reload does not say it again): it holds one of two words, nothing else.
 */
import type { AfterReturn } from './stepUpPending'

export const VERIFIED_NOTE_KEY = 'KrateoStepUpBack'

export const writeVerifiedNote = (after: AfterReturn): void => {
  try { sessionStorage.setItem(VERIFIED_NOTE_KEY, after) } catch { /* nothing to show it with */ }
}

export const takeVerifiedNote = (): AfterReturn | null => {
  try {
    const raw = sessionStorage.getItem(VERIFIED_NOTE_KEY)
    sessionStorage.removeItem(VERIFIED_NOTE_KEY)
    return raw === 'form' || raw === 'again' ? raw : null
  } catch {
    return null
  }
}
