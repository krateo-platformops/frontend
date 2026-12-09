/** Test helpers shared by the step-up suites: a signed step-up JWT shape (unsigned; the portal never verifies it) and a session. */
export const jwtOf = (claims: Record<string, unknown>): string => {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'none', typ: 'JWT' })}.${part(claims)}.sig`
}

/** A step-up token for `username`, valid for `ttlMs` from `now`, in the loa:2 group unless `groups` says otherwise. */
export const stepUpToken = (username: string, ttlMs = 15 * 60_000, now = Date.now(), groups: string[] = ['krateo:loa:2']): string =>
  jwtOf({ exp: Math.floor((now + ttlMs) / 1000), groups, username })

export const signIn = (username: string, strategy: { kind: string; name?: string } | null = { kind: 'oidc', name: 'idp' }): void => {
  localStorage.setItem('K_user', JSON.stringify({ accessToken: 'session-token', groups: [], strategy: strategy ?? undefined, user: { displayName: username, username } }))
}
