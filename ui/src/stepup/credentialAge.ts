/**
 * How old a held verification is, for a service that names a maximum age for the second factor (`maxAgeSeconds`).
 *
 * The held credential carries no issued-at of its own, so it is read from the token's `auth_time` claim (seconds since 1970: when the second factor was passed, which the new token keeps). Only the age is
 * read, never trusted for anything else: the service judges the token itself. A token that cannot be read, or that
 * has no `auth_time`, has an UNKNOWN age, and an unknown age is too old: the person verifies again rather than the page
 * guessing that an old check is fresh.
 */
const authTimeSeconds = (token: string): number | undefined => {
  const [, payload] = token.split('.')
  if (!payload) { return undefined }
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { auth_time?: unknown }

    return typeof json.auth_time === 'number' && Number.isFinite(json.auth_time) ? json.auth_time : undefined
  } catch {
    return undefined
  }
}

/** True when the verification is older than `maxAgeSeconds` at `nowMs`, or when its age cannot be known. */
export const verificationTooOld = (token: string, maxAgeSeconds: number, nowMs: number = Date.now()): boolean => {
  const issued = authTimeSeconds(token)

  return issued === undefined || nowMs / 1000 - issued > maxAgeSeconds
}
