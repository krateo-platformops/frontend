/**
 * The checks every request that carries no free-form address shares: a path is judged on the address the browser
 * would REALLY request, after it has resolved `..` and encoded dots, and only whole segments under a prefix count.
 *
 * Token-free and imports nothing, so no caller of it can reach the stored token (transport/tokenReach.test.ts).
 * `allowlistedPost` (a public POST, no credential) and `serviceCall` (a change, with a credential) both use it;
 * what differs between them is what is sent, never how an address is judged.
 */

/** Any whitespace (Unicode `\s`) or a C0/DEL control character. */
export const hasWhitespaceOrControl = (text: string): boolean =>
  /\s/u.test(text) || [...text].some((char) => { const code = char.charCodeAt(0); return code < 0x20 || code === 0x7f })

/** A C0 control character (tab, CR and LF among them) or DEL. The URL parser REMOVES tab, CR and LF, so one of them hides a `/` or a host. */
export const hasControlCharacter = (text: string): boolean =>
  [...text].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f)

/**
 * THE PLATFORM'S SPACE. When the portal and the platform's services answer on ONE address, the services are reached under `/_krateo/`
 * (snowplow at `/_krateo/snowplow/`), and the web server answers there before the portal's pages are asked. No page, link, redirect target,
 * saved return, service-call path or public-POST path of the portal may name an address in it: a person's token must go to a service only
 * through the transport made for it, and a page of ours must never be the way to a service's answer shown as a document.
 *
 * Judged on the address the SERVER will read: whole segments only (`/_krateo-docs` is an ordinary page), any case (stricter than the
 * server's case-sensitive match, on purpose), and after ONE percent-decoding, which is what a web server does before it matches a location
 * (`/%5Fkrateo/` reaches `/_krateo/`). A path that does not decode is refused: nothing can say where it would go.
 */
export const PLATFORM_PATH_PREFIX = '/_krateo'

export const isPlatformPath = (path: string | undefined): boolean => {
  if (!path) { return false }
  let seen = path
  try {
    seen = decodeURIComponent(path)
  } catch {
    return true
  }

  return /^\/*_krateo(\/|$)/i.test(seen)
}

/**
 * THE ONE RULE for "a path of this app": what a link, a redirect target or a saved return may be so that it stays on this origin.
 * One leading `/` (not `//host`), no control character anywhere (the URL parser drops tabs and line breaks, so `/<tab>/host/x`
 * would become `//host/x`), and no backslash in the PATH part (`/\host` is read as `//host`; before the first `?` or `#`).
 * An ordinary space, a non-ASCII letter and a backslash inside a query value are fine: they cannot change the host.
 * Pure and token-free like everything here.
 */
export const isPathOfThisApp = (path: unknown): path is string => {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || hasControlCharacter(path)) { return false }
  const end = path.search(/[?#]/)
  const pathPart = end === -1 ? path : path.slice(0, end)

  return !pathPart.includes('\\') && !isPlatformPath(pathPart)
}

/**
 * Whether `pathname` sits under a prefix. Segment-aware: `/request-access/api/v1/` admits
 * `/request-access/api/v1/requests`, and an entry written without the trailing slash, `/request-access`, still does
 * not admit `/request-access-evil`.
 */
export const underPrefix = (pathname: string, prefix: string): boolean => {
  const base = prefix.endsWith('/') ? prefix : `${prefix}/`

  return pathname === prefix || pathname === base.slice(0, -1) || pathname.startsWith(base)
}

/**
 * `path` resolved against this origin, or why not. Pure: sends nothing. Refused before parsing, because the URL
 * parser REMOVES tabs and newlines anywhere in its input: `/\t/evil.example/x` would be judged as the
 * `//evil.example/x` it becomes, not as what was written.
 */
export const resolveSameOriginPath = (path: unknown, origin: string): { ok: true; url: URL } | { ok: false; reason: string } => {
  if (typeof path !== 'string' || path === '') { return { ok: false, reason: 'the path is empty' } }
  if (hasWhitespaceOrControl(path)) { return { ok: false, reason: 'the path contains whitespace or a control character' } }
  if (!path.startsWith('/')) { return { ok: false, reason: `"${path}" is not a same-origin absolute path` } }
  if (path.startsWith('//') || path.includes('\\')) { return { ok: false, reason: `"${path}" could leave this origin` } }
  let resolved: URL
  try {
    resolved = new URL(path, origin)
  } catch {
    return { ok: false, reason: `"${path}" is not a valid path` }
  }
  if (resolved.origin !== origin) { return { ok: false, reason: `"${path}" resolves to another origin` } }
  if (isPlatformPath(resolved.pathname)) { return { ok: false, reason: `"${path}" is in the platform's space (${PLATFORM_PATH_PREFIX}/), which no page of the portal may name` } }

  return { ok: true, url: resolved }
}
