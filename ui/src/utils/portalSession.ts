/**
 * Whether this browser holds a portal session that is still good, as far as it can be told from storage.
 *
 * Used where something must not REPLACE a session: a link that would start a new sign-in (pages/Auth) does
 * nothing when this is true, so a mailed link cannot swap the person's account in the middle of their work.
 *
 * The stored login is read; when its token is a JWT with an expiry in the past, the session is not valid. A
 * token that carries no readable expiry counts as valid: in doubt the session is kept, never replaced.
 */
const expiryMs = (token: string): number | null => {
  const [, payload] = token.split('.')
  if (!payload) { return null }
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: unknown }
    return typeof json.exp === 'number' && Number.isFinite(json.exp) ? json.exp * 1000 : null
  } catch {
    return null
  }
}

export const hasValidSession = (now: number = Date.now()): boolean => {
  try {
    const raw = localStorage.getItem('K_user')
    if (!raw) { return false }
    const token = (JSON.parse(raw) as { accessToken?: unknown }).accessToken
    if (typeof token !== 'string' || token === '') { return false }
    const expires = expiryMs(token)
    return expires === null || expires > now
  } catch {
    return false
  }
}
