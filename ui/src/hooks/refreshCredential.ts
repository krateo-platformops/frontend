import type { AuthFailureCause } from '../utils/authFailureCause'
import type { SessionResumeOutcome } from '../utils/sessionResume'

/**
 * What the manager authenticates its stream with: the signed-in session's, handed in by the widget
 * that arms (hooks/useWidgetLiveRefresh.ts, from `useWidgetTransport().session`). refreshSse.ts
 * imports no credential, and the manager holds one only while a signed-in widget is armed: on a
 * public page, whose transport has no session, nothing arms, so nothing can connect.
 */
export interface RefreshCredential {
  /** The bearer. Throws when no session is stored. */
  readonly getAccessToken: () => string
  /** The in-place session resume, raised on a 401. */
  readonly resume: (cause?: AuthFailureCause) => Promise<SessionResumeOutcome>
}
