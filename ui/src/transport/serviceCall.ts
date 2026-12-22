/**
 * The SERVICE CALL: a same-origin JSON request that changes something in a service which is not the Kubernetes
 * API, sent WITH a credential. It is what a `service` action (actions.service[]) uses.
 *
 * WHAT MAY RECEIVE THE TOKEN is decided here and nowhere else, so it can be read in one place:
 *  - only a service the install lists in config `SERVICE_ACTIONS`, under that entry's one path prefix on THIS
 *    origin. No default: an unlisted service sends nothing;
 *  - the check runs on the address the browser would REALLY request, after it has resolved `..` and encoded dots
 *    (transport/sameOriginPath.ts, the same check `allowlistedPost` makes), so `/svc/../call` is judged as the `/call` it is;
 *  - the credential goes in the `Authorization` header only, never a cookie (`credentials: 'omit'`), and the caller
 *    chooses neither a header nor the credential: it passes a path, a method, a query and a body;
 *  - it is separate from `PUBLIC_POST_PATHS`, whose requests carry no token at all. The anonymous transport has no
 *    `service`, so a public page cannot make this call.
 *
 * This module imports no token reader (transport/tokenReach.test.ts): the credential arrives as a function the
 * signed-in transport hands in, and is asked for once per request.
 */
import { hasWhitespaceOrControl, resolveSameOriginPath, underPrefix } from './sameOriginPath'

/** One listed service: where it lives on this origin, and what its token must satisfy. */
export interface ServiceEntry {
  /** The one path prefix, absolute, on this origin. Every request of the service is under it. */
  prefix: string
  /**
   * When set, the person's verified step-up token is exchanged at the sign-in service for one made for this audience,
   * and only that one is sent. Needs `acr` and `maxAgeSeconds`: the exchange accepts nothing else.
   */
  audience?: string
  /** The second-factor level the service asks for (the step-up flow). Comes with `maxAgeSeconds`. */
  acr?: string
  /** The oldest verification, in seconds, the service accepts: measured from the step-up token's `auth_time`. */
  maxAgeSeconds?: number
}

/** A service request the transport refused. Nothing was sent. */
export class ServiceCallRefused extends Error {
  constructor(reason: string) {
    super(`Refused a service call: ${reason}`)
    this.name = 'ServiceCallRefused'
  }
}

/**
 * The request was sent (or may have been) and no answer came: the connection broke, or it timed out. Nobody
 * knows whether the service did it. Distinct from every refusal before sending, which means nothing was sent.
 */
export class ServiceOutcomeUnknown extends Error {
  constructor(cause?: unknown) {
    super('the service call got no answer, so it is not known whether the change was made', cause === undefined ? undefined : { cause })
    this.name = 'ServiceOutcomeUnknown'
  }
}

export type ServiceMethod = 'DELETE' | 'PATCH' | 'POST' | 'PUT'

export interface ServiceRequest {
  method: ServiceMethod
  /**
   * Relative to the entry's prefix, starting with "/". Placeholders are already filled and ENCODED. Absent: the request
   * goes to the prefix itself (no trailing slash is added: that is another address).
   */
  path?: string
  /** Name to value. Each value is encoded as ONE value here. */
  query?: Record<string, string>
  body?: unknown
  signal?: AbortSignal
  /** The person's verified step-up token, for an entry that names an audience: what the exchange takes. Never sent to the service. */
  stepUpToken?: string
}

export interface ServiceCall {
  (service: string, request: ServiceRequest): Promise<Response>
  /** Whether this install lists the service: a button for one it does not list is drawn disabled, with a reason. */
  listed: (service: string) => boolean
  /** The second factor the entry asks for before a change, if any: the level, and how old a verification may be. */
  requirement: (service: string) => { acr?: string; maxAgeSeconds?: number }
}

const METHODS: readonly string[] = ['DELETE', 'PATCH', 'POST', 'PUT']

const isPrefix = (value: unknown): value is string => {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) { return false }
  if (hasWhitespaceOrControl(value) || /[?#]/u.test(value)) { return false }

  return resolveSameOriginPath(value, 'http://x').ok && new URL(value, 'http://x').pathname === value
}

const ENTRY_FIELDS = ['acr', 'audience', 'maxAgeSeconds', 'prefix']

/** Why one entry cannot be used, or undefined when it can. An entry is complete or it is invalid: nothing falls back to the session's token. */
const entryProblem = (entry: unknown): string | undefined => {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) { return 'it is not an object' }
  const fields = entry as Record<string, unknown>
  const unknown = Object.keys(fields).find((key) => !ENTRY_FIELDS.includes(key))
  if (unknown !== undefined) { return `it has an unknown field "${unknown}"` }
  if (!isPrefix(fields.prefix)) { return 'its prefix is not an absolute path on this origin, without a query, a fragment, dot segments or whitespace' }
  const hasAcr = fields.acr !== undefined
  const hasAge = fields.maxAgeSeconds !== undefined
  const hasAudience = fields.audience !== undefined
  if (hasAcr && (typeof fields.acr !== 'string' || fields.acr === '')) { return 'its acr is not a non-empty string' }
  if (hasAudience && (typeof fields.audience !== 'string' || fields.audience === '')) { return 'its audience is not a non-empty string' }
  if (hasAge && !(typeof fields.maxAgeSeconds === 'number' && Number.isFinite(fields.maxAgeSeconds) && fields.maxAgeSeconds > 0)) { return 'its maxAgeSeconds is not a positive number' }
  if (hasAcr !== hasAge) { return 'acr and maxAgeSeconds come together: it has only one' }
  if (hasAudience && !hasAcr) { return 'an audience needs acr and maxAgeSeconds: the exchange only accepts a verified second factor' }

  return undefined
}

