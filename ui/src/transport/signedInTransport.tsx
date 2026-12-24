/**
 * The SIGNED-IN widget transport — the only module in the widget path that reads the stored token.
 *
 * Its requests are byte-for-byte what each call site used to send by itself: the caller's own
 * headers with `Authorization: Bearer <token>` added, and on a 401 the in-place session resume
 * (components/SessionResume) with the cause snowplow named. `getAccessToken()` throws when no
 * session is stored, and so does `fetch`, synchronously — the same failure each call site had.
 *
 * Provided by the signed-in shell (components/Shell) and nowhere else, so everything outside it —
 * a public page above all — falls through to the anonymous default (transport/widgetTransport.ts).
 */
import { useEffect, useMemo, type ReactNode } from 'react'

import { useConfigContext } from '../context/ConfigContext'
import { subscribeSse } from '../hooks/signedInSseClient'
import { holdTelemetryCredential } from '../otel/telemetryCredential'
import { dropOnSessionChange } from '../stepup/stepUpCredential'
import { authFailureCauseOf } from '../utils/authFailureCause'
import { getAccessToken, onAccessTokenInvalidated } from '../utils/getAccessToken'
import { isSessionResumePending, raiseSessionExpired } from '../utils/sessionResume'

import { createAllowlistedGet, createAllowlistedPost, createPostRefusal, parsePublicPostPaths } from './allowlistedPost'
import { createExchangeToken } from './exchangeToken'
import { createServiceCall, parseServiceActions } from './serviceCall'
import { createServiceCredential } from './serviceCredential'
import { type TransportInit, type WidgetTransport, WidgetTransportProvider } from './widgetTransport'

export const signedInTransport: WidgetTransport = {
  fetch: (url: string, init: TransportInit = {}) => fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${getAccessToken()}` },
  }),
  identity: 'signed-in',
  live: true,
  onUnauthorized: (body: unknown) => {
    // Expired/invalid token → the IN-PLACE session-resume modal rather than a hard wipe to /login.
    // Concurrent 401s coalesce into one pending resume; a successful re-auth invalidates every
    // query, so the widget that failed refetches with the fresh token. The cause decides what the
    // surface offers: a step-up prompt, a fresh sign-in, or no form (snowplow#1029).
    void raiseSessionExpired(authFailureCauseOf(body))
  },
  session: {
    getAccessToken,
    isResumePending: () => isSessionResumePending(),
    resume: (cause) => raiseSessionExpired(cause),
    sessionEnded: () => { void raiseSessionExpired({ action: 'reauthenticate', reason: 'SessionEnded' }) },
    signInAgain: () => { window.location.replace('/login') },
    subscribeSse,
  },
  writes: true,
}

/**
 * The signed-in transport for everything below it, and the telemetry credential for as long as it
 * is mounted (otel/telemetryCredential.ts).
 *
 * It adds the install's allow-listed `post` (config `PUBLIC_POST_PATHS`): the SAME token-less post
 * the anonymous transport carries (transport/allowlistedPost.ts), so a Form that checks a value or
 * submits to an intake behaves alike signed in and on a public page, and never sends the bearer to
 * a service that is not snowplow.
 */
export const SignedInTransportProvider = ({ children }: { children: ReactNode }) => {
  useEffect(() => holdTelemetryCredential(getAccessToken), [])
  // A step-up credential belongs to the session it was made in: a new session credential drops it. Wired here, in the
  // one place a signed-in page may read the session, so the credential store itself stays off the token getter.
  useEffect(() => { dropOnSessionChange(onAccessTokenInvalidated) }, [])
  const { config } = useConfigContext()
  const allowlist = config?.api.PUBLIC_POST_PATHS
  const services = config?.api.SERVICE_ACTIONS
  const authnBaseUrl = config?.api.AUTHN_API_BASE_URL ?? ''
  const transport = useMemo<WidgetTransport>(
    () => ({
      ...signedInTransport,
      get: createAllowlistedGet(parsePublicPostPaths(allowlist)),
      post: createAllowlistedPost(parsePublicPostPaths(allowlist)),
      postRefusal: createPostRefusal(parsePublicPostPaths(allowlist)),
      // Changes to the services the install lists, with a token (transport/serviceCall.ts). An install that lists none
      // refuses every one of them.
      service: createServiceCall(
        // An entry that is not valid is not used, and the console says which and why (the action on it is drawn disabled).
        parseServiceActions(services, (entry, reason) => { console.error(`SERVICE_ACTIONS: the entry "${entry}" is not used: ${reason}`) }), createServiceCredential(getAccessToken, createExchangeToken(authnBaseUrl)),
      ),
    }),
    [allowlist, services, authnBaseUrl],
  )
  return <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
}
