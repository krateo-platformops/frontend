/**
 * The note "You're signed in as {name}" that follows a sign-in the page began by itself (pages/Auth): a link
 * from an email can belong to somebody else's account, so the portal says whose it is, in the page and not
 * only in the corner. Written when that sign-in finishes, read and shown by the shell, and gone only when the
 * person dismisses it or signs out: there is no timer.
 *
 * Session storage: it belongs to this tab's landing, holds a display name and nothing secret.
 */
export const SIGNED_IN_NOTE_KEY = 'KrateoSignedInNote'

/**
 * A sign-in that came back this quickly from the provider went through without a person at its page, which
 * is the case the note is for. A longer one means the provider showed something (a password was typed: the
 * person knows who they are). It is only a reading of that, so the limit is generous: in doubt the note is shown.
 */
export const UNATTENDED_WITHIN_MS = 20 * 1000

export interface SignedInNote { name: string | null }

export const writeSignedInNote = (note: SignedInNote): void => {
  try { sessionStorage.setItem(SIGNED_IN_NOTE_KEY, JSON.stringify(note)) } catch { /* nothing to show it with */ }
}

export const readSignedInNote = (): SignedInNote | null => {
  try {
    const raw = sessionStorage.getItem(SIGNED_IN_NOTE_KEY)
    if (raw === null) { return null }
    const parsed = JSON.parse(raw) as { name?: unknown }
    return { name: typeof parsed.name === 'string' && parsed.name !== '' ? parsed.name : null }
  } catch {
    return null
  }
}

export const clearSignedInNote = (): void => {
  try { sessionStorage.removeItem(SIGNED_IN_NOTE_KEY) } catch { /* ignore */ }
}
