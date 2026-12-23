/**
 * THE ONE PLACE A SIGN-IN IS WRITTEN (`K_user`), and where "somebody else signed in here" is noticed.
 *
 * A session can EXPIRE without a sign-out. Nothing is wiped then (the person may come back and pick up where they were), so
 * the browser still holds the first person's conversations, drafts, recent pages and cached answers. If another person signs
 * in on the same browser, they would see them. Sign-out already clears everything (utils/logout.ts); this covers the other way in.
 *
 * Who is "the same person" is the sign-in's `user.username` (the account's stable name), never the display name, which a person
 * can change and two people can share. If the earlier sign-in has no username, or the new one has none, they are not provably the
 * same person, so what belonged to the earlier one is cleared. If nobody was signed in (no earlier `K_user`), there is nobody
 * to compare with and nothing is touched.
 *
 * What may stay, and why (settings of the BROWSER, not of the person; an allow-list, so a key added later is cleared by default):
 *   - the theme mode, the visitor language, the rail and table column widths, whether a sider or a builder guide is collapsed;
 *   - the keys of a sign-in under way (the stashed route to return to, the social-login state), which this very sign-in still reads.
 */
import type { AuthResponseType } from '../pages/Login/Login.types'

import { getUserInfo } from './getUserInfo'

/** Keys (exact) that survive another person's sign-in. */
const KEEP_KEYS: readonly string[] = [
  'krateo-theme-mode',
  'krateo-visitor-locale',
  'krateo.agentiko.rail-width',
  // A sign-in under way: read again after this write (utils/nextPath.ts, pages/Login/SocialLogin).
  'K_sessionResumeNext',
  'KrateoSL',
  'KrateoSLV',
  'KrateoSL2',
  'KrateoSLAuto',
]

/** Key prefixes that survive: layout choices of this browser. */
const KEEP_PREFIXES: readonly string[] = [
  'krateo.sider.collapsed.',
  'krateo-table-column-widths:',
  'krateo.builder-guide.hidden.',
]

const stays = (key: string): boolean => KEEP_KEYS.includes(key) || KEEP_PREFIXES.some((prefix) => key.startsWith(prefix))

const resets = new Set<() => void>()

/**
 * Register what a module holds IN MEMORY for the person signed in (a store, a cache), to be emptied when another person signs in.
 * A module that is never loaded has nothing to empty, so it registers at its own load. Returns the unregister function.
 */
export const onPersonChange = (reset: () => void): (() => void) => {
  resets.add(reset)
  return () => { resets.delete(reset) }
}

const wipe = (storage: Storage): void => {
  const doomed: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (key !== null && !stays(key)) { doomed.push(key) }
  }
  doomed.forEach((key) => { storage.removeItem(key) })
}

/** Everything that belonged to the person who was signed in, except the browser's own settings. In memory first, so no store writes itself back. */
export const clearPersonData = (): void => {
  resets.forEach((reset) => {
    try {
      reset()
    } catch { /* a store that cannot reset must not stop the others */ }
  })
  try { wipe(localStorage) } catch { /* storage unavailable: nothing to clear */ }
  try { wipe(sessionStorage) } catch { /* same */ }
}

/** Whether the sign-in being written is a different person from the one `K_user` holds now. False when nobody is signed in here. */
export const isAnotherPerson = (next: Pick<AuthResponseType, 'user'>): boolean => {
  const before = getUserInfo().username
  if (!before) { return false }
  const after = next.user?.username

  return !after || after !== before
}

/**
 * Write the sign-in. When it is another person's, what belonged to the earlier one is cleared BEFORE the write, so there is no
 * moment at which the new person's token sits beside the old person's data. Returns true when something was cleared.
 */
export const writeSignIn = (answer: unknown): boolean => {
  const next = answer as Pick<AuthResponseType, 'user'>
  const other = isAnotherPerson(next)
  if (other) { clearPersonData() }
  localStorage.setItem('K_user', JSON.stringify(answer))

  return other
}
