/**
 * Whether this installation serves public pages, asked the way a public page asks it: the root of the
 * page, read with no credential (anonymousFetch), where a 401 is the installation's answer that it
 * serves no public identity at all (PublicPage.tsx onRootFailed → "serving off").
 *
 * The login page uses it to decide whether to show a link to one of the portal's own public pages
 * (`login.requestAccountUrl`): a link that ends at "Public pages aren't enabled on this installation"
 * is worse than none. So is one that ends at a page whose form is not offered here: when the root answers,
 * the page's form is asked too (formOffered.ts), with the condition the form itself follows. Only those two
 * answers hide the link: a page that is not shared (403, 404), a server that is slow, down or unreachable
 * says nothing about whether the pages are served, and a slow start must not take away a way in.
 */
import { anonymousFetch } from './anonymousTransport'
import { publicPageEndpoint } from './publicPageEndpoint'

/** What the read found: `off` (no public pages) and `not-offered` (the page is there, its form is not) hide a link. */
export type PublicServing = 'served' | 'off' | 'not-offered' | 'unknown'

/** What the page's form is asked with: the viewer's language, and the parsed `PUBLIC_POST_PATHS` its source is read under. */
export interface FormQuestion {
  allowlist: readonly string[]
  locale: string
}

/** The page of this portal a link names under `/public/`, or null for any other address. */
export interface PublicTarget {
  slug: string
  /** Absent for the short form `/public/<slug>`, which reads in the config's public namespace. */
  namespace?: string
}

/**
 * The public page `url` names when it is an address of THIS portal (a path, or a URL on `origin`),
 * under `/public/`: `/public/<slug>` or `/public/<namespace>/<slug>`. Null for an address outside the
 * portal, a path outside `/public/`, and anything else: such a link is shown as configured and never
 * requested.
 */
export const publicTargetOf = (url: string | undefined, origin: string): PublicTarget | null => {
  if (!url) { return null }
  let parsed: URL
  try {
    parsed = new URL(url, origin)
  } catch {
    return null
  }
  if (parsed.origin !== origin) { return null }
  const parts = parsed.pathname.split('/').filter(Boolean)
  if (parts[0] !== 'public' || parts.length < 2 || parts.length > 3) { return null }
  return parts.length === 2 ? { slug: parts[1] } : { namespace: parts[1], slug: parts[2] }
}

/** How long the answer is waited for: past it, the answer is "unknown" and the link stays. */
export const PUBLIC_SERVING_TIMEOUT_MS = 5000

export const readPublicServing = async (
  snowplowBase: string,
  publicNamespace: string | undefined,
  target: PublicTarget,
  form: FormQuestion,
  signal?: AbortSignal,
): Promise<PublicServing> => {
  const endpoint = publicPageEndpoint(target.slug, target.namespace ?? publicNamespace)
  if (endpoint === null) { return 'unknown' }
  const timeout = new AbortController()
  const timer = setTimeout(() => { timeout.abort() }, PUBLIC_SERVING_TIMEOUT_MS)
  const stop = () => { timeout.abort() }
  signal?.addEventListener('abort', stop)
  try {
    const response = await anonymousFetch(`${snowplowBase}${endpoint}`, { signal: timeout.signal })
    if (response.status === 401) { return 'off' }
    if (!response.ok) { return 'unknown' }
    try {
      // Loaded only here: the login page of an installation without such a link does not carry the form's code.
      const { isFormOffered } = await import('./formOffered')
      return await isFormOffered({ ...form, root: await response.json(), signal: timeout.signal, snowplowBase }) ? 'served' : 'not-offered'
    } catch {
      // The page answered, and nothing clear is known about its form.
      return 'served'
    }
  } catch {
    return 'unknown'
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', stop)
  }
}
