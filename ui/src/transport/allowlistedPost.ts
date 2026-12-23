/**
 * The ALLOW-LISTED POST: a plain same-origin JSON POST to a path the installation lists in config
 * `PUBLIC_POST_PATHS`, with no credential of any kind. It is not a snowplow /call write.
 *
 * Both widget transports carry it as `post`, the SAME function: a form that submits to an intake,
 * or checks a value against one, behaves alike on a public page and inside the signed-in shell.
 * Those endpoints are not snowplow's and authenticate by what the body carries (a link's token);
 * a bearer would hand a Krateo access token to a service that never needs it. So the request is
 * built here, from nothing the caller can widen: its own headers, `credentials: 'omit'`, and a
 * path checked against the allowlist after the browser's own resolution.
 *
 * This module imports only the token-free path check, so it can never reach the stored token (transport/tokenReach.test.ts).
 */

import { resolveSameOriginPath, underPrefix } from './sameOriginPath'

/** A `post` the allowlist refused. No request was sent. */
export class PublicPostRefused extends Error {
  constructor(reason: string) {
    super(`Refused a public POST: ${reason}`)
    this.name = 'PublicPostRefused'
  }
}

/** What a caller may pass besides the path and the body: only a way to cancel the request. */
export interface AllowlistedPostInit {
  signal?: AbortSignal
}

export type AllowlistedGet = (path: string, init?: AllowlistedPostInit) => Promise<Response>

export type AllowlistedPost = (path: string, json: unknown, init?: AllowlistedPostInit) => Promise<Response>

/**
 * The install's allowlist for public POSTs, from config `PUBLIC_POST_PATHS`.
 *
 * Accepted as a comma-separated string because that is what the installer's config plumbing can
 * emit (every passthrough config value is a string), and as an array for a hand-written
 * config.json. An entry that is not an absolute path (`/…`), or that is protocol-relative (`//…`),
 * is dropped: it could only ever widen the allowlist past this origin's paths.
 */
export const parsePublicPostPaths = (value: unknown): string[] => {
  let raw: unknown[] = []
  if (Array.isArray(value)) { raw = value }
  if (typeof value === 'string') { raw = value.split(',') }
  return raw
    .filter((entry): entry is string => typeof entry === 'string')
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith('/') && !entry.startsWith('//'))
}

/**
 * Resolve `path` against this origin and check it, or say why not. Pure: sends nothing.
 *
 * The check runs on the URL the browser WOULD request, after it has resolved `..` and `%2e%2e`
 * segments, so `/request-access/api/v1/../../call` is judged as the `/call` it really is
 * (transport/sameOriginPath.ts, shared with the service call).
 */
export const checkPublicPost = (path: unknown, allowlist: readonly string[], origin: string): { ok: true; url: string } | { ok: false; reason: string } => {
  const resolved = resolveSameOriginPath(path, origin)
  if (!resolved.ok) { return resolved }
  const { pathname, search } = resolved.url
  if (!allowlist.some((prefix) => underPrefix(pathname, prefix))) {
    return { ok: false, reason: `"${pathname}" is not on this installation's public POST allowlist` }
  }
  return { ok: true, url: `${pathname}${search}` }
}

/**
 * Whether a `post` to `path` would be refused, said without sending anything: the reason, or undefined when the allowlist admits the path.
 * The same check `post` makes, so a form can say it cannot be sent before anybody fills it in. Both transports carry it as `postRefusal`.
 */
export type PostRefusal = (path: unknown) => string | undefined

export const createPostRefusal = (allowlist: readonly string[]): PostRefusal => (path) => {
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const verdict = checkPublicPost(path, allowlist, origin)
  return verdict.ok ? undefined : verdict.reason
}

/** The `post` both transports carry, bound to the install's allowlist (empty: every post is refused). */
export const createAllowlistedPost = (allowlist: readonly string[]): AllowlistedPost => (path, json, init = {}) => {
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const verdict = checkPublicPost(path, allowlist, origin)
  if (!verdict.ok) {
    return Promise.reject(new PublicPostRefused(verdict.reason))
  }
  return fetch(verdict.url, {
    body: JSON.stringify(json),
    credentials: 'omit',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    method: 'POST',
    ...(init.signal ? { signal: init.signal } : {}),
  })
}

/**
 * The `get` both transports carry: a plain same-origin JSON GET with no credential, to a path under the SAME
 * allowlist as `post` (config `PUBLIC_POST_PATHS`), checked the same way. It is how a page reads a small public
 * JSON (a widget's `publicSource`) without a snowplow call. An empty allowlist refuses every get.
 */
export const createAllowlistedGet = (allowlist: readonly string[]): AllowlistedGet => (path, init = {}) => {
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const verdict = checkPublicPost(path, allowlist, origin)
  if (!verdict.ok) {
    return Promise.reject(new PublicPostRefused(verdict.reason))
  }
  return fetch(verdict.url, {
    credentials: 'omit',
    headers: { Accept: 'application/json' },
    method: 'GET',
    ...(init.signal ? { signal: init.signal } : {}),
  })
}
