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

  return { ok: true, url: resolved }
}
