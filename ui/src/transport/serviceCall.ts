/**
 * The SERVICE CALL: a same-origin JSON request that changes something in a service which is not the Kubernetes
 * API, sent WITH a credential. It is what a `service` action (actions.service[]) uses.
 *
 * WHAT MAY RECEIVE THE TOKEN is decided here and nowhere else, so it can be read in one place:
 *  - only a service the install lists in config `SERVICE_ACTIONS`, under that entry's one path prefix on THIS
 *    origin. No default: an unlisted service sends nothing;
 *  - the check runs on the address the browser would REALLY request, after it has resolved `..` and encoded dots
 *    (the same check `allowlistedPost` makes), so `/svc/../call` is judged as the `/call` it is;
 *  - the credential goes in the `Authorization` header only, never a cookie (`credentials: 'omit'`), and the caller
 *    chooses neither a header nor the credential: it passes a path, a method, a query and a body;
 *  - it is separate from `PUBLIC_POST_PATHS`, whose requests carry no token at all. The anonymous transport has no
 *    `service`, so a public page cannot make this call.
 *
 * This module imports no token reader (transport/tokenReach.test.ts): the credential arrives as a function the
 * signed-in transport hands in, and is asked for once per request.
 */
import { checkPublicPost } from './allowlistedPost'

/** One listed service: where it lives on this origin, and what its token must satisfy. */
export interface ServiceEntry {
  /** The one path prefix, absolute, on this origin. Every request of the service is under it. */
  prefix: string
  /** When set, the session's token is exchanged for one made for this audience, and only that one is sent. */
  audience?: string
  /** The second-factor level the service asks for (the step-up flow). */
  acr?: string
  /** The oldest verification, in seconds, the service accepts. */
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
  /** Relative to the entry's prefix, starting with "/". Placeholders are already filled and encoded. */
  path: string
  /** Name to value. Each value is encoded as ONE value here. */
  query?: Record<string, string>
  body?: unknown
  signal?: AbortSignal
}

export interface ServiceCall {
  (service: string, request: ServiceRequest): Promise<Response>
  /** Whether this install lists the service: a button for one it does not list is drawn disabled, with a reason. */
  listed: (service: string) => boolean
  /** The second factor the entry asks for before a change, if any: the level, and how old a verification may be. */
  requirement: (service: string) => { acr?: string; maxAgeSeconds?: number }
}

const METHODS: readonly string[] = ['DELETE', 'PATCH', 'POST', 'PUT']

const isPrefix = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')
  && !/\s/u.test(value) && !value.includes('?') && !value.includes('#')

/**
 * The install's services, from config `SERVICE_ACTIONS`: an object, or a string holding that JSON (the
 * installer's config plumbing can only emit strings). An entry without a usable prefix is dropped: it could only
 * ever widen where a token may go.
 */
export const parseServiceActions = (value: unknown): Record<string, ServiceEntry> => {
  let raw: unknown = value
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value)
    } catch {
      return {}
    }
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) { return {} }
  const entries: Record<string, ServiceEntry> = {}
  for (const [name, entry] of Object.entries(raw)) {
    if (typeof entry !== 'object' || entry === null) { continue }
    const { acr, audience, maxAgeSeconds, prefix } = entry as Record<string, unknown>
    if (!isPrefix(prefix)) { continue }
    entries[name] = {
      prefix,
      ...(typeof audience === 'string' && audience !== '' ? { audience } : {}),
      ...(typeof acr === 'string' && acr !== '' ? { acr } : {}),
      ...(typeof maxAgeSeconds === 'number' && Number.isFinite(maxAgeSeconds) && maxAgeSeconds > 0 ? { maxAgeSeconds } : {}),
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
  if (typeof path !== 'string' || !path.startsWith('/')) { return { ok: false, reason: 'the path is not relative to the prefix' } }
  if (/[?#]/u.test(path)) { return { ok: false, reason: 'the path carries a query or a fragment of its own' } }
  if (path.includes('${')) { return { ok: false, reason: 'the path still has a placeholder' } }
  const prefix = entry.prefix.endsWith('/') ? entry.prefix.slice(0, -1) : entry.prefix
  const verdict = checkPublicPost(`${prefix}${path}`, [entry.prefix], origin)
  if (!verdict.ok) { return verdict }
  const resolved = new URL(verdict.url, origin)
  // `checkPublicPost` admits the prefix itself and anything under it; a request to the bare prefix is a different
  // address from the one the path named, so a path that resolved onto it is refused as well.
  const search = Object.entries(query ?? {})
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join('&')
  return { ok: true, url: `${resolved.pathname}${search ? `?${search}` : ''}` }
}

/** What the signed-in transport supplies: the credential for one request to this entry. */
export interface ServiceCredential {
  /** The token this request carries: the session's, or one made for the entry's audience. Asked once per request. */
  tokenFor: (entry: ServiceEntry) => Promise<string>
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
    const token = await credential.tokenFor(entry)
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
