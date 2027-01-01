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
 * The same goes for a TAB: `localStorage` is the browser's, but a tab's memory is its own. A tab remembers who it was opened with; when another
 * tab signs somebody else in (the `storage` event, or this tab's own sign-in finding another person than its own, in case the event was missed),
 * the tab drops what it holds and reloads.
 *
 * What may stay, and why (settings of the BROWSER, not of the person; an allow-list, so a key added later is cleared by default):
 *   - the theme mode, the visitor language, the rail and table column widths, whether a sider or a builder guide is collapsed;
 *   - the keys of a sign-in under way (the stashed route to return to, the social-login state), which this very sign-in still reads.
 */
import { noteSignedIn } from '../otel/loadTimings'
import type { AuthResponseType } from '../pages/Login/Login.types'

import { getUserInfo } from './getUserInfo'
import { getPreviousLogin, withPreviousLogin } from './previousLogin'
import { storedSignInOf } from './storedSignIn'

/** Keys (exact) that survive another person's sign-in. */
const KEEP_KEYS: readonly string[] = [
  'krateo-theme-mode',
  'krateo-visitor-locale',
  'krateo.agentiko.rail-width',
  // A sign-in under way: read again after this write (utils/nextPath.ts, pages/Login/SocialLogin).
  'K_sessionResumeNext',
  'K_sessionResumeNextFor',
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

/**
 * Who `K_user` holds now: null when nobody is signed in here (no `K_user`), the account name when it has one, and '' when the sign-in has
 * no account name (a person nobody can prove is the same one).
 */
const storedPerson = (): string | null => {
  try {
    if (!localStorage.getItem('K_user')) { return null }
  } catch {
    return null
  }

  return getUserInfo().username ?? ''
}

/** Who is signed in on this browser now: null when nobody, the account name, '' when the sign-in has none. A long job compares it with the start. */
export const signedInPerson = (): string | null => storedPerson()

/**
 * Who THIS TAB was opened with (or last signed in as), the same way. `localStorage` is shared by every tab of the browser but what a tab
 * holds in memory (a conversation, a draft, cached answers) is its own, so the tab compares against its own person too: another tab may
 * have signed in somebody else, and a tab asleep can miss the `storage` event that said so.
 */
let tabPerson: string | null = storedPerson()

/**
 * "This tab is leaving": another person was noticed, and the page will be loaded again (every path that sets this ends in a full load:
 * `writeSignIn`'s callers Login, Auth and the sign-in window, and `onStorage`). From here on the tab saves nothing personal, whoever it
 * thinks it holds: an answer still arriving for the earlier person must not be written as the new person's. Never taken back by the
 * code; the load does it. What the sign-in itself writes (`K_user`, the note of who is signed in) does not ask.
 */
let leaving = false

/** Whether this tab is leaving (another person was noticed and the page will be loaded again): the browser's "Leave this page?" must not hold that load back. */
export const isLeaving = (): boolean => leaving

/** The tab takes the person `K_user` holds now as its own. Called when the tab is opened; tests call it to open a tab on what they stored. */
export const adoptStoredPerson = (): void => {
  tabPerson = storedPerson()
  leaving = false
}

/**
 * Whether this tab may write what belongs to the person it holds (a conversation, a draft, recent pages, a seen-time, the menu's routes) into
 * `localStorage` now. It may when it holds nobody, or when `K_user` still names the person it was opened with. After another tab signed
 * somebody else in, and until the `storage` event reaches this tab, a write would put the first person's data in the second one's browser.
 * Every writer of personal data asks this immediately before it writes, and writes nothing when the answer is no.
 */
export const mayWritePersonalData = (): boolean => {
  if (leaving) { return false }
  // A tab that held nobody and now finds somebody signed in takes that person as its own (it has nothing to drop): from here on
  // it is compared with them, so a different person signing in later, with the event missed, is noticed.
  if (tabPerson === null) { tabPerson = storedPerson() }

  return tabPerson === null || tabPerson === storedPerson()
}

/** Whether `next` is not provably the person `earlier` names. No earlier sign-in at all: false. An earlier one with no name: true. */
const differsFrom = (earlier: string | null, next: string | undefined): boolean => earlier !== null && (!next || next !== earlier)

/** Whether the sign-in being written is a different person from the one `K_user` holds now, or from the one this tab holds. False when nobody was signed in. */
export const isAnotherPerson = (next: Pick<AuthResponseType, 'user'>): boolean => {
  const after = next.user?.username

  return differsFrom(storedPerson(), after) || differsFrom(tabPerson, after)
}

let reloader: () => void = () => { window.location.reload() }
/** Tests replace the page reload (jsdom has none to run). */
export const setReloaderForTests = (reload: () => void): void => { reloader = reload }

/** Loads the current page again; the one place that does (also used by the sign-in dialog, which stays on its page). */
export const reloadTab = (): void => {
  try { reloader() } catch { /* a runtime with no page to reload */ }
}

/** What THIS TAB holds for the person it was opened with: in memory first, then its own sessionStorage. The shared localStorage is not touched. */
const dropTabState = (): void => {
  resets.forEach((reset) => {
    try {
      reset()
    } catch { /* a store that cannot reset must not stop the others */ }
  })
  try { wipe(sessionStorage) } catch { /* storage unavailable */ }
}

/**
 * Write the sign-in. When it is another person's, what belonged to the earlier one is cleared BEFORE the write, so there is no
 * moment at which the new person's token sits beside the old person's data. When this TAB was opened with another person (another tab
 * signed the new one in, so `localStorage` is already theirs), the tab drops what it holds. Returns true when something was cleared:
 * the caller then LOADS the page it goes to (utils/landAfterSignIn) as the last thing it does, so nothing of the earlier person is left
 * on the page. This function never reloads: a reload here would win over the navigation that follows and load the old address.
 */
export const writeSignIn = (answer: unknown, options: { renewal?: boolean } = {}): boolean => {
  const next = answer as Pick<AuthResponseType, 'user'>
  const after = next.user?.username
  const storedPersonBefore = storedPerson()
  const heldBefore = getPreviousLogin()
  const storageOther = differsFrom(storedPersonBefore, after)
  const tabOther = differsFrom(tabPerson, after)
  // BEFORE anything is dropped or the tab takes the new person: from here to the load the tab saves nothing.
  // Set from what THIS write found, not only raised: the same person signing in after a write that failed leaves it as it is.
  leaving = storageOther || tabOther
  if (storageOther) {
    clearPersonData()
  } else if (tabOther) {
    dropTabState()
  }
  // A silent renewal of the SAME person's session keeps the time of their previous sign-in (utils/previousLogin); any other sign-in takes its own.
  const sameSession = options.renewal === true && !storageOther && !tabOther && storedPersonBefore !== null
  localStorage.setItem('K_user', JSON.stringify(withPreviousLogin(storedSignInOf(answer), heldBefore, sameSession)))
  tabPerson = after ?? ''
  // krateo.page.ready's signed_in_ms: this document took a sign-in (otel/loadTimings.ts).
  noteSignedIn()

  return storageOther || tabOther
}

/**
 * Another tab signed another person in (`K_user` changed to somebody else): this tab drops what it holds for the one it was opened with
 * and reloads. The same person signing in again, or `K_user` going away (a sign-out), costs nothing here. After the reload the tab's
 * person is the stored one, so this does not repeat.
 */
const onStorage = (event: StorageEvent): void => {
  if (event.key !== 'K_user' || event.storageArea !== localStorage || !event.newValue) { return }
  let after: string | undefined
  try {
    after = (JSON.parse(event.newValue) as Pick<AuthResponseType, 'user'>).user?.username
  } catch {
    after = undefined
  }
  // A tab that held nobody (it was on the sign-in page) has nothing to drop: it takes the person who signed in as its own, without a reload.
  if (tabPerson === null) {
    tabPerson = after ?? ''

    return
  }
  if (!differsFrom(tabPerson, after)) { return }
  leaving = true
  dropTabState()
  tabPerson = after ?? ''
  reloadTab()
}

/**
 * For a page the browser put back whole (utils/pagePutBack.ts): when the person this tab was opened with is no longer the one signed in, the
 * page is loaded again and the answer is true. The tab's own storage is left alone, because it may hold the new person's by now.
 */
export const leaveIfPersonGone = (): boolean => {
  const now = storedPerson()
  if (tabPerson === null || (now !== null && !differsFrom(tabPerson, now))) { return false }
  leaving = true
  reloadTab()

  return true
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', onStorage)
}
