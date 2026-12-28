import type { AuthRequestType } from '../pages/Login/Login.types'

import { parseRetryAfter } from './retryAfter'
import { withLimit } from './signInLimit'
import { storedSignInOf } from './storedSignIn'

/**
 * The exchange of an authorization code for a portal session, for every caller that holds a code (the /auth callback page, and the
 * sign-in window of the session dialog): one authn call, one answer, read once.
 *
 * LIMITED, and NEVER retried. The call and the body read both sit inside the limit: an authn that takes the connection and never answers
 * would otherwise leave the caller waiting for as long as the browser does. A code can be redeemed ONCE, so a call that was aborted may well have
 * spent it; repeating it would only fail, and which attempt to make next is the person's to choose. The limit's own `SignInTimedOut` is thrown.
 *
 * The body is read ONCE, as `unknown`, and only then is it decided what it is: on a refusal authn sends a Kubernetes Status, not a token, and a
 * proxy between may answer with something that is not JSON at all (`parsed` is then null); the failure classifier takes `unknown` and never throws.
 */
export const exchangeAuthorizationCode = (authnBase: string, request: AuthRequestType): Promise<{ ok: boolean; parsed: unknown; retryAfter: number | undefined; status: number }> => withLimit(async (signal) => {
  const response = await fetch(`${authnBase}${request.url}?name=${encodeURIComponent(request.name)}`, {
    headers: {
      'X-Auth-Code': request.code,
      /*
       * Sent IFF the authorization request carried a challenge. authn forwards this to the token endpoint as `code_verifier`; it holds nothing
       * itself, which is why the verifier has to make the round trip through the browser that started the flow. That is also the whole
       * protection: a code intercepted on the way is useless without a verifier that never left this browser, and authn WILL redeem any code
       * posted to it with its own client secret.
       */
      ...(request.codeVerifier === undefined ? {} : { 'X-Code-Verifier': request.codeVerifier }),
    },
    method: 'GET',
    signal,
  })
  const parsed: unknown = await response.json().catch(() => null)
  // A session is cut to what the portal keeps here, so that nothing else is held or handed on.
  return { ok: response.ok, parsed: response.ok ? storedSignInOf(parsed) : parsed, retryAfter: parseRetryAfter(response.headers.get('Retry-After')), status: response.status }
})
