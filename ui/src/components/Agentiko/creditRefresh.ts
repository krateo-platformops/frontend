/**
 * The failed-turn half of the credit read. The provider sees a turn fail; the rail owns the credit state (useLlmCredit).
 * The hook registers its `refresh` here, and a failed turn only asks for it: nothing about the failure travels with the
 * request, because the rail never reads an error's words for credit.
 */
let handler: (() => void) | null = null

/** The hook's `refresh`, while it is mounted. Returns the unregister. */
export const registerCreditRefresh = (refresh: () => void): (() => void) => {
  handler = refresh
  return () => {
    if (handler === refresh) { handler = null }
  }
}

/** Ask for one more read of the credit. A no-op when no rail is mounted. */
export const requestCreditRefresh = (): void => { handler?.() }
