// What a sign-in leaves for logout to end the identity provider's session (OIDC RP-initiated logout).
// Its own module, free of DOM work, so the sign-in surfaces can record it without importing the logout
// machinery.

/**
 * The names authn's `/strategies` gives an OIDC entry's `extensions` for ending the provider's
 * session. PROVISIONAL: authn has not shipped them yet; they are kept here, and only here, so the
 * final names are a one-line change.
 */
export const END_SESSION_EXTENSION = 'endSessionURL'
export const CLIENT_ID_EXTENSION = 'clientID'

/** Where the sign-in leaves what logout needs. Cleared with everything else by clearClientSession. */
export const IDP_LOGOUT_KEY = 'K_idp_logout'

export type IdpLogout = { clientID: string; endSessionURL: string }

/**
 * Keep the provider's end-session address for this session. Called at sign-in, because
 * `/strategies` is not on screen at logout. A sign-in whose strategy offers no address (basic,
 * ldap, or an authn that does not send it yet) removes any earlier one, so a later logout cannot
 * go to a previous person's provider.
 */
export const rememberIdpLogout = (extensions: Record<string, unknown> | undefined): void => {
  try {
    const endSessionURL = extensions?.[END_SESSION_EXTENSION]
    const clientID = extensions?.[CLIENT_ID_EXTENSION]
    if (typeof endSessionURL === 'string' && endSessionURL !== '' && typeof clientID === 'string' && clientID !== '') {
      localStorage.setItem(IDP_LOGOUT_KEY, JSON.stringify({ clientID, endSessionURL } satisfies IdpLogout))
    } else {
      localStorage.removeItem(IDP_LOGOUT_KEY)
    }
  } catch { /* storage unavailable: logout falls back to the local wipe */ }
}

export const readIdpLogout = (): IdpLogout | null => {
  try {
    const raw = localStorage.getItem(IDP_LOGOUT_KEY)
    if (raw === null) { return null }
    const parsed = JSON.parse(raw) as Partial<IdpLogout> | null
    if (typeof parsed?.endSessionURL === 'string' && typeof parsed.clientID === 'string') {
      return { clientID: parsed.clientID, endSessionURL: parsed.endSessionURL }
    }
  } catch { /* unreadable: treat as none */ }
  return null
}

/**
 * The provider's end-session request: `client_id` (no id_token is available to the browser, authn
 * exchanges the code server-side) and `post_logout_redirect_uri` back to the portal's login. Null
 * when there is no usable http(s) address, so the caller falls back to the local logout.
 */
export const idpLogoutUrl = (stored: IdpLogout | null, origin: string, redirectTo: string): string | null => {
  if (!stored) { return null }
  try {
    const url = new URL(stored.endSessionURL)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') { return null }
    url.searchParams.set('client_id', stored.clientID)
    url.searchParams.set('post_logout_redirect_uri', new URL(redirectTo, origin).toString())
    return url.toString()
  } catch {
    return null
  }
}