/**
 * The install's services, from config `SERVICE_ACTIONS`: an object, or a string holding that JSON (the
 * installer's config plumbing can only emit strings). An entry that is not valid is NOT used (the action on it is
 * drawn disabled) and `onProblem` is told which entry and why: it could only ever widen where a token may go, or
 * send a weaker token than the entry asks for.
 */
export const parseServiceActions = (value: unknown, onProblem: (entry: string, reason: string) => void = () => undefined): Record<string, ServiceEntry> => {
  let raw: unknown = value
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value)
    } catch {
      onProblem('SERVICE_ACTIONS', 'it is not valid JSON')

      return {}
    }
  }
  if (raw === undefined || raw === null || raw === '') { return {} }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    onProblem('SERVICE_ACTIONS', 'it is not an object of entries')

    return {}
  }
  const entries: Record<string, ServiceEntry> = {}
  for (const [name, entry] of Object.entries(raw)) {
    const problem = entryProblem(entry)
    if (problem) {
      onProblem(name, problem)
    } else {
      entries[name] = entry as ServiceEntry
    }
  }

  return entries
}

/**
 * The address a request would go to, or why it may not. Pure: sends nothing.
 *
 * The path is joined to the prefix and the WHOLE is judged after the browser's own resolution, so a `..` or an
 * encoded dot that climbs out of the prefix is refused. The path carries no query and no fragment of its own
 * (they are `query`'s), and no placeholder left unfilled.
 */
export const buildServiceUrl = (
  entry: ServiceEntry,
  path: unknown,
  query: Record<string, string> | undefined,
  origin: string,
): { ok: true; url: string } | { ok: false; reason: string } => {
  const relative = path === undefined ? '' : path
  if (typeof relative !== 'string' || (relative !== '' && !relative.startsWith('/'))) { return { ok: false, reason: 'the path is not relative to the prefix' } }
  if (/[?#]/u.test(relative)) { return { ok: false, reason: 'the path carries a query or a fragment of its own' } }
  if (relative.includes('${')) { return { ok: false, reason: 'the path still has a placeholder' } }
  const prefix = entry.prefix.endsWith('/') && relative !== '' ? entry.prefix.slice(0, -1) : entry.prefix
  const built = `${prefix}${relative}`
  const verdict = resolveSameOriginPath(built, origin)
  if (!verdict.ok) { return verdict }
  const { pathname } = verdict.url
  // What the browser would request must be EXACTLY what was built: a `..`, an encoded dot or anything else the
  // parser rewrites would send the token somewhere the author did not write.
  if (pathname !== built) { return { ok: false, reason: `"${built}" is not the address the browser would request ("${pathname}")` } }
  if (!underPrefix(pathname, entry.prefix)) { return { ok: false, reason: `"${pathname}" is not under the service's prefix` } }
  const search = Object.entries(query ?? {})
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join('&')

  return { ok: true, url: `${pathname}${search ? `?${search}` : ''}` }
}

/** What the signed-in transport supplies: the credential for one request to this entry. */
export interface ServiceCredential {
  /** The token this request carries: the session's, or one made for the entry's audience. Asked once per request. */
  tokenFor: (entry: ServiceEntry, stepUpToken?: string) => Promise<string>
}

/** The `service` call, bound to the install's entries and to a way to get the credential. */
export const createServiceCall = (
  entries: Readonly<Record<string, ServiceEntry>>,
  credential: ServiceCredential,
  fetchImpl: typeof fetch = (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
): ServiceCall => {
  const entryOf = (service: string): ServiceEntry | undefined => (Object.prototype.hasOwnProperty.call(entries, service) ? entries[service] : undefined)
  const call = async (service: string, request: ServiceRequest): Promise<Response> => {
    const entry = entryOf(service)
    if (!entry) { throw new ServiceCallRefused(`"${service}" is not a service this installation lists`) }
    if (!METHODS.includes(request.method)) { throw new ServiceCallRefused(`"${request.method}" is not a method of a change`) }
    const origin = typeof window === 'undefined' ? '' : window.location.origin
    const verdict = buildServiceUrl(entry, request.path, request.query, origin)
    if (!verdict.ok) { throw new ServiceCallRefused(verdict.reason) }
    // Asked only now, after the address is known good, so a refused request never touches the credential.
    const token = await credential.tokenFor(entry, request.stepUpToken)
    // From here the request may have reached the service: a failure is "unknown", never "not done". Never retried.
    try {
      return await fetchImpl(verdict.url, {
        ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
        credentials: 'omit',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
          ...(request.body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        method: request.method,
        // A redirect must never carry the token to another address: it is an error, not a hop.
        redirect: 'error',
        ...(request.signal ? { signal: request.signal } : {}),
      })
    } catch (thrown) {
      throw new ServiceOutcomeUnknown(thrown)
    }
  }

  return Object.assign(call, {
    listed: (service: string) => entryOf(service) !== undefined,
    requirement: (service: string) => ({ acr: entryOf(service)?.acr, maxAgeSeconds: entryOf(service)?.maxAgeSeconds }),
  })
}
