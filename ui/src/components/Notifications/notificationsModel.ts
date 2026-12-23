/**
 * The drawer's decisions as plain functions: which events are new, how they group, whether a page can
 * be opened. The component only draws what these say.
 *
 * "Seen" is kept in this browser only (localStorage): when the person last looked at the drawer. Nothing
 * about it reaches the platform, and sign-out clears it with the rest of localStorage, so it never
 * carries over to the next person at the same browser.
 */
import { matchPath } from 'react-router'

import type { AppRoute } from '../../context/RoutesContext'
import { mayWritePersonalData } from '../../utils/signInSession'
import type { SSEK8sEvent } from '../../utils/types'

export const SEEN_STORAGE_KEY = 'krateo-notifications-seen'

/** When an event last happened, in epoch ms (0 when it carries no time at all). */
export const eventTimeMs = (event: SSEK8sEvent): number => {
  const value = event.lastTimestamp ?? event.firstTimestamp ?? event.eventTime
  const parsed = value ? new Date(value).getTime() : 0
  return Number.isNaN(parsed) ? 0 : parsed
}

/** When the person last looked, or null if they never have (then nothing is "new": the first
 * time the drawer opens, flagging every event the cluster ever recorded would be noise). */
export const readSeenAt = (): number | null => {
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY)
    const parsed = raw === null ? Number.NaN : Number(raw)
    return Number.isFinite(parsed) ? parsed : null
  } catch { return null }
}

export const writeSeenAt = (at: number): void => {
  if (!mayWritePersonalData()) { return }
  try { localStorage.setItem(SEEN_STORAGE_KEY, String(at)) } catch { /* private mode: nothing is remembered */ }
}

/** Whether an event happened after the person last looked. */
export const isNewSince = (event: SSEK8sEvent, seenAt: number | null): boolean => seenAt !== null && eventTimeMs(event) > seenAt

export interface EventGroups<Row> {
  other: Row[]
  warnings: Row[]
}

/** Warnings first, in their own group; every other type after. Order inside a group is kept. */
export const groupByWarning = <Row extends { event: SSEK8sEvent }>(rows: readonly Row[]): EventGroups<Row> => ({
  other: rows.filter((row) => row.event.type !== 'Warning'),
  warnings: rows.filter((row) => row.event.type === 'Warning'),
})

/** The route table writes parameters as `{name}`; react-router wants `:name`. */
const routerPathOf = (path: string): string => path.replace(/\/$/, '').replace(/\{([^}]+)\}/g, ':$1')

/** Whether the person's navigation has a page for this address: the same table the shell routes
 * from, so "can't open" is decided where the page itself would be, not guessed from the event. */
export const canOpenPath = (routes: readonly Pick<AppRoute, 'path'>[], url: string): boolean => {
  const pathname = url.split(/[?#]/)[0].replace(/\/$/, '')
  return routes.some((route) => matchPath({ end: true, path: routerPathOf(route.path) }, pathname) !== null)
}

/**
 * What a click on an event row does. The row says "Not available to you" up front when it can already tell,
 * which is the better warning (before the click, not after); this covers the case it cannot: the page stops
 * being openable between the row being drawn and the click (a navigation refresh, a session that lost a
 * grant). Then nothing opens, the drawer stays, and `warn` says why.
 */
export const openEventPage = ({ canOpen, navigate, url, warn }: { canOpen: (url: string) => boolean; navigate: (url: string) => void; url: string; warn: () => void }): boolean => {
  if (!canOpen(url)) {
    warn()
    return false
  }
  navigate(url)
  return true
}
