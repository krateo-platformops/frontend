import { getResourceEndpoint } from '../utils/utils'

// The address of a public page's root, apart from the page component: the login page needs it (to ask
// whether public pages are served) without pulling the widget renderer in with it.

const PAGE_RESOURCE = 'flexes'
const PAGE_API_VERSION = 'widgets.templates.krateo.io/v1beta1'

/** A Kubernetes namespace: a DNS-1123 label. */
const NAMESPACE = /^[a-z0-9]([-a-z0-9]{0,61}[a-z0-9])?$/
/** A slug that makes a valid `page-<slug>` object name. */
const SLUG = /^[a-z0-9]([-a-z0-9.]{0,240}[a-z0-9])?$/

/** The root endpoint for `page-<slug>` in `namespace`, or null when the two cannot name a page. */
export const publicPageEndpoint = (slug: string | undefined, namespace: string | undefined): string | null => {
  if (!slug || !SLUG.test(slug) || !namespace || !NAMESPACE.test(namespace)) { return null }
  return getResourceEndpoint({ apiVersion: PAGE_API_VERSION, name: `page-${slug}`, namespace, resource: PAGE_RESOURCE })
}
