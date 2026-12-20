import type { WidgetTransport } from '../transport/widgetTransport'

/**
 * THE ONE PREDICATE for "an auth failure that the session-resume flow owns", used wherever a widget
 * decides whether to show its error state.
 *
 * A read that failed 401 has already raised the in-place "Session expired" modal (the transport's
 * `onUnauthorized`); the error card behind that modal is a second, contradictory message about the
 * same cause. So while the resume is pending, the widget HOLDS: its loading state, or its last good
 * data if it has any. Once the resume succeeds every query is invalidated and the widget re-reads;
 * `refetching` keeps the hold across the gap between the resume settling and that re-read finishing,
 * so the error card does not flash in between. If the re-read fails 401 again the resume is raised
 * again and the hold continues.
 *
 * Only 401 qualifies. A 403 is a permanent answer with its own reason, never held. A transport with
 * no `session` (a public page) has no resume to wait for: never held, the failure shows as before.
 * When the resume ends in a sign-out the page leaves; when it ends with no form, the modal falls back
 * to the legacy logout. Neither leaves a pending resume behind, so nothing is held forever.
 */
export const isAuthFailureHeldByResume = (
  status: number | undefined,
  session: WidgetTransport['session'],
  refetching = false,
): boolean => status === 401 && !!session && (session.isResumePending() || refetching)
