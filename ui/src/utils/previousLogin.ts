/**
 * The time of the person's previous sign-in, as authn says it in the sign-in answer (`previousLogin`, RFC 3339, UTC).
 *
 * It is kept WITH the session, in `K_user`, and nowhere else: gone at sign-out (the whole entry goes), never in a URL, a span or a
 * copied detail. Only `utils/signInSession.writeSignIn` decides what is stored, by these rules:
 *   - a real sign-in takes the value of its answer; an answer with none (a first sign-in, an older authn) leaves none;
 *   - a silent renewal of the SAME person's session keeps the value held, although its answer brings a newer one (authn has no renewal of
 *     its own: every new session is a complete sign-in there, so in such an answer the field only means the last renewal);
 *   - a sign-in of ANOTHER person starts from nothing: their own value or none, never the first person's;
 *   - a step-up never writes `K_user`, so the value stays;
 *   - only a valid time is kept.
 */
/** RFC 3339 with a zone (`Z` or an offset), and a date that exists. Anything else is no time. */
const RFC3339 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/

/** The value when it is a valid time, else undefined. */
export const validPreviousLogin = (value: unknown): string | undefined => {
  if (typeof value === 'string' && RFC3339.test(value) && Number.isFinite(Date.parse(value))) { return value }

  return undefined
}

/** The value held with the session, undefined when there is none or it is not a time. */
export const getPreviousLogin = (): string | undefined => {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem('K_user')
    if (!raw) { return undefined }

    return validPreviousLogin((JSON.parse(raw) as { previousLogin?: unknown }).previousLogin)
  } catch {
    return undefined
  }
}

/**
 * What the new `K_user` carries: the answer with `previousLogin` replaced by the value the rules above give (or removed).
 * `keepHeld`: the sign-in is a silent renewal of the same person's session, so the held value stays.
 */
export const withPreviousLogin = (answer: unknown, held: string | undefined, keepHeld: boolean): unknown => {
  const { previousLogin: offered, ...rest } = (answer ?? {}) as Record<string, unknown>
  const value = keepHeld ? held : validPreviousLogin(offered)

  return value === undefined ? rest : { ...rest, previousLogin: value }
}
