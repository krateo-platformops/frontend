/**
 * Where a form's Cancel goes (`buttonConfig.secondary`): `navigateBack` takes the person back one step in the app's own
 * history, to where they started, and `navigateTo` is where it falls back to.
 *
 * WHY HISTORY AND NOT A PATH IN THE CR. A form is reached from many places (a dashboard, an alert, a blueprint's page, the Create
 * picker opened from any page's header), and a path written in the CR can be right for one of them. The browser history already
 * holds where this person came from.
 *
 * WHEN THERE IS NO STEP BACK. react-router stamps every entry it pushes in this tab with an `idx` in `history.state`, 0 for the
 * document's first entry. So `idx > 0` means the previous entry was reached inside the app, and `navigate(-1)` stays in it. A deep
 * link (an email, another site, a bookmark, a direct page load) has no `idx` or 0: going back would leave the app, or do nothing
 * at all, so Cancel goes to `navigateTo` instead. A reload keeps `history.state`, so a form reloaded in the middle of a session
 * still goes back to its in-app entry.
 *
 * A drawer or dialog opening is not a history step: they live in a module store (widgets/Drawer), so they never change `idx`.
 */
export interface CancelNavigation {
  navigateBack?: boolean | undefined
  navigateTo?: string | undefined
}

/** How many in-app history steps there are behind this entry. */
export const appHistorySteps = (): number => {
  if (typeof window === 'undefined') { return 0 }
  const idx = (window.history.state as { idx?: unknown } | null)?.idx

  return typeof idx === 'number' && idx > 0 ? idx : 0
}

/** What Cancel does now: go back, go to a path, or nothing of its own (the button then resets the form, as it always did). */
export type CancelDestination = { kind: 'back' } | { kind: 'to'; path: string } | null

export const cancelDestinationOf = ({ navigateBack, navigateTo }: CancelNavigation): CancelDestination => {
  if (navigateBack && appHistorySteps() > 0) { return { kind: 'back' } }
  if (navigateTo) { return { kind: 'to', path: navigateTo } }

  return null
}
