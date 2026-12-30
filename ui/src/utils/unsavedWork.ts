/**
 * WHAT A RELOAD WOULD LOSE, asked in one place: a form holding changes (utils/leaveGuard.ts) or anything else that registered
 * here, such as a Builder's draft that is not stored yet. The tab does not reload itself over it (utils/staleChunkReload.ts),
 * and a holder that registers here also makes the browser ask before the tab is closed or reloaded, by hand or by a button.
 */
import { dirtyEntries } from './leaveGuard'
import { isSessionEnding } from './sessionEnding'
import { isLeaving } from './signInSession'

const holders = new Set<() => boolean>()

export const hasUnsavedWork = (): boolean =>
  dirtyEntries('page').length > 0 || dirtyEntries('drawer').length > 0 || [...holders].some((holds) => holds())

/** Say what `holds` answers, until the returned function is called. A form does not come here: it has its own entry and prompt. */
export const registerUnsavedWork = (holds: () => boolean): (() => void) => {
  const warn = (event: BeforeUnloadEvent) => {
    // As for forms (useFormLeaveGuard): another person signed in, or this one is signing out, and the work goes with the page.
    if (isLeaving() || isSessionEnding() || !holds()) { return }
    event.preventDefault()
    event.returnValue = ''
  }
  holders.add(holds)
  window.addEventListener('beforeunload', warn)
  return () => {
    holders.delete(holds)
    window.removeEventListener('beforeunload', warn)
  }
}
